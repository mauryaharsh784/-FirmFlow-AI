const express = require('express');
const { query } = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { resolveTenant } = require('../middleware/tenant');

const router = express.Router();

router.use(authenticate, resolveTenant({ requireTenant: false }));

router.get('/summary', async (req, res, next) => {
  try {
    // Platform-wide overview for Super App Admin when no firm is selected
    if (req.user.role === 'super_app_admin' && req.tenantId === null) {
      const [firmStats] = await query(
        `SELECT COUNT(*) AS totalFirms,
                SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS activeFirms
         FROM firms`
      );
      const [userStats] = await query('SELECT COUNT(*) AS totalUsers FROM users');
      const [dealStats] = await query(
        `SELECT COUNT(*) AS totalDeals,
                SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS openDeals,
                SUM(CASE WHEN status = 'won' THEN 1 ELSE 0 END) AS wonDeals
         FROM deals`
      );
      const [leadStats] = await query('SELECT COUNT(*) AS totalLeads FROM leads');
      const [custStats] = await query('SELECT COUNT(*) AS totalCustomers FROM customers');

      const firmsBreakdown = await query(
        `SELECT f.id, f.name, f.slug, f.country_code, f.base_currency_code, cur.symbol AS currency_symbol, f.plan_tier, f.is_active,
                (SELECT COUNT(*) FROM users u WHERE u.firm_id = f.id) AS users_count,
                (SELECT COUNT(*) FROM customers c WHERE c.firm_id = f.id) AS customers_count,
                (SELECT COUNT(*) FROM leads l WHERE l.firm_id = f.id) AS leads_count,
                (SELECT COUNT(*) FROM deals d WHERE d.firm_id = f.id) AS deals_count,
                (SELECT COALESCE(SUM(d.base_amount), 0) FROM deals d WHERE d.firm_id = f.id AND d.status = 'open') AS open_pipeline_base,
                (SELECT COALESCE(SUM(d.base_amount), 0) FROM deals d WHERE d.firm_id = f.id AND d.status = 'won') AS won_revenue_base
         FROM firms f
         LEFT JOIN currencies cur ON f.base_currency_code = cur.code
         ORDER BY f.id ASC`
      );

      const recentActivity = await query(
        `SELECT a.*, u.full_name AS actor_name, f.name AS firm_name
         FROM activity_logs a
         LEFT JOIN users u ON a.user_id = u.id
         LEFT JOIN firms f ON a.firm_id = f.id
         ORDER BY a.created_at DESC
         LIMIT 12`
      );

      return res.json({
        success: true,
        data: {
          mode: 'platform',
          kpis: {
            totalFirms: firmStats.totalFirms,
            activeFirms: firmStats.activeFirms,
            totalUsers: userStats.totalUsers,
            totalCustomers: custStats.totalCustomers,
            totalLeads: leadStats.totalLeads,
            totalDeals: dealStats.totalDeals,
            openDeals: dealStats.openDeals || 0,
            wonDeals: dealStats.wonDeals || 0,
          },
          firmsBreakdown,
          recentActivity,
        },
      });
    }

    // Tenant-scoped dashboard
    const firmId = req.tenantId;
    const [firmInfo] = await query(
      `SELECT f.id, f.name, f.base_currency_code, f.country_code, cur.symbol AS currency_symbol
       FROM firms f
       LEFT JOIN currencies cur ON f.base_currency_code = cur.code
       WHERE f.id = ? LIMIT 1`,
      [firmId]
    );

    const [customersKpi] = await query('SELECT COUNT(*) AS total FROM customers WHERE firm_id = ?', [firmId]);
    const [leadsKpi] = await query(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN is_converted = 0 THEN 1 ELSE 0 END) AS activeLeads,
              SUM(CASE WHEN is_converted = 1 THEN 1 ELSE 0 END) AS convertedLeads
       FROM leads WHERE firm_id = ?`,
      [firmId]
    );
    const [dealsKpi] = await query(
      `SELECT COUNT(*) AS totalDeals,
              SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS openDeals,
              SUM(CASE WHEN status = 'won' THEN 1 ELSE 0 END) AS wonDeals,
              COALESCE(SUM(CASE WHEN status = 'open' THEN base_amount ELSE 0 END), 0) AS openPipelineValue,
              COALESCE(SUM(CASE WHEN status = 'won' THEN base_amount ELSE 0 END), 0) AS wonRevenueValue
       FROM deals WHERE firm_id = ?`,
      [firmId]
    );
    const [tasksKpi] = await query(
      `SELECT COUNT(*) AS totalTasks,
              SUM(CASE WHEN t.completed_at IS NULL THEN 1 ELSE 0 END) AS openTasks,
              SUM(CASE WHEN t.completed_at IS NULL AND t.due_date < NOW() THEN 1 ELSE 0 END) AS overdueTasks
       FROM tasks t
       WHERE t.firm_id = ? ${req.user.role === 'team_user' ? 'AND t.assigned_to = ?' : ''}`,
      req.user.role === 'team_user' ? [firmId, req.user.id] : [firmId]
    );

    const pipelineByStage = await query(
      `SELECT ps.id, ps.name, ps.color_hex, ps.sort_order,
              COUNT(d.id) AS dealCount,
              COALESCE(SUM(d.base_amount), 0) AS totalBaseAmount
       FROM pipeline_stages ps
       LEFT JOIN deals d ON d.stage_id = ps.id AND d.firm_id = ps.firm_id
       WHERE ps.firm_id = ? AND ps.is_active = 1
       GROUP BY ps.id, ps.name, ps.color_hex, ps.sort_order
       ORDER BY ps.sort_order ASC`,
      [firmId]
    );

    const leadsBySource = await query(
      `SELECT COALESCE(opt.option_label, 'Unspecified') AS sourceName,
              COALESCE(opt.color_hex, '#64748b') AS colorHex,
              COUNT(l.id) AS count
       FROM leads l
       LEFT JOIN dropdown_options opt ON l.source_option_id = opt.id
       WHERE l.firm_id = ?
       GROUP BY opt.id, opt.option_label, opt.color_hex
       ORDER BY count DESC`,
      [firmId]
    );

    const upcomingTasks = await query(
      `SELECT t.id, t.title, t.due_date, t.entity_type, t.entity_id,
              p.option_label AS priority_label, p.color_hex AS priority_color,
              s.option_label AS status_label, u.full_name AS assignee_name
       FROM tasks t
       LEFT JOIN dropdown_options p ON t.priority_option_id = p.id
       LEFT JOIN dropdown_options s ON t.status_option_id = s.id
       LEFT JOIN users u ON t.assigned_to = u.id
       WHERE t.firm_id = ? AND t.completed_at IS NULL
         ${req.user.role === 'team_user' ? 'AND t.assigned_to = ?' : ''}
       ORDER BY t.due_date ASC
       LIMIT 6`,
      req.user.role === 'team_user' ? [firmId, req.user.id] : [firmId]
    );

    const recentActivity = await query(
      `SELECT a.*, u.full_name AS actor_name
       FROM activity_logs a
       LEFT JOIN users u ON a.user_id = u.id
       WHERE a.firm_id = ?
       ORDER BY a.created_at DESC
       LIMIT 10`,
      [firmId]
    );

    return res.json({
      success: true,
      data: {
        mode: 'firm',
        firm: firmInfo,
        kpis: {
          totalCustomers: customersKpi.total || 0,
          totalLeads: leadsKpi.total || 0,
          activeLeads: leadsKpi.activeLeads || 0,
          convertedLeads: leadsKpi.convertedLeads || 0,
          totalDeals: dealsKpi.totalDeals || 0,
          openDeals: dealsKpi.openDeals || 0,
          wonDeals: dealsKpi.wonDeals || 0,
          openPipelineValue: Number(dealsKpi.openPipelineValue || 0),
          wonRevenueValue: Number(dealsKpi.wonRevenueValue || 0),
          openTasks: tasksKpi.openTasks || 0,
          overdueTasks: tasksKpi.overdueTasks || 0,
        },
        pipelineByStage,
        leadsBySource,
        upcomingTasks,
        recentActivity,
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
