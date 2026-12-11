const express = require('express');
const { body, param } = require('express-validator');
const { query } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { resolveTenant } = require('../middleware/tenant');
const { validateRequest } = require('../middleware/validate');
const { logActivity } = require('../services/activityLogger');

const router = express.Router();

router.use(authenticate, resolveTenant({ requireTenant: false }));

router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await query('SELECT * FROM dropdown_categories ORDER BY label ASC');
    res.json({ success: true, data: categories });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/categories',
  authorize('super_app_admin', 'firm_admin'),
  [
    body('category_key').trim().matches(/^[a-z0-9_]+$/).isLength({ min: 3, max: 64 }),
    body('label').trim().isLength({ min: 2, max: 100 }),
    body('description').optional().trim().isLength({ max: 255 }),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { category_key, label, description = null } = req.body;
      const existing = await query('SELECT id FROM dropdown_categories WHERE category_key = ? LIMIT 1', [category_key]);
      if (existing.length) {
        return res.status(409).json({ success: false, message: 'Category key already exists' });
      }
      const ins = await query(
        `INSERT INTO dropdown_categories (category_key, label, description, is_system, is_system_locked)
         VALUES (?, ?, ?, 0, 0)`,
        [category_key, label, description]
      );
      const created = await query('SELECT * FROM dropdown_categories WHERE id = ?', [ins.insertId]);
      return res.status(201).json({ success: true, data: created[0] });
    } catch (err) {
      return next(err);
    }
  }
);

