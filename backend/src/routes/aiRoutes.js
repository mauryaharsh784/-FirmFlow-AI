const express = require('express');
const { body, param } = require('express-validator');
const { query } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { resolveTenant } = require('../middleware/tenant');
const { validateRequest } = require('../middleware/validate');
const { encryptSecret, maskApiKey } = require('../services/cryptoService');
const { testKeyConnectivity, validateModelForTask } = require('../services/aiOrchestrator');
const { runAgent, approveSuggestedTasks } = require('../services/aiAgentService');
const { logActivity } = require('../services/activityLogger');

const router = express.Router();

router.use(authenticate, resolveTenant({ requireTenant: false }));

// 1. Database-Driven Models & Providers Catalog
router.get('/catalog', async (_req, res, next) => {
  try {
    const models = await query('SELECT * FROM ai_models_catalog WHERE is_active = 1 ORDER BY provider ASC, id ASC');
    res.json({ success: true, data: models });
  } catch (err) {
    next(err);
  }
});

// 2. API Key Management (Prompt 7)
router.get('/keys', authorize('super_app_admin', 'firm_admin'), async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT k.id, k.firm_id, k.provider, k.key_label, k.key_masked, k.model_default, k.base_url,
              k.is_active, k.is_primary, k.priority_order, k.token_usage_total, k.monthly_token_limit,
              k.requests_count, k.rate_limit_status, k.connection_status, k.last_tested_at, k.last_used_at,
              k.last_error, k.cooldown_until, k.created_at, f.name AS firm_name
       FROM ai_api_keys k
       LEFT JOIN firms f ON k.firm_id = f.id
       WHERE k.firm_id IS NULL OR k.firm_id = ?
       ORDER BY k.firm_id DESC, k.is_primary DESC, k.priority_order ASC, k.id ASC`,
      [req.tenantId || 0]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/keys',
  authorize('super_app_admin', 'firm_admin'),
  [
    body('provider').isIn(['openai', 'anthropic', 'google_gemini', 'groq', 'custom', 'local_sandbox']),
    body('key_label').trim().isLength({ min: 2, max: 100 }),
    body('api_key').isString().isLength({ min: 6 }),
    body('priority_order').optional().isInt({ min: 1, max: 100 }),
    body('monthly_token_limit').optional().isInt({ min: 1000 }),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const {
        provider,
        key_label,
        api_key,
        model_default = null,
        base_url = null,
        priority_order = 1,
        monthly_token_limit = 1000000,
        is_primary = false,
        is_active = true,
      } = req.body;
      const targetFirmId = req.user.role === 'super_app_admin' && req.tenantId === null ? null : req.tenantId;
      const encrypted = encryptSecret(api_key);
      const masked = maskApiKey(api_key);

      if (is_primary) {
        await query(
          `UPDATE ai_api_keys SET is_primary = 0 WHERE ((firm_id IS NULL AND ? IS NULL) OR firm_id = ?)`,
          [targetFirmId, targetFirmId]
        );
      }

      const ins = await query(
        `INSERT INTO ai_api_keys (firm_id, provider, key_label, encrypted_key_ciphertext, key_masked, model_default, base_url, is_active, is_primary, priority_order, monthly_token_limit, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          targetFirmId,
          provider,
          key_label,
          encrypted,
          masked,
          model_default,
          base_url,
          is_active ? 1 : 0,
          is_primary ? 1 : 0,
          priority_order,
          monthly_token_limit,
          req.user.id,
        ]
      );

      await logActivity({
        firmId: targetFirmId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'ADD_AI_KEY',
        entityType: 'ai_agent',
        entityId: ins.insertId,
        description: `Added ${provider} API key "${key_label}" (${masked})`,
        ipAddress: req.ip,
      });

      const created = await query(
        `SELECT id, firm_id, provider, key_label, key_masked, model_default, base_url, is_active, is_primary, priority_order, token_usage_total, monthly_token_limit, connection_status, created_at
         FROM ai_api_keys WHERE id = ?`,
        [ins.insertId]
      );
      res.status(201).json({ success: true, data: created[0] });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/keys/:id',
  authorize('super_app_admin', 'firm_admin'),
  [param('id').isInt({ min: 1 }), body('key_label').trim().isLength({ min: 2, max: 100 })],
  validateRequest,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const rows = await query('SELECT * FROM ai_api_keys WHERE id = ? LIMIT 1', [id]);
      if (!rows.length) return res.status(404).json({ success: false, message: 'API key not found' });
      const cur = rows[0];
      if (req.user.role !== 'super_app_admin' && cur.firm_id !== req.tenantId) {
        return res.status(403).json({ success: false, message: 'Cannot edit keys outside your firm' });
      }

      const {
        key_label,
        model_default = cur.model_default,
        base_url = cur.base_url,
        priority_order = cur.priority_order,
        monthly_token_limit = cur.monthly_token_limit,
        is_active = cur.is_active,
        api_key = null,
      } = req.body;

      if (api_key && api_key.trim().length >= 6) {
        await query(
          `UPDATE ai_api_keys SET key_label = ?, model_default = ?, base_url = ?, priority_order = ?, monthly_token_limit = ?, is_active = ?, encrypted_key_ciphertext = ?, key_masked = ?, connection_status = 'untested' WHERE id = ?`,
          [key_label, model_default, base_url, priority_order, monthly_token_limit, is_active ? 1 : 0, encryptSecret(api_key), maskApiKey(api_key), id]
        );
      } else {
        await query(
          `UPDATE ai_api_keys SET key_label = ?, model_default = ?, base_url = ?, priority_order = ?, monthly_token_limit = ?, is_active = ? WHERE id = ?`,
          [key_label, model_default, base_url, priority_order, monthly_token_limit, is_active ? 1 : 0, id]
        );
      }
      return res.json({ success: true, message: 'API key configuration updated' });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch('/keys/:id/primary', authorize('super_app_admin', 'firm_admin'), [param('id').isInt({ min: 1 })], validateRequest, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const rows = await query('SELECT * FROM ai_api_keys WHERE id = ? LIMIT 1', [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Key not found' });
    const k = rows[0];
    if (req.user.role !== 'super_app_admin' && k.firm_id !== req.tenantId) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    await query('UPDATE ai_api_keys SET is_primary = 0 WHERE ((firm_id IS NULL AND ? IS NULL) OR firm_id = ?)', [k.firm_id, k.firm_id]);
    await query('UPDATE ai_api_keys SET is_primary = 1, is_active = 1 WHERE id = ?', [id]);
    return res.json({ success: true, message: `"${k.key_label}" set as primary API key` });
  } catch (err) {
    return next(err);
  }
});

