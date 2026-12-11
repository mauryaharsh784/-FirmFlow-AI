const express = require('express');
const { body, param } = require('express-validator');
const { query, getConnection } = require('../config/db');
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
    const statusId = req.query.status_option_id || '';
    const sourceId = req.query.source_option_id || '';
    const converted = req.query.is_converted;
    const { page, limit, offset, sortBy, sortDir } = parsePagination(
      req.query,
      ['id', 'first_name', 'company_name', 'estimated_value', 'base_estimated_value', 'created_at'],
      'created_at'
    );

    const where = ['l.firm_id = ?'];
    const params = [req.tenantId];

    if (search) {
      where.push('(l.first_name LIKE ? OR l.last_name LIKE ? OR l.company_name LIKE ? OR l.email LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (statusId) {
      where.push('l.status_option_id = ?');
      params.push(Number(statusId));
    }
    if (sourceId) {
      where.push('l.source_option_id = ?');
      params.push(Number(sourceId));
    }
    if (converted === 'true' || converted === '1') where.push('l.is_converted = 1');
    if (converted === 'false' || converted === '0') where.push('l.is_converted = 0');

    const whereSql = where.join(' AND ');
    const countRows = await query(`SELECT COUNT(*) AS total FROM leads l WHERE ${whereSql}`, params);
    const total = countRows[0].total;

    const rows = await query(
      `SELECT l.*,
              src.option_label AS source_label, src.color_hex AS source_color,
              st.option_label AS status_label, st.color_hex AS status_color,
              pr.option_label AS priority_label, pr.color_hex AS priority_color,
              ctry.name AS country_name,
              cur.symbol AS currency_symbol,
              u.full_name AS owner_name
       FROM leads l
       LEFT JOIN dropdown_options src ON l.source_option_id = src.id
       LEFT JOIN dropdown_options st ON l.status_option_id = st.id
       LEFT JOIN dropdown_options pr ON l.priority_option_id = pr.id
       LEFT JOIN countries ctry ON l.country_code = ctry.code
       LEFT JOIN currencies cur ON l.currency_code = cur.code
       LEFT JOIN users u ON l.owner_id = u.id
       WHERE ${whereSql}
       ORDER BY l.${sortBy} ${sortDir}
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
    body('country_code').trim().isLength({ min: 2, max: 2 }).toUpperCase(),
    body('currency_code').trim().isLength({ min: 3, max: 3 }).toUpperCase(),
    body('estimated_value').optional().isFloat({ min: 0 }),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const {
        first_name,
        last_name,
        company_name = null,
        email = null,
        phone = null,
        country_code,
        currency_code,
        estimated_value = 0,
        source_option_id = null,
        status_option_id = null,
        priority_option_id = null,
        owner_id = req.user.id,
        notes = null,
      } = req.body;

      const baseCurrency = await getFirmBaseCurrency(req.tenantId);
      const { baseAmount } = await convertToBaseCurrency(estimated_value, currency_code, baseCurrency, req.tenantId);

      const ins = await query(
        `INSERT INTO leads (firm_id, first_name, last_name, company_name, email, phone, country_code, currency_code, estimated_value, base_estimated_value, source_option_id, status_option_id, priority_option_id, owner_id, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.tenantId,
          first_name,
          last_name,
          company_name,
          email,
          phone,
          country_code,
          currency_code,
          Number(estimated_value) || 0,
          baseAmount,
          source_option_id || null,
          status_option_id || null,
          priority_option_id || null,
          owner_id || req.user.id,
          notes,
          req.user.id,
        ]
      );

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CREATE_LEAD',
        entityType: 'lead',
        entityId: ins.insertId,
        description: `Created lead "${first_name} ${last_name}" (${company_name || 'No company'})`,
        ipAddress: req.ip,
      });

      const created = await query('SELECT * FROM leads WHERE id = ? AND firm_id = ?', [ins.insertId, req.tenantId]);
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
    body('country_code').trim().isLength({ min: 2, max: 2 }).toUpperCase(),
    body('currency_code').trim().isLength({ min: 3, max: 3 }).toUpperCase(),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const existing = await query('SELECT * FROM leads WHERE id = ? AND firm_id = ? LIMIT 1', [id, req.tenantId]);
      if (!existing.length) {
        return res.status(404).json({ success: false, message: 'Lead not found' });
      }
      const cur = existing[0];

      const {
        first_name,
        last_name,
        company_name = cur.company_name,
        email = cur.email,
        phone = cur.phone,
        country_code,
        currency_code,
        estimated_value = cur.estimated_value,
        source_option_id = cur.source_option_id,
        status_option_id = cur.status_option_id,
        priority_option_id = cur.priority_option_id,
        owner_id = cur.owner_id,
        notes = cur.notes,
      } = req.body;

      const baseCurrency = await getFirmBaseCurrency(req.tenantId);
      const { baseAmount } = await convertToBaseCurrency(estimated_value, currency_code, baseCurrency, req.tenantId);

      await query(
        `UPDATE leads
         SET first_name = ?, last_name = ?, company_name = ?, email = ?, phone = ?, country_code = ?, currency_code = ?, estimated_value = ?, base_estimated_value = ?, source_option_id = ?, status_option_id = ?, priority_option_id = ?, owner_id = ?, notes = ?
         WHERE id = ? AND firm_id = ?`,
        [
          first_name,
          last_name,
          company_name,
          email,
          phone,
          country_code,
          currency_code,
          Number(estimated_value) || 0,
          baseAmount,
          source_option_id || null,
          status_option_id || null,
          priority_option_id || null,
          owner_id || null,
          notes,
          id,
          req.tenantId,
        ]
      );

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'UPDATE_LEAD',
        entityType: 'lead',
        entityId: id,
        description: `Updated lead "${first_name} ${last_name}"`,
        ipAddress: req.ip,
      });

      const updated = await query('SELECT * FROM leads WHERE id = ? AND firm_id = ?', [id, req.tenantId]);
      return res.json({ success: true, data: updated[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/convert',
  [
    param('id').isInt({ min: 1 }),
    body('create_deal').optional().isBoolean(),
    body('deal_title').optional().trim().isLength({ max: 180 }),
    body('deal_amount').optional().isFloat({ min: 0 }),
    body('stage_id').optional().isInt({ min: 1 }),
    body('existing_customer_id').optional({ nullable: true }).isInt({ min: 1 }),
  ],
  validateRequest,
  async (req, res, next) => {
    const conn = await getConnection();
    try {
      const leadId = Number(req.params.id);
      await conn.beginTransaction();

      const [leadRows] = await conn.execute('SELECT * FROM leads WHERE id = ? AND firm_id = ? FOR UPDATE', [
        leadId,
        req.tenantId,
      ]);
      if (!leadRows.length) {
        await conn.rollback();
        return res.status(404).json({ success: false, message: 'Lead not found' });
      }
      const lead = leadRows[0];
      if (lead.is_converted) {
        await conn.rollback();
        return res.status(400).json({ success: false, message: 'Lead has already been converted' });
      }

      const {
        create_deal = true,
        deal_title,
        deal_amount,
        deal_currency_code,
        stage_id,
        existing_customer_id = null,
      } = req.body;

      // 1. Resolve or create Customer
      let customerId = existing_customer_id ? Number(existing_customer_id) : null;
      if (customerId) {
        const [custCheck] = await conn.execute('SELECT id FROM customers WHERE id = ? AND firm_id = ? LIMIT 1', [
          customerId,
          req.tenantId,
        ]);
        if (!custCheck.length) {
          await conn.rollback();
          return res.status(400).json({ success: false, message: 'Selected customer does not belong to active firm' });
        }
      } else {
        const [activeStatus] = await conn.execute(
          `SELECT id FROM dropdown_options WHERE category_key = 'customer_status' AND option_value = 'active' LIMIT 1`
        );
        const customerName = lead.company_name || `${lead.first_name} ${lead.last_name}`;
        const [custIns] = await conn.execute(
          `INSERT INTO customers (firm_id, name, status_option_id, country_code, currency_code, email, phone, notes, owner_id, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            req.tenantId,
            customerName,
            activeStatus[0]?.id || null,
            lead.country_code,
            lead.currency_code,
            lead.email,
            lead.phone,
            `Converted from Lead #${lead.id}`,
            lead.owner_id || req.user.id,
            req.user.id,
          ]
        );
        customerId = custIns.insertId;
      }

      // 2. Create Contact linked to Customer
      const [ctStatus] = await conn.execute(
        `SELECT id FROM dropdown_options WHERE category_key = 'contact_status' AND option_value = 'active' LIMIT 1`
      );
      const [contactIns] = await conn.execute(
        `INSERT INTO contacts (firm_id, customer_id, first_name, last_name, email, phone, status_option_id, is_primary, notes, owner_id, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
        [
          req.tenantId,
          customerId,
          lead.first_name,
          lead.last_name,
          lead.email,
          lead.phone,
          ctStatus[0]?.id || null,
          `Converted from Lead #${lead.id}`,
          lead.owner_id || req.user.id,
          req.user.id,
        ]
      );
      const contactId = contactIns.insertId;

      // 3. Optionally Create Deal
      let dealId = null;
      if (create_deal) {
        let targetStageId = stage_id ? Number(stage_id) : null;
        let stageProb = 20;

        if (targetStageId) {
          const [stRows] = await conn.execute(
            'SELECT id, probability_pct FROM pipeline_stages WHERE id = ? AND firm_id = ? LIMIT 1',
            [targetStageId, req.tenantId]
          );
          if (!stRows.length) {
            await conn.rollback();
            return res.status(400).json({ success: false, message: 'Invalid pipeline stage for active firm' });
          }
          stageProb = stRows[0].probability_pct;
        } else {
          const [defStages] = await conn.execute(
            'SELECT id, probability_pct FROM pipeline_stages WHERE firm_id = ? AND is_active = 1 AND is_won = 0 AND is_lost = 0 ORDER BY sort_order ASC LIMIT 1',
            [req.tenantId]
          );
          if (!defStages.length) {
            await conn.rollback();
            return res.status(400).json({ success: false, message: 'No active pipeline stage configured for firm' });
          }
          targetStageId = defStages[0].id;
          stageProb = defStages[0].probability_pct;
        }

        const currCode = (deal_currency_code || lead.currency_code || 'USD').toUpperCase();
        const rawAmount = deal_amount !== undefined ? Number(deal_amount) : Number(lead.estimated_value || 0);
        const baseCurrency = await getFirmBaseCurrency(req.tenantId);
        const { exchangeRate, baseAmount } = await convertToBaseCurrency(rawAmount, currCode, baseCurrency, req.tenantId);

        const [dealIns] = await conn.execute(
          `INSERT INTO deals (firm_id, title, customer_id, contact_id, stage_id, amount, currency_code, exchange_rate_used, base_amount, probability_pct, status, owner_id, notes, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)`,
          [
            req.tenantId,
            deal_title || `${lead.company_name || lead.first_name + ' ' + lead.last_name} Opportunity`,
            customerId,
            contactId,
            targetStageId,
            rawAmount,
            currCode,
            exchangeRate,
            baseAmount,
            stageProb,
            lead.owner_id || req.user.id,
            `Auto-created from Lead #${lead.id} conversion`,
            req.user.id,
          ]
        );
        dealId = dealIns.insertId;
      }

      // 4. Mark Lead Converted
      await conn.execute(
        `UPDATE leads
         SET is_converted = 1, converted_at = NOW(), converted_customer_id = ?, converted_contact_id = ?, converted_deal_id = ?
         WHERE id = ? AND firm_id = ?`,
        [customerId, contactId, dealId, leadId, req.tenantId]
      );

      await logActivity(
        {
          firmId: req.tenantId,
          userId: req.user.id,
          userRole: req.user.role,
          action: 'CONVERT_LEAD',
          entityType: 'lead',
          entityId: leadId,
          description: `Converted lead "${lead.first_name} ${lead.last_name}" into Customer #${customerId}, Contact #${contactId}${dealId ? `, Deal #${dealId}` : ''}`,
          metadata: { customerId, contactId, dealId },
          ipAddress: req.ip,
        },
        conn
      );

      await conn.commit();
      return res.json({
        success: true,
        message: 'Lead converted successfully',
        data: { leadId, customerId, contactId, dealId },
      });
    } catch (err) {
      await conn.rollback();
      return next(err);
    } finally {
      conn.release();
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
      const existing = await query('SELECT id, first_name, last_name FROM leads WHERE id = ? AND firm_id = ? LIMIT 1', [id, req.tenantId]);
      if (!existing.length) {
        return res.status(404).json({ success: false, message: 'Lead not found' });
      }

      await query('DELETE FROM leads WHERE id = ? AND firm_id = ?', [id, req.tenantId]);

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'DELETE_LEAD',
        entityType: 'lead',
        entityId: id,
        description: `Deleted lead "${existing[0].first_name} ${existing[0].last_name}"`,
        ipAddress: req.ip,
      });

      return res.json({ success: true, message: 'Lead deleted successfully' });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
