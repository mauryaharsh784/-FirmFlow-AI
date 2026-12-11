const express = require('express');
const { query } = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { resolveTenant } = require('../middleware/tenant');

const router = express.Router();

router.use(authenticate, resolveTenant({ requireTenant: true }));

router.get('/overview', async (req, res, next) => {
  try {
    const firmId = req.tenantId;
    const [firm] = await query(
      `SELECT f.id, f.name, f.base_currency_code, cur.symbol AS base_currency_symbol
       FROM firms f LEFT JOIN currencies cur ON f.base_currency_code = cur.code
       WHERE f.id = ? LIMIT 1`,
      [firmId]
    );

    const dealsByStage = await query(
      `SELECT ps.name AS stageName, ps.color_hex AS colorHex,
              COUNT(d.id) AS dealCount,
              COALESCE(SUM(d.base_amount), 0) AS baseAmountTotal
       FROM pipeline_stages ps
       LEFT JOIN deals d ON d.stage_id = ps.id AND d.firm_id = ps.firm_id
       WHERE ps.firm_id = ? AND ps.is_active = 1
       GROUP BY ps.id, ps.name, ps.color_hex, ps.sort_order
       ORDER BY ps.sort_order ASC`,
      [firmId]
    );

    const dealsByCurrency = await query(
      `SELECT d.currency_code AS currencyCode, cur.symbol,
              COUNT(d.id) AS dealCount,
              COALESCE(SUM(d.amount), 0) AS rawAmountTotal,
              COALESCE(SUM(d.base_amount), 0) AS convertedBaseTotal
       FROM deals d
       LEFT JOIN currencies cur ON d.currency_code = cur.code
       WHERE d.firm_id = ?
       GROUP BY d.currency_code, cur.symbol
       ORDER BY convertedBaseTotal DESC`,
      [firmId]
    );

    const dealsByStatus = await query(
      `SELECT status, COUNT(*) AS count, COALESCE(SUM(base_amount), 0) AS baseTotal
       FROM deals WHERE firm_id = ?
       GROUP BY status`,
      [firmId]
    );

    const leadsFunnel = await query(
      `SELECT COALESCE(st.option_label, 'Unspecified') AS statusName,
              COALESCE(st.color_hex, '#64748b') AS colorHex,
              COUNT(l.id) AS count,
              COALESCE(SUM(l.base_estimated_value), 0) AS baseEstimatedTotal
       FROM leads l
       LEFT JOIN dropdown_options st ON l.status_option_id = st.id
       WHERE l.firm_id = ?
       GROUP BY st.id, st.option_label, st.color_hex`,
      [firmId]
    );

    const repPerformance = await query(
      `SELECT u.id, u.full_name AS repName, u.role,
              COUNT(d.id) AS dealCount,
              COALESCE(SUM(CASE WHEN d.status = 'won' THEN d.base_amount ELSE 0 END), 0) AS wonRevenueBase,
              COALESCE(SUM(CASE WHEN d.status = 'open' THEN d.base_amount ELSE 0 END), 0) AS openPipelineBase
       FROM users u
       LEFT JOIN deals d ON d.owner_id = u.id AND d.firm_id = u.firm_id
       WHERE u.firm_id = ? AND u.is_active = 1
       GROUP BY u.id, u.full_name, u.role
       ORDER BY wonRevenueBase DESC, openPipelineBase DESC`,
      [firmId]
    );

    res.json({
      success: true,
      data: {
        firm,
        dealsByStage,
        dealsByCurrency,
        dealsByStatus,
        leadsFunnel,
        repPerformance,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
