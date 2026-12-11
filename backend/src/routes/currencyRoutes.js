const express = require('express');
const { body } = require('express-validator');
const { query } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { resolveTenant } = require('../middleware/tenant');
const { validateRequest } = require('../middleware/validate');
const { logActivity } = require('../services/activityLogger');

const router = express.Router();

router.use(authenticate, resolveTenant({ requireTenant: false }));

router.get('/countries', async (_req, res, next) => {
  try {
    const rows = await query('SELECT * FROM countries WHERE is_active = 1 ORDER BY name ASC');
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/currencies', async (_req, res, next) => {
  try {
    const rows = await query('SELECT * FROM currencies WHERE is_active = 1 ORDER BY code ASC');
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/rates', async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT er.*, f.name AS firm_name, u.full_name AS updated_by_name
       FROM exchange_rates er
       LEFT JOIN firms f ON er.firm_id = f.id
       LEFT JOIN users u ON er.updated_by = u.id
       WHERE er.firm_id IS NULL OR er.firm_id = ?
       ORDER BY er.firm_id DESC, er.from_currency ASC, er.to_currency ASC`,
      [req.tenantId || 0]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/rates',
  authorize('super_app_admin', 'firm_admin'),
  [
    body('from_currency').trim().isLength({ min: 3, max: 3 }).toUpperCase(),
    body('to_currency').trim().isLength({ min: 3, max: 3 }).toUpperCase(),
    body('rate').isFloat({ gt: 0 }),
    body('is_demo_rate').optional().isBoolean(),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { from_currency, to_currency, rate, is_demo_rate = false, scope = 'auto' } = req.body;
      if (from_currency === to_currency) {
        return res.status(400).json({ success: false, message: 'Source and target currencies must differ' });
      }

      const targetFirmId =
        req.user.role === 'super_app_admin' && (scope === 'global' || req.tenantId === null)
          ? null
          : req.tenantId;

      const existing = await query(
        `SELECT id FROM exchange_rates
         WHERE ((firm_id IS NULL AND ? IS NULL) OR firm_id = ?) AND from_currency = ? AND to_currency = ? LIMIT 1`,
        [targetFirmId, targetFirmId, from_currency, to_currency]
      );

      if (existing.length) {
        await query(
          `UPDATE exchange_rates SET rate = ?, is_demo_rate = ?, effective_date = CURDATE(), updated_by = ? WHERE id = ?`,
          [Number(rate), is_demo_rate ? 1 : 0, req.user.id, existing[0].id]
        );
      } else {
        await query(
          `INSERT INTO exchange_rates (firm_id, from_currency, to_currency, rate, is_demo_rate, effective_date, updated_by)
           VALUES (?, ?, ?, ?, ?, CURDATE(), ?)`,
          [targetFirmId, from_currency, to_currency, Number(rate), is_demo_rate ? 1 : 0, req.user.id]
        );
      }

      await logActivity({
        firmId: targetFirmId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'UPSERT_EXCHANGE_RATE',
        entityType: 'exchange_rate',
        entityId: `${from_currency}_${to_currency}`,
        description: `Set exchange rate ${from_currency} -> ${to_currency} = ${rate}`,
        ipAddress: req.ip,
      });

      return res.json({ success: true, message: 'Exchange rate saved successfully' });
    } catch (err) {
      return next(err);
    }
  }
);

router.put(
  '/firm-base-currency',
  authorize('super_app_admin', 'firm_admin'),
  [body('base_currency_code').trim().isLength({ min: 3, max: 3 }).toUpperCase()],
  validateRequest,
  async (req, res, next) => {
    try {
      if (!req.tenantId) {
        return res.status(400).json({ success: false, message: 'Select a target firm first' });
      }
      const { base_currency_code } = req.body;
      const curCheck = await query('SELECT code FROM currencies WHERE code = ? AND is_active = 1 LIMIT 1', [base_currency_code]);
      if (!curCheck.length) {
        return res.status(400).json({ success: false, message: 'Unsupported currency code' });
      }

      await query('UPDATE firms SET base_currency_code = ? WHERE id = ?', [base_currency_code, req.tenantId]);

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'UPDATE_BASE_CURRENCY',
        entityType: 'firm',
        entityId: req.tenantId,
        description: `Updated firm base currency to ${base_currency_code}`,
        ipAddress: req.ip,
      });

      return res.json({ success: true, data: { firmId: req.tenantId, base_currency_code } });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