// Fetch options grouped or filtered by ?category=... or ?categories=a,b
router.get('/', async (req, res, next) => {
  try {
    const includeInactive = req.query.includeInactive === 'true';
    const singleCategory = req.query.category || '';
    const multiCategories = req.query.categories ? String(req.query.categories).split(',').map((s) => s.trim()).filter(Boolean) : [];

    const where = ['1=1'];
    const params = [];

    if (req.tenantId !== null) {
      where.push('(d.firm_id IS NULL OR d.firm_id = ?)');
      params.push(req.tenantId);
    } else if (req.user.role === 'super_app_admin' && req.query.scope === 'global') {
      where.push('d.firm_id IS NULL');
    }

    if (!includeInactive) {
      where.push('d.is_active = 1');
    }
    if (singleCategory) {
      where.push('d.category_key = ?');
      params.push(singleCategory);
    } else if (multiCategories.length) {
      where.push(`d.category_key IN (${multiCategories.map(() => '?').join(',')})`);
      params.push(...multiCategories);
    }

    const rows = await query(
      `SELECT d.*, c.label AS category_label
       FROM dropdown_options d
       JOIN dropdown_categories c ON d.category_key = c.category_key
       WHERE ${where.join(' AND ')}
       ORDER BY d.category_key ASC, d.sort_order ASC, d.id ASC`,
      params
    );

    if (multiCategories.length) {
      const grouped = {};
      for (const cat of multiCategories) grouped[cat] = [];
      for (const row of rows) {
        if (!grouped[row.category_key]) grouped[row.category_key] = [];
        grouped[row.category_key].push(row);
      }
      return res.json({ success: true, data: grouped });
    }

    return res.json({ success: true, data: rows });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/options',
  authorize('super_app_admin', 'firm_admin'),
  [
    body('category_key').trim().notEmpty(),
    body('option_label').trim().isLength({ min: 1, max: 120 }),
    body('option_value').optional().trim().isLength({ min: 1, max: 80 }),
    body('color_hex').optional().matches(/^#[0-9A-Fa-f]{6}$/),
    body('sort_order').optional().isInt({ min: 0, max: 10000 }),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const {
        category_key,
        option_label,
        option_value,
        color_hex = '#64748b',
        sort_order = 10,
        is_default = false,
      } = req.body;

      const catCheck = await query('SELECT category_key, is_system_locked FROM dropdown_categories WHERE category_key = ? LIMIT 1', [category_key]);
      if (!catCheck.length) {
        return res.status(400).json({ success: false, message: 'Invalid dropdown category' });
      }
      if (catCheck[0].is_system_locked) {
        return res.status(403).json({
          success: false,
          message: `Category "${category_key}" is system-protected and cannot be modified`,
        });
      }

      const targetFirmId = req.user.role === 'super_app_admin' && req.tenantId === null ? null : req.tenantId;
      const computedValue =
        option_value ||
        option_label
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/(^_|_$)/g, '');

      const ins = await query(
        `INSERT INTO dropdown_options (firm_id, category_key, option_value, option_label, color_hex, sort_order, is_active, is_default, created_by)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [targetFirmId, category_key, computedValue, option_label, color_hex, sort_order, is_default ? 1 : 0, req.user.id]
      );

      await logActivity({
        firmId: targetFirmId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CREATE_DROPDOWN_OPTION',
        entityType: 'dropdown_option',
        entityId: ins.insertId,
        description: `Added dropdown option "${option_label}" under ${category_key}`,
        ipAddress: req.ip,
      });

      const created = await query('SELECT * FROM dropdown_options WHERE id = ?', [ins.insertId]);
      return res.status(201).json({ success: true, data: created[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.put(
  '/options/:id',
  authorize('super_app_admin', 'firm_admin'),
  [
    param('id').isInt({ min: 1 }),
    body('option_label').trim().isLength({ min: 1, max: 120 }),
    body('sort_order').optional().isInt({ min: 0, max: 10000 }),
    body('color_hex').optional().matches(/^#[0-9A-Fa-f]{6}$/),
    body('is_active').optional().isBoolean(),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const rows = await query(
        `SELECT d.*, c.is_system_locked
         FROM dropdown_options d
         JOIN dropdown_categories c ON d.category_key = c.category_key
         WHERE d.id = ? LIMIT 1`,
        [id]
      );
      if (!rows.length) {
        return res.status(404).json({ success: false, message: 'Dropdown option not found' });
      }
      const cur = rows[0];
      if (cur.is_system_locked) {
        return res.status(403).json({ success: false, message: 'System-protected dropdown options cannot be modified' });
      }

      // Firm Admin can only edit their own firm options (cannot mutate global system defaults owned by NULL firm_id)
      if (req.user.role !== 'super_app_admin' && cur.firm_id !== req.tenantId) {
        return res.status(403).json({
          success: false,
          message: 'Firm Admins can edit firm-specific options. Create a firm option or contact Super App Admin for global defaults.',
        });
      }

      const {
        option_label,
        color_hex = cur.color_hex,
        sort_order = cur.sort_order,
        is_active = cur.is_active,
        is_default = cur.is_default,
      } = req.body;

      await query(
        `UPDATE dropdown_options
         SET option_label = ?, color_hex = ?, sort_order = ?, is_active = ?, is_default = ?
         WHERE id = ?`,
        [option_label, color_hex, sort_order, is_active ? 1 : 0, is_default ? 1 : 0, id]
      );

      await logActivity({
        firmId: cur.firm_id,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'UPDATE_DROPDOWN_OPTION',
        entityType: 'dropdown_option',
        entityId: id,
        description: `Updated dropdown option "${option_label}" (active=${Boolean(is_active)})`,
        ipAddress: req.ip,
      });

      const updated = await query('SELECT * FROM dropdown_options WHERE id = ?', [id]);
      return res.json({ success: true, data: updated[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/options/:id/toggle',
  authorize('super_app_admin', 'firm_admin'),
  [param('id').isInt({ min: 1 })],
  validateRequest,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const rows = await query(
        `SELECT d.*, c.is_system_locked
         FROM dropdown_options d
         JOIN dropdown_categories c ON d.category_key = c.category_key
         WHERE d.id = ? LIMIT 1`,
        [id]
      );
      if (!rows.length) {
        return res.status(404).json({ success: false, message: 'Dropdown option not found' });
      }
      const cur = rows[0];
      if (cur.is_system_locked) {
        return res.status(403).json({ success: false, message: 'System-protected dropdown options cannot be modified' });
      }
      if (req.user.role !== 'super_app_admin' && cur.firm_id !== req.tenantId) {
        return res.status(403).json({
          success: false,
          message: 'Firm Admins can only toggle firm-specific dropdown options',
        });
      }
      const nextActive = cur.is_active ? 0 : 1;
      await query('UPDATE dropdown_options SET is_active = ? WHERE id = ?', [nextActive, id]);

      await logActivity({
        firmId: cur.firm_id,
        userId: req.user.id,
        userRole: req.user.role,
        action: nextActive ? 'ACTIVATE_DROPDOWN' : 'DEACTIVATE_DROPDOWN',
        entityType: 'dropdown_option',
        entityId: id,
        description: `${nextActive ? 'Activated' : 'Deactivated'} dropdown option "${cur.option_label}"`,
        ipAddress: req.ip,
      });

      return res.json({ success: true, data: { id, is_active: Boolean(nextActive) } });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/options/reorder',
  authorize('super_app_admin', 'firm_admin'),
  [body('items').isArray({ min: 1 })],
  validateRequest,
  async (req, res, next) => {
    try {
      for (const item of req.body.items) {
        if (!item.id || typeof item.sort_order !== 'number') continue;
        if (req.user.role === 'super_app_admin') {
          await query('UPDATE dropdown_options SET sort_order = ? WHERE id = ?', [item.sort_order, item.id]);
        } else {
          await query('UPDATE dropdown_options SET sort_order = ? WHERE id = ? AND firm_id = ?', [
            item.sort_order,
            item.id,
            req.tenantId,
          ]);
        }
      }
      return res.json({ success: true, message: 'Dropdown order updated' });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
