const express = require('express');
const { body, param } = require('express-validator');
const { query, getConnection } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const { parsePagination } = require('../utils/pagination');
const { logActivity } = require('../services/activityLogger');

const router = express.Router();

router.use(authenticate, authorize('super_app_admin'));

router.get('/', async (req, res, next) => {
  try {
    const search = (req.query.search || '').trim();
    const status = req.query.status;
    const { page, limit, offset, sortBy, sortDir } = parsePagination(
      req.query,
      ['id', 'name', 'country_code', 'base_currency_code', 'plan_tier', 'created_at'],
      'created_at'
    );

    const where = ['1=1'];
    const params = [];

    if (search) {
      where.push('(f.name LIKE ? OR f.slug LIKE ? OR f.industry LIKE ? OR f.email LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (status === 'active') where.push('f.is_active = 1');
    if (status === 'inactive') where.push('f.is_active = 0');

    const whereSql = where.join(' AND ');
    const countRows = await query(`SELECT COUNT(*) AS total FROM firms f WHERE ${whereSql}`, params);
    const total = countRows[0].total;

    const rows = await query(
      `SELECT f.*, c.name AS country_name, cur.symbol AS currency_symbol,
              (SELECT COUNT(*) FROM users u WHERE u.firm_id = f.id) AS user_count,
              (SELECT COUNT(*) FROM customers cu WHERE cu.firm_id = f.id) AS customer_count,
              (SELECT COUNT(*) FROM deals d WHERE d.firm_id = f.id) AS deal_count
       FROM firms f
       LEFT JOIN countries c ON f.country_code = c.code
       LEFT JOIN currencies cur ON f.base_currency_code = cur.code
       WHERE ${whereSql}
       ORDER BY f.${sortBy} ${sortDir}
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
    body('name').trim().isLength({ min: 2, max: 150 }).withMessage('Firm name is required'),
    body('slug').trim().matches(/^[a-z0-9-]+$/).withMessage('Slug must contain lowercase letters, numbers, and hyphens'),
    body('country_code').trim().isLength({ min: 2, max: 2 }).toUpperCase(),
    body('base_currency_code').trim().isLength({ min: 3, max: 3 }).toUpperCase(),
    body('plan_tier').optional().isIn(['starter', 'growth', 'enterprise']),
    body('max_users').optional().isInt({ min: 1, max: 10000 }),
  ],
  validateRequest,
  async (req, res, next) => {
    const conn = await getConnection();
    try {
      const {
        name,
        slug,
        country_code,
        base_currency_code,
        industry = null,
        email = null,
        phone = null,
        address = null,
        plan_tier = 'growth',
        max_users = 25,
      } = req.body;

      await conn.beginTransaction();

      const [existing] = await conn.execute('SELECT id FROM firms WHERE slug = ? LIMIT 1', [slug]);
      if (existing.length) {
        await conn.rollback();
        return res.status(409).json({ success: false, message: 'Firm slug already exists' });
      }

      const [ins] = await conn.execute(
        `INSERT INTO firms (name, slug, country_code, base_currency_code, industry, email, phone, address, plan_tier, max_users, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [name, slug, country_code, base_currency_code, industry, email, phone, address, plan_tier, max_users]
      );
      const firmId = ins.insertId;

      // Seed default pipeline stages for the new firm
      const defaultStages = [
        ['Prospecting', 'prospecting', 1, 15, '#64748b', 0, 0],
        ['Qualification', 'qualification', 2, 30, '#3b82f6', 0, 0],
        ['Proposal Sent', 'proposal-sent', 3, 55, '#6366f1', 0, 0],
        ['Negotiation', 'negotiation', 4, 80, '#f59e0b', 0, 0],
        ['Closed Won', 'closed-won', 5, 100, '#10b981', 1, 0],
        ['Closed Lost', 'closed-lost', 6, 0, '#ef4444', 0, 1],
      ];
      for (const [sName, sSlug, ord, prob, color, won, lost] of defaultStages) {
        await conn.execute(
          `INSERT INTO pipeline_stages (firm_id, name, slug, sort_order, probability_pct, color_hex, is_won, is_lost, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [firmId, sName, sSlug, ord, prob, color, won, lost]
        );
      }

      await logActivity(
        {
          firmId,
          userId: req.user.id,
          userRole: req.user.role,
          action: 'CREATE_FIRM',
          entityType: 'firm',
          entityId: firmId,
          description: `Created tenant firm "${name}" (${base_currency_code})`,
          ipAddress: req.ip,
        },
        conn
      );

      await conn.commit();
      const [created] = await query('SELECT * FROM firms WHERE id = ?', [firmId]);
      return res.status(201).json({ success: true, data: created });
    } catch (err) {
      await conn.rollback();
      return next(err);
    } finally {
      conn.release();
    }
  }
);

router.put(
  '/:id',
  [
    param('id').isInt({ min: 1 }),
    body('name').trim().isLength({ min: 2, max: 150 }),
    body('country_code').trim().isLength({ min: 2, max: 2 }).toUpperCase(),
    body('base_currency_code').trim().isLength({ min: 3, max: 3 }).toUpperCase(),
    body('plan_tier').optional().isIn(['starter', 'growth', 'enterprise']),
    body('max_users').optional().isInt({ min: 1, max: 10000 }),
    body('is_active').optional().isBoolean(),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const firmId = Number(req.params.id);
      const existing = await query('SELECT * FROM firms WHERE id = ? LIMIT 1', [firmId]);
      if (!existing.length) {
        return res.status(404).json({ success: false, message: 'Firm not found' });
      }

      const {
        name,
        country_code,
        base_currency_code,
        industry = existing[0].industry,
        email = existing[0].email,
        phone = existing[0].phone,
        address = existing[0].address,
        plan_tier = existing[0].plan_tier,
        max_users = existing[0].max_users,
        is_active = existing[0].is_active,
      } = req.body;

      await query(
        `UPDATE firms
         SET name = ?, country_code = ?, base_currency_code = ?, industry = ?, email = ?, phone = ?, address = ?, plan_tier = ?, max_users = ?, is_active = ?
         WHERE id = ?`,
        [name, country_code, base_currency_code, industry, email, phone, address, plan_tier, max_users, is_active ? 1 : 0, firmId]
      );

      await logActivity({
        firmId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'UPDATE_FIRM',
        entityType: 'firm',
        entityId: firmId,
        description: `Updated tenant firm "${name}"`,
        ipAddress: req.ip,
      });

      const updated = await query('SELECT * FROM firms WHERE id = ?', [firmId]);
      return res.json({ success: true, data: updated[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch('/:id/toggle-active', [param('id').isInt({ min: 1 })], validateRequest, async (req, res, next) => {
  try {
    const firmId = Number(req.params.id);
    const rows = await query('SELECT id, name, is_active FROM firms WHERE id = ? LIMIT 1', [firmId]);
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Firm not found' });
    }
    const nextState = rows[0].is_active ? 0 : 1;
    await query('UPDATE firms SET is_active = ? WHERE id = ?', [nextState, firmId]);

    await logActivity({
      firmId,
      userId: req.user.id,
      userRole: req.user.role,
      action: nextState ? 'ACTIVATE_FIRM' : 'DEACTIVATE_FIRM',
      entityType: 'firm',
      entityId: firmId,
      description: `${nextState ? 'Activated' : 'Deactivated'} firm "${rows[0].name}"`,
      ipAddress: req.ip,
    });

    return res.json({ success: true, data: { id: firmId, is_active: Boolean(nextState) } });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
