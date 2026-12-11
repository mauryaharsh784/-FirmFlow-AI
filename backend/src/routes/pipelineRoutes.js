const express = require('express');
const { body, param } = require('express-validator');
const { query } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { resolveTenant } = require('../middleware/tenant');
const { validateRequest } = require('../middleware/validate');
const { logActivity } = require('../services/activityLogger');

const router = express.Router();

router.use(authenticate, resolveTenant({ requireTenant: true }));

router.get('/', async (req, res, next) => {
  try {
    const includeInactive = req.query.includeInactive === 'true';
    const stages = await query(
      `SELECT * FROM pipeline_stages
       WHERE firm_id = ? ${includeInactive ? '' : 'AND is_active = 1'}
       ORDER BY sort_order ASC, id ASC`,
      [req.tenantId]
    );
    res.json({ success: true, data: stages });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  authorize('super_app_admin', 'firm_admin'),
  [
    body('name').trim().isLength({ min: 2, max: 80 }),
    body('probability_pct').isInt({ min: 0, max: 100 }),
    body('color_hex').optional().matches(/^#[0-9A-Fa-f]{6}$/),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { name, probability_pct, color_hex = '#3b82f6', sort_order = 10, is_won = false, is_lost = false } = req.body;
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

      const ins = await query(
        `INSERT INTO pipeline_stages (firm_id, name, slug, sort_order, probability_pct, color_hex, is_won, is_lost, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [req.tenantId, name, `${slug}-${Date.now().toString().slice(-4)}`, sort_order, probability_pct, color_hex, is_won ? 1 : 0, is_lost ? 1 : 0]
      );

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CREATE_PIPELINE_STAGE',
        entityType: 'pipeline_stage',
        entityId: ins.insertId,
        description: `Added pipeline stage "${name}"`,
        ipAddress: req.ip,
      });

      const created = await query('SELECT * FROM pipeline_stages WHERE id = ?', [ins.insertId]);
      res.status(201).json({ success: true, data: created[0] });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/:id',
  authorize('super_app_admin', 'firm_admin'),
  [param('id').isInt({ min: 1 }), body('name').trim().isLength({ min: 2, max: 80 }), body('probability_pct').isInt({ min: 0, max: 100 })],
  validateRequest,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const rows = await query('SELECT * FROM pipeline_stages WHERE id = ? AND firm_id = ? LIMIT 1', [id, req.tenantId]);
      if (!rows.length) {
        return res.status(404).json({ success: false, message: 'Pipeline stage not found' });
      }
      const cur = rows[0];
      const {
        name,
        probability_pct,
        color_hex = cur.color_hex,
        sort_order = cur.sort_order,
        is_active = cur.is_active,
      } = req.body;

      await query(
        `UPDATE pipeline_stages SET name = ?, probability_pct = ?, color_hex = ?, sort_order = ?, is_active = ? WHERE id = ? AND firm_id = ?`,
        [name, probability_pct, color_hex, sort_order, is_active ? 1 : 0, id, req.tenantId]
      );

      const updated = await query('SELECT * FROM pipeline_stages WHERE id = ?', [id]);
      return res.json({ success: true, data: updated[0] });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
