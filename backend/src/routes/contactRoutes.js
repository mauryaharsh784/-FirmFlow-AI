const express = require('express');
const { body, param } = require('express-validator');
const { query } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { resolveTenant } = require('../middleware/tenant');
const { validateRequest } = require('../middleware/validate');
const { parsePagination } = require('../utils/pagination');
const { logActivity } = require('../services/activityLogger');

const router = express.Router();

router.use(authenticate, resolveTenant({ requireTenant: true }));

router.get('/', async (req, res, next) => {
  try {
    const search = (req.query.search || '').trim();
    const customerId = req.query.customer_id || '';
    const statusId = req.query.status_option_id || '';
    const { page, limit, offset, sortBy, sortDir } = parsePagination(
      req.query,
      ['id', 'first_name', 'last_name', 'email', 'job_title', 'created_at'],
      'created_at'
    );

    const where = ['ct.firm_id = ?'];
    const params = [req.tenantId];

    if (search) {
      where.push('(ct.first_name LIKE ? OR ct.last_name LIKE ? OR ct.email LIKE ? OR ct.job_title LIKE ? OR c.name LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }
    if (customerId) {
      where.push('ct.customer_id = ?');
      params.push(Number(customerId));
    }
    if (statusId) {
      where.push('ct.status_option_id = ?');
      params.push(Number(statusId));
    }

    const whereSql = where.join(' AND ');
    const countRows = await query(
      `SELECT COUNT(*) AS total FROM contacts ct LEFT JOIN customers c ON ct.customer_id = c.id WHERE ${whereSql}`,
      params
    );
    const total = countRows[0].total;

    const rows = await query(
      `SELECT ct.*,
              c.name AS customer_name,
              st.option_label AS status_label, st.color_hex AS status_color,
              dept.option_label AS department_label,
              u.full_name AS owner_name
       FROM contacts ct
       LEFT JOIN customers c ON ct.customer_id = c.id
       LEFT JOIN dropdown_options st ON ct.status_option_id = st.id
       LEFT JOIN dropdown_options dept ON ct.department_option_id = dept.id
       LEFT JOIN users u ON ct.owner_id = u.id
       WHERE ${whereSql}
       ORDER BY ct.${sortBy} ${sortDir}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      success: true,
      data: rows,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  [
    body('first_name').trim().isLength({ min: 1, max: 80 }),
    body('last_name').trim().isLength({ min: 1, max: 80 }),
    body('customer_id').optional({ nullable: true }).isInt({ min: 1 }),
    body('email').optional({ nullable: true, checkFalsy: true }).isEmail(),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const {
        customer_id = null,
        first_name,
        last_name,
        email = null,
        phone = null,
        job_title = null,
        department = null,
        department_option_id = null,
        status_option_id = null,
        is_primary = false,
        notes = null,
        owner_id = req.user.id,
      } = req.body;

      if (customer_id) {
        const cust = await query('SELECT id FROM customers WHERE id = ? AND firm_id = ? LIMIT 1', [customer_id, req.tenantId]);
        if (!cust.length) {
          return res.status(400).json({ success: false, message: 'Customer does not belong to active firm' });
        }
      }

      const ins = await query(
        `INSERT INTO contacts (firm_id, customer_id, first_name, last_name, email, phone, job_title, department, department_option_id, status_option_id, is_primary, notes, owner_id, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.tenantId,
          customer_id || null,
          first_name,
          last_name,
          email,
          phone,
          job_title,
          department,
          department_option_id || null,
          status_option_id || null,
          is_primary ? 1 : 0,
          notes,
          owner_id || req.user.id,
          req.user.id,
        ]
      );

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CREATE_CONTACT',
        entityType: 'contact',
        entityId: ins.insertId,
        description: `Created contact "${first_name} ${last_name}"`,
        ipAddress: req.ip,
      });

      const created = await query('SELECT * FROM contacts WHERE id = ? AND firm_id = ?', [ins.insertId, req.tenantId]);
      return res.status(201).json({ success: true, data: created[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.put(
  '/:id',
  [
    param('id').isInt({ min: 1 }),
    body('first_name').trim().isLength({ min: 1, max: 80 }),
    body('last_name').trim().isLength({ min: 1, max: 80 }),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const existing = await query('SELECT * FROM contacts WHERE id = ? AND firm_id = ? LIMIT 1', [id, req.tenantId]);
      if (!existing.length) {
        return res.status(404).json({ success: false, message: 'Contact not found' });
      }
      const cur = existing[0];

      const {
        customer_id = cur.customer_id,
        first_name,
        last_name,
        email = cur.email,
        phone = cur.phone,
        job_title = cur.job_title,
        department = cur.department,
        department_option_id = cur.department_option_id,
        status_option_id = cur.status_option_id,
        is_primary = cur.is_primary,
        notes = cur.notes,
        owner_id = cur.owner_id,
      } = req.body;

      if (customer_id) {
        const cust = await query('SELECT id FROM customers WHERE id = ? AND firm_id = ? LIMIT 1', [customer_id, req.tenantId]);
        if (!cust.length) {
          return res.status(400).json({ success: false, message: 'Customer does not belong to active firm' });
        }
      }

      await query(
        `UPDATE contacts
         SET customer_id = ?, first_name = ?, last_name = ?, email = ?, phone = ?, job_title = ?, department = ?, department_option_id = ?, status_option_id = ?, is_primary = ?, notes = ?, owner_id = ?
         WHERE id = ? AND firm_id = ?`,
        [
          customer_id || null,
          first_name,
          last_name,
          email,
          phone,
          job_title,
          department,
          department_option_id || null,
          status_option_id || null,
          is_primary ? 1 : 0,
          notes,
          owner_id || null,
          id,
          req.tenantId,
        ]
      );

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'UPDATE_CONTACT',
        entityType: 'contact',
        entityId: id,
        description: `Updated contact "${first_name} ${last_name}"`,
        ipAddress: req.ip,
      });

      const updated = await query('SELECT * FROM contacts WHERE id = ? AND firm_id = ?', [id, req.tenantId]);
      return res.json({ success: true, data: updated[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  '/:id',
  authorize('super_app_admin', 'firm_admin', 'manager'),
  [param('id').isInt({ min: 1 })],
  validateRequest,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const existing = await query('SELECT id, first_name, last_name FROM contacts WHERE id = ? AND firm_id = ? LIMIT 1', [id, req.tenantId]);
      if (!existing.length) {
        return res.status(404).json({ success: false, message: 'Contact not found' });
      }

      await query('DELETE FROM contacts WHERE id = ? AND firm_id = ?', [id, req.tenantId]);

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'DELETE_CONTACT',
        entityType: 'contact',
        entityId: id,
        description: `Deleted contact "${existing[0].first_name} ${existing[0].last_name}"`,
        ipAddress: req.ip,
      });

      return res.json({ success: true, message: 'Contact deleted successfully' });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
