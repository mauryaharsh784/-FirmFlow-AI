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
    const country = req.query.country_code || '';
    const statusId = req.query.status_option_id || '';
    const { page, limit, offset, sortBy, sortDir } = parsePagination(
      req.query,
      ['id', 'name', 'annual_revenue', 'country_code', 'currency_code', 'created_at'],
      'created_at'
    );

    const where = ['c.firm_id = ?'];
    const params = [req.tenantId];

    if (search) {
      where.push('(c.name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (country) {
      where.push('c.country_code = ?');
      params.push(country);
    }
    if (statusId) {
      where.push('c.status_option_id = ?');
      params.push(Number(statusId));
    }

    const whereSql = where.join(' AND ');
    const countRows = await query(`SELECT COUNT(*) AS total FROM customers c WHERE ${whereSql}`, params);
    const total = countRows[0].total;

    const rows = await query(
      `SELECT c.*,
              ind.option_label AS industry_label, ind.color_hex AS industry_color,
              st.option_label AS status_label, st.color_hex AS status_color,
              ctry.name AS country_name,
              cur.symbol AS currency_symbol,
              u.full_name AS owner_name,
              (SELECT COUNT(*) FROM contacts ct WHERE ct.customer_id = c.id AND ct.firm_id = c.firm_id) AS contacts_count,
              (SELECT COUNT(*) FROM deals d WHERE d.customer_id = c.id AND d.firm_id = c.firm_id) AS deals_count
       FROM customers c
       LEFT JOIN dropdown_options ind ON c.industry_option_id = ind.id
       LEFT JOIN dropdown_options st ON c.status_option_id = st.id
       LEFT JOIN countries ctry ON c.country_code = ctry.code
       LEFT JOIN currencies cur ON c.currency_code = cur.code
       LEFT JOIN users u ON c.owner_id = u.id
       WHERE ${whereSql}
       ORDER BY c.${sortBy} ${sortDir}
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

router.get('/:id', [param('id').isInt({ min: 1 })], validateRequest, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const rows = await query(
      `SELECT c.*, ind.option_label AS industry_label, st.option_label AS status_label,
              ctry.name AS country_name, cur.symbol AS currency_symbol, u.full_name AS owner_name
       FROM customers c
       LEFT JOIN dropdown_options ind ON c.industry_option_id = ind.id
       LEFT JOIN dropdown_options st ON c.status_option_id = st.id
       LEFT JOIN countries ctry ON c.country_code = ctry.code
       LEFT JOIN currencies cur ON c.currency_code = cur.code
       LEFT JOIN users u ON c.owner_id = u.id
       WHERE c.id = ? AND c.firm_id = ? LIMIT 1`,
      [id, req.tenantId]
    );
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    const contacts = await query(
      `SELECT ct.*, st.option_label AS status_label
       FROM contacts ct
       LEFT JOIN dropdown_options st ON ct.status_option_id = st.id
       WHERE ct.customer_id = ? AND ct.firm_id = ? ORDER BY ct.is_primary DESC, ct.id DESC`,
      [id, req.tenantId]
    );
    const deals = await query(
      `SELECT d.*, ps.name AS stage_name, ps.color_hex AS stage_color, cur.symbol AS currency_symbol
       FROM deals d
       LEFT JOIN pipeline_stages ps ON d.stage_id = ps.id
       LEFT JOIN currencies cur ON d.currency_code = cur.code
       WHERE d.customer_id = ? AND d.firm_id = ? ORDER BY d.created_at DESC`,
      [id, req.tenantId]
    );

    return res.json({ success: true, data: { ...rows[0], contacts, deals } });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  [
    body('name').trim().isLength({ min: 2, max: 160 }).withMessage('Customer name is required'),
    body('country_code').trim().isLength({ min: 2, max: 2 }).toUpperCase(),
    body('currency_code').trim().isLength({ min: 3, max: 3 }).toUpperCase(),
    body('annual_revenue').optional().isFloat({ min: 0 }),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const {
        name,
        industry_option_id = null,
        status_option_id = null,
        country_code,
        currency_code,
        annual_revenue = 0,
        website = null,
        email = null,
        phone = null,
        address = null,
        notes = null,
        owner_id = req.user.id,
      } = req.body;

      const ins = await query(
        `INSERT INTO customers (firm_id, name, industry_option_id, status_option_id, country_code, currency_code, annual_revenue, website, email, phone, address, notes, owner_id, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.tenantId,
          name,
          industry_option_id || null,
          status_option_id || null,
          country_code,
          currency_code,
          Number(annual_revenue) || 0,
          website,
          email,
          phone,
          address,
          notes,
          owner_id || req.user.id,
          req.user.id,
        ]
      );

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CREATE_CUSTOMER',
        entityType: 'customer',
        entityId: ins.insertId,
        description: `Created customer "${name}"`,
        ipAddress: req.ip,
      });

      const created = await query('SELECT * FROM customers WHERE id = ? AND firm_id = ?', [ins.insertId, req.tenantId]);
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
    body('name').trim().isLength({ min: 2, max: 160 }),
    body('country_code').trim().isLength({ min: 2, max: 2 }).toUpperCase(),
    body('currency_code').trim().isLength({ min: 3, max: 3 }).toUpperCase(),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const existing = await query('SELECT * FROM customers WHERE id = ? AND firm_id = ? LIMIT 1', [id, req.tenantId]);
      if (!existing.length) {
        return res.status(404).json({ success: false, message: 'Customer not found' });
      }
      const cur = existing[0];

      const {
        name,
        industry_option_id = cur.industry_option_id,
        status_option_id = cur.status_option_id,
        country_code,
        currency_code,
        annual_revenue = cur.annual_revenue,
        website = cur.website,
        email = cur.email,
        phone = cur.phone,
        address = cur.address,
        notes = cur.notes,
        owner_id = cur.owner_id,
      } = req.body;

      await query(
        `UPDATE customers
         SET name = ?, industry_option_id = ?, status_option_id = ?, country_code = ?, currency_code = ?, annual_revenue = ?, website = ?, email = ?, phone = ?, address = ?, notes = ?, owner_id = ?
         WHERE id = ? AND firm_id = ?`,
        [
          name,
          industry_option_id || null,
          status_option_id || null,
          country_code,
          currency_code,
          Number(annual_revenue) || 0,
          website,
          email,
          phone,
          address,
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
        action: 'UPDATE_CUSTOMER',
        entityType: 'customer',
        entityId: id,
        description: `Updated customer "${name}"`,
        ipAddress: req.ip,
      });

      const updated = await query('SELECT * FROM customers WHERE id = ? AND firm_id = ?', [id, req.tenantId]);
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
      const existing = await query('SELECT id, name FROM customers WHERE id = ? AND firm_id = ? LIMIT 1', [id, req.tenantId]);
      if (!existing.length) {
        return res.status(404).json({ success: false, message: 'Customer not found' });
      }

      await query('DELETE FROM customers WHERE id = ? AND firm_id = ?', [id, req.tenantId]);

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'DELETE_CUSTOMER',
        entityType: 'customer',
        entityId: id,
        description: `Deleted customer "${existing[0].name}"`,
        ipAddress: req.ip,
      });

      return res.json({ success: true, message: 'Customer deleted successfully' });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
