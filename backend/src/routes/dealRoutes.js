const express = require('express');
const { body, param } = require('express-validator');
const { query } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { resolveTenant } = require('../middleware/tenant');
const { validateRequest } = require('../middleware/validate');
const { parsePagination } = require('../utils/pagination');
const { convertToBaseCurrency, getFirmBaseCurrency } = require('../services/currencyService');
const { logActivity } = require('../services/activityLogger');

const router = express.Router();

router.use(authenticate, resolveTenant({ requireTenant: true }));

router.get('/', async (req, res, next) => {
  try {
    const search = (req.query.search || '').trim();
    const stageId = req.query.stage_id || '';
    const status = req.query.status || '';
    const { page, limit, offset, sortBy, sortDir } = parsePagination(
      req.query,
      ['id', 'title', 'amount', 'base_amount', 'expected_close_date', 'created_at'],
      'created_at'
    );

    const where = ['d.firm_id = ?'];
    const params = [req.tenantId];

    if (search) {
      where.push('(d.title LIKE ? OR c.name LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like);
    }
    if (stageId) {
      where.push('d.stage_id = ?');
      params.push(Number(stageId));
    }
    if (status) {
      where.push('d.status = ?');
      params.push(status);
    }

    const whereSql = where.join(' AND ');
    const countRows = await query(
      `SELECT COUNT(*) AS total FROM deals d LEFT JOIN customers c ON d.customer_id = c.id WHERE ${whereSql}`,
      params
    );
    const total = countRows[0].total;

    const rows = await query(
      `SELECT d.*,
              c.name AS customer_name,
              CONCAT(ct.first_name, ' ', ct.last_name) AS contact_name,
              ps.name AS stage_name, ps.color_hex AS stage_color, ps.sort_order AS stage_order,
              cur.symbol AS currency_symbol,
              f.base_currency_code,
              bcur.symbol AS base_currency_symbol,
              lr.option_label AS lost_reason_label,
              u.full_name AS owner_name
       FROM deals d
       LEFT JOIN firms f ON d.firm_id = f.id
       LEFT JOIN currencies bcur ON f.base_currency_code = bcur.code
       LEFT JOIN customers c ON d.customer_id = c.id
       LEFT JOIN contacts ct ON d.contact_id = ct.id
       LEFT JOIN pipeline_stages ps ON d.stage_id = ps.id
       LEFT JOIN currencies cur ON d.currency_code = cur.code
       LEFT JOIN dropdown_options lr ON d.lost_reason_option_id = lr.id
       LEFT JOIN users u ON d.owner_id = u.id
       WHERE ${whereSql}
       ORDER BY d.${sortBy} ${sortDir}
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
    body('title').trim().isLength({ min: 2, max: 180 }),
    body('customer_id').isInt({ min: 1 }),
    body('stage_id').isInt({ min: 1 }),
    body('amount').isFloat({ min: 0 }),
    body('currency_code').trim().isLength({ min: 3, max: 3 }).toUpperCase(),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const {
        title,
        customer_id,
        contact_id = null,
        stage_id,
        amount,
        currency_code,
        probability_pct,
        expected_close_date = null,
        lost_reason_option_id = null,
        owner_id = req.user.id,
        notes = null,
      } = req.body;

      const cust = await query('SELECT id FROM customers WHERE id = ? AND firm_id = ? LIMIT 1', [customer_id, req.tenantId]);
      if (!cust.length) {
        return res.status(400).json({ success: false, message: 'Customer does not belong to active firm' });
      }

      const stages = await query('SELECT * FROM pipeline_stages WHERE id = ? AND firm_id = ? LIMIT 1', [stage_id, req.tenantId]);
      if (!stages.length) {
        return res.status(400).json({ success: false, message: 'Pipeline stage does not belong to active firm' });
      }
      const stage = stages[0];
      const status = stage.is_won ? 'won' : stage.is_lost ? 'lost' : 'open';
      const prob = probability_pct !== undefined ? Number(probability_pct) : stage.probability_pct;

      const baseCurrency = await getFirmBaseCurrency(req.tenantId);
      const { exchangeRate, baseAmount } = await convertToBaseCurrency(amount, currency_code, baseCurrency, req.tenantId);

      const ins = await query(
        `INSERT INTO deals (firm_id, title, customer_id, contact_id, stage_id, amount, currency_code, exchange_rate_used, base_amount, probability_pct, expected_close_date, status, lost_reason_option_id, owner_id, notes, closed_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.tenantId,
          title,
          customer_id,
          contact_id || null,
          stage_id,
          Number(amount),
          currency_code,
          exchangeRate,
          baseAmount,
          prob,
          expected_close_date || null,
          status,
          status === 'lost' ? lost_reason_option_id || null : null,
          owner_id || req.user.id,
          notes,
          status !== 'open' ? new Date() : null,
          req.user.id,
        ]
      );

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CREATE_DEAL',
        entityType: 'deal',
        entityId: ins.insertId,
        description: `Created deal "${title}" (${currency_code} ${amount})`,
        ipAddress: req.ip,
      });

      const created = await query('SELECT * FROM deals WHERE id = ? AND firm_id = ?', [ins.insertId, req.tenantId]);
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
    body('title').trim().isLength({ min: 2, max: 180 }),
    body('customer_id').isInt({ min: 1 }),
    body('stage_id').isInt({ min: 1 }),
    body('amount').isFloat({ min: 0 }),
    body('currency_code').trim().isLength({ min: 3, max: 3 }).toUpperCase(),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const existing = await query('SELECT * FROM deals WHERE id = ? AND firm_id = ? LIMIT 1', [id, req.tenantId]);
      if (!existing.length) {
        return res.status(404).json({ success: false, message: 'Deal not found' });
      }
      const cur = existing[0];

      const {
        title,
        customer_id,
        contact_id = cur.contact_id,
        stage_id,
        amount,
        currency_code,
        probability_pct,
        expected_close_date = cur.expected_close_date,
        lost_reason_option_id = cur.lost_reason_option_id,
        owner_id = cur.owner_id,
        notes = cur.notes,
      } = req.body;

      const stages = await query('SELECT * FROM pipeline_stages WHERE id = ? AND firm_id = ? LIMIT 1', [stage_id, req.tenantId]);
      if (!stages.length) {
        return res.status(400).json({ success: false, message: 'Pipeline stage does not belong to active firm' });
      }
      const stage = stages[0];
      const status = stage.is_won ? 'won' : stage.is_lost ? 'lost' : 'open';
      const prob = probability_pct !== undefined ? Number(probability_pct) : stage.probability_pct;

      const baseCurrency = await getFirmBaseCurrency(req.tenantId);
      const { exchangeRate, baseAmount } = await convertToBaseCurrency(amount, currency_code, baseCurrency, req.tenantId);

      await query(
        `UPDATE deals
         SET title = ?, customer_id = ?, contact_id = ?, stage_id = ?, amount = ?, currency_code = ?, exchange_rate_used = ?, base_amount = ?, probability_pct = ?, expected_close_date = ?, status = ?, lost_reason_option_id = ?, owner_id = ?, notes = ?, closed_at = ?
         WHERE id = ? AND firm_id = ?`,
        [
          title,
          customer_id,
          contact_id || null,
          stage_id,
          Number(amount),
          currency_code,
          exchangeRate,
          baseAmount,
          prob,
          expected_close_date || null,
          status,
          status === 'lost' ? lost_reason_option_id || null : null,
          owner_id || null,
          notes,
          status !== 'open' ? cur.closed_at || new Date() : null,
          id,
          req.tenantId,
        ]
      );

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'UPDATE_DEAL',
        entityType: 'deal',
        entityId: id,
        description: `Updated deal "${title}" (${currency_code} ${amount})`,
        ipAddress: req.ip,
      });

      const updated = await query('SELECT * FROM deals WHERE id = ? AND firm_id = ?', [id, req.tenantId]);
      return res.json({ success: true, data: updated[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id/stage',
  [param('id').isInt({ min: 1 }), body('stage_id').isInt({ min: 1 })],
  validateRequest,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const stageId = Number(req.body.stage_id);
      const existing = await query('SELECT * FROM deals WHERE id = ? AND firm_id = ? LIMIT 1', [id, req.tenantId]);
      if (!existing.length) {
        return res.status(404).json({ success: false, message: 'Deal not found' });
      }
      const stages = await query('SELECT * FROM pipeline_stages WHERE id = ? AND firm_id = ? LIMIT 1', [stageId, req.tenantId]);
      if (!stages.length) {
        return res.status(400).json({ success: false, message: 'Invalid pipeline stage' });
      }
      const stage = stages[0];
      const status = stage.is_won ? 'won' : stage.is_lost ? 'lost' : 'open';

      await query(
        `UPDATE deals
         SET stage_id = ?, probability_pct = ?, status = ?, closed_at = ?
         WHERE id = ? AND firm_id = ?`,
        [stageId, stage.probability_pct, status, status !== 'open' ? new Date() : null, id, req.tenantId]
      );

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'MOVE_DEAL_STAGE',
        entityType: 'deal',
        entityId: id,
        description: `Moved deal "${existing[0].title}" to stage "${stage.name}"`,
        ipAddress: req.ip,
      });

      const updated = await query('SELECT * FROM deals WHERE id = ? AND firm_id = ?', [id, req.tenantId]);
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
      const existing = await query('SELECT id, title FROM deals WHERE id = ? AND firm_id = ? LIMIT 1', [id, req.tenantId]);
      if (!existing.length) {
        return res.status(404).json({ success: false, message: 'Deal not found' });
      }

      await query('DELETE FROM deals WHERE id = ? AND firm_id = ?', [id, req.tenantId]);

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'DELETE_DEAL',
        entityType: 'deal',
        entityId: id,
        description: `Deleted deal "${existing[0].title}"`,
        ipAddress: req.ip,
      });

      return res.json({ success: true, message: 'Deal deleted successfully' });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