router.patch('/keys/:id/toggle', authorize('super_app_admin', 'firm_admin'), [param('id').isInt({ min: 1 })], validateRequest, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const rows = await query('SELECT id, firm_id, is_active FROM ai_api_keys WHERE id = ? LIMIT 1', [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Key not found' });
    if (req.user.role !== 'super_app_admin' && rows[0].firm_id !== req.tenantId) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    const nextVal = rows[0].is_active ? 0 : 1;
    await query('UPDATE ai_api_keys SET is_active = ? WHERE id = ?', [nextVal, id]);
    return res.json({ success: true, data: { id, is_active: Boolean(nextVal) } });
  } catch (err) {
    return next(err);
  }
});

router.post('/keys/:id/test', authorize('super_app_admin', 'firm_admin'), [param('id').isInt({ min: 1 })], validateRequest, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const rows = await query('SELECT * FROM ai_api_keys WHERE id = ? LIMIT 1', [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Key not found' });
    if (req.user.role !== 'super_app_admin' && rows[0].firm_id !== req.tenantId) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    const result = await testKeyConnectivity(rows[0]);
    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
});

router.delete('/keys/:id', authorize('super_app_admin', 'firm_admin'), [param('id').isInt({ min: 1 })], validateRequest, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const rows = await query('SELECT id, firm_id FROM ai_api_keys WHERE id = ? LIMIT 1', [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Key not found' });
    if (req.user.role !== 'super_app_admin' && rows[0].firm_id !== req.tenantId) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    await query('DELETE FROM ai_api_keys WHERE id = ?', [id]);
    return res.json({ success: true, message: 'API key removed' });
  } catch (err) {
    return next(err);
  }
});

// 3. Task-Based Model Routing Rules
router.get('/routes', async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT r.*, pk.key_label AS primary_key_label, bk.key_label AS backup_key_label
       FROM ai_model_routes r
       LEFT JOIN ai_api_keys pk ON r.primary_key_id = pk.id
       LEFT JOIN ai_api_keys bk ON r.backup_key_id = bk.id
       WHERE r.firm_id IS NULL OR r.firm_id = ?
       ORDER BY r.firm_id DESC, r.id ASC`,
      [req.tenantId || 0]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

router.put(
  '/routes/:taskType',
  authorize('super_app_admin', 'firm_admin'),
  [
    param('taskType').trim().notEmpty(),
    body('primary_provider').trim().notEmpty(),
    body('primary_model').trim().notEmpty(),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const taskType = req.params.taskType;
      const {
        primary_provider,
        primary_model,
        primary_key_id = null,
        fallback_provider = null,
        fallback_model = null,
        backup_key_id = null,
      } = req.body;

      const validPrimary = await validateModelForTask(primary_provider, primary_model, taskType);
      if (!validPrimary) {
        return res.status(400).json({ success: false, message: `Model "${primary_model}" does not support task "${taskType}"` });
      }
      if (fallback_provider && fallback_model) {
        const validFallback = await validateModelForTask(fallback_provider, fallback_model, taskType);
        if (!validFallback) {
          return res.status(400).json({ success: false, message: `Fallback model "${fallback_model}" does not support task "${taskType}"` });
        }
      }

      const targetFirmId = req.user.role === 'super_app_admin' && req.tenantId === null ? null : req.tenantId;
      const existing = await query(
        `SELECT id FROM ai_model_routes WHERE ((firm_id IS NULL AND ? IS NULL) OR firm_id = ?) AND task_type = ? LIMIT 1`,
        [targetFirmId, targetFirmId, taskType]
      );

      if (existing.length) {
        await query(
          `UPDATE ai_model_routes
           SET primary_provider = ?, primary_model = ?, primary_key_id = ?, fallback_provider = ?, fallback_model = ?, backup_key_id = ?, is_enabled = 1
           WHERE id = ?`,
          [primary_provider, primary_model, primary_key_id || null, fallback_provider, fallback_model, backup_key_id || null, existing[0].id]
        );
      } else {
        await query(
          `INSERT INTO ai_model_routes (firm_id, task_type, task_label, target_role, primary_provider, primary_model, primary_key_id, fallback_provider, fallback_model, backup_key_id, is_enabled)
           VALUES (?, ?, ?, 'all', ?, ?, ?, ?, ?, ?, 1)`,
          [targetFirmId, taskType, taskType, primary_provider, primary_model, primary_key_id || null, fallback_provider, fallback_model, backup_key_id || null]
        );
      }
      return res.json({ success: true, message: `Model routing updated for ${taskType}` });
    } catch (err) {
      return next(err);
    }
  }
);

// 4. Failover Events Log
router.get('/failover-events', async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT fe.*, u.full_name AS actor_name
       FROM ai_failover_events fe
       LEFT JOIN users u ON fe.user_id = u.id
       WHERE fe.firm_id IS NULL OR fe.firm_id = ?
       ORDER BY fe.created_at DESC, fe.id DESC
       LIMIT 30`,
      [req.tenantId || 0]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// 5. Role-Specific AI Agents & Execution History (Prompt 8)
router.get('/agents', async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT * FROM ai_agents WHERE is_active = 1 AND (firm_id IS NULL OR firm_id = ?) ORDER BY id ASC`,
      [req.tenantId || 0]
    );
    const filtered = rows.filter((a) => {
      const roles = Array.isArray(a.supported_roles_json)
        ? a.supported_roles_json
        : JSON.parse(a.supported_roles_json || `["${a.target_role}"]`);
      return roles.includes(req.user.role) || req.user.role === 'super_app_admin';
    });
    res.json({ success: true, data: filtered });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/agents/:agentKey/run',
  [param('agentKey').trim().notEmpty()],
  validateRequest,
  async (req, res, next) => {
    try {
      const result = await runAgent({
        agentKey: req.params.agentKey,
        firmId: req.tenantId,
        user: req.user,
        params: req.body.params || {},
        simulatePrimaryFailure: Boolean(req.body.simulatePrimaryFailure),
        ipAddress: req.ip,
      });
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/agents/executions', async (req, res, next) => {
  try {
    const where = ['1=1'];
    const params = [];
    if (req.user.role === 'super_app_admin') {
      if (req.tenantId !== null) {
        where.push('el.firm_id = ?');
        params.push(req.tenantId);
      }
    } else {
      where.push('el.firm_id = ?');
      params.push(req.tenantId);
      if (req.user.role === 'team_user') {
        where.push('el.user_id = ?');
        params.push(req.user.id);
      }
    }

    const rows = await query(
      `SELECT el.*, ag.name AS agent_name, ag.agent_key, u.full_name AS actor_name
       FROM ai_execution_logs el
       LEFT JOIN ai_agents ag ON el.agent_id = ag.id
       LEFT JOIN users u ON el.user_id = u.id
       WHERE ${where.join(' AND ')}
       ORDER BY el.created_at DESC, el.id DESC
       LIMIT 30`,
      params
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/agents/executions/:logId/approve-tasks',
  authorize('super_app_admin', 'firm_admin', 'manager'),
  [param('logId').isInt({ min: 1 })],
  validateRequest,
  async (req, res, next) => {
    try {
      if (!req.tenantId) {
        return res.status(400).json({ success: false, message: 'Select a target firm first' });
      }
      const data = await approveSuggestedTasks({
        logId: Number(req.params.logId),
        firmId: req.tenantId,
        user: req.user,
        ipAddress: req.ip,
      });
      return res.json({ success: true, message: 'Approved tasks created in MySQL', data });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/agents/executions/:logId/reject-tasks',
  authorize('super_app_admin', 'firm_admin', 'manager'),
  [param('logId').isInt({ min: 1 })],
  validateRequest,
  async (req, res, next) => {
    try {
      await query(
        `UPDATE ai_execution_logs SET approval_status = 'rejected' WHERE id = ? AND firm_id = ? AND approval_status = 'pending_approval'`,
        [Number(req.params.logId), req.tenantId]
      );
      res.json({ success: true, message: 'Task proposal rejected' });
    } catch (err) {
      next(err);
    }
  }
);

// 6. Saved AI Email Drafts (Prompt 8 - Email Drafting Agent)
router.get('/drafts', async (req, res, next) => {
  try {
    if (!req.tenantId) return res.json({ success: true, data: [] });
    const rows = await query(
      `SELECT d.*, u.full_name AS author_name
       FROM ai_saved_drafts d
       LEFT JOIN users u ON d.user_id = u.id
       WHERE d.firm_id = ?
       ORDER BY d.created_at DESC LIMIT 20`,
      [req.tenantId]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/drafts',
  [body('subject').trim().isLength({ min: 2, max: 255 }), body('body').trim().isLength({ min: 5 })],
  validateRequest,
  async (req, res, next) => {
    try {
      if (!req.tenantId) {
        return res.status(400).json({ success: false, message: 'Select a target firm to save drafts' });
      }
      const { subject, body: draftBody, agent_id = null, is_sandbox = false } = req.body;
      const ins = await query(
        `INSERT INTO ai_saved_drafts (firm_id, user_id, agent_id, subject, body, is_sandbox) VALUES (?, ?, ?, ?, ?, ?)`,
        [req.tenantId, req.user.id, agent_id, subject, draftBody, is_sandbox ? 1 : 0]
      );
      const [created] = await query('SELECT * FROM ai_saved_drafts WHERE id = ?', [ins.insertId]);
      return res.status(201).json({ success: true, data: created });
    } catch (err) {
      return next(err);
    }
  }
);

router.delete('/drafts/:id', [param('id').isInt({ min: 1 })], validateRequest, async (req, res, next) => {
  try {
    await query('DELETE FROM ai_saved_drafts WHERE id = ? AND firm_id = ?', [Number(req.params.id), req.tenantId]);
    res.json({ success: true, message: 'Draft deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
