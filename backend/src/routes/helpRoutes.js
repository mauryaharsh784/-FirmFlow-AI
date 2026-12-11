const express = require('express');
const { body, param } = require('express-validator');
const { query } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { resolveTenant } = require('../middleware/tenant');
const { validateRequest } = require('../middleware/validate');
const { logActivity } = require('../services/activityLogger');

const router = express.Router();

router.use(authenticate, resolveTenant({ requireTenant: false }));

// List all help topics (resolved for firm + global)
router.get('/', async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT h.*, u.full_name AS updated_by_name
       FROM help_topics h
       LEFT JOIN users u ON h.updated_by = u.id
       WHERE h.firm_id IS NULL OR h.firm_id = ?
       ORDER BY h.section_key ASC, h.firm_id DESC`,
      [req.tenantId || 0]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// Get contextual help for a specific sectionKey (firm override takes priority over global default)
router.get('/:sectionKey', [param('sectionKey').trim().notEmpty()], validateRequest, async (req, res, next) => {
  try {
    const sectionKey = req.params.sectionKey;
    const rows = await query(
      `SELECT h.*, u.full_name AS updated_by_name
       FROM help_topics h
       LEFT JOIN users u ON h.updated_by = u.id
       WHERE h.section_key = ? AND h.is_active = 1
         AND (h.firm_id = ? OR h.firm_id IS NULL)
       ORDER BY CASE WHEN h.firm_id IS NOT NULL THEN 0 ELSE 1 END ASC
       LIMIT 1`,
      [sectionKey, req.tenantId || 0]
    );

    if (!rows.length) {
      return res.json({
        success: true,
        data: {
          section_key: sectionKey,
          title: 'Contextual Help',
          summary: 'Guidance for this section has not been configured yet.',
          content_markdown: 'Administrators can add contextual help for this section in Settings > Help Management.',
          tips_json: [],
        },
      });
    }

    return res.json({ success: true, data: rows[0] });
  } catch (err) {
    return next(err);
  }
});

// Upsert help topic (Super App Admin edits global or scoped firm; Firm Admin edits own firm override)
router.put(
  '/:sectionKey',
  authorize('super_app_admin', 'firm_admin'),
  [
    param('sectionKey').trim().isLength({ min: 2, max: 64 }),
    body('title').trim().isLength({ min: 2, max: 150 }),
    body('summary').trim().isLength({ min: 2, max: 300 }),
    body('content_markdown').trim().isLength({ min: 2 }),
    body('tips_json').optional().isArray(),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const sectionKey = req.params.sectionKey;
      const { title, summary, content_markdown, tips_json = [], scope = 'auto' } = req.body;

      const targetFirmId =
        req.user.role === 'super_app_admin' && (scope === 'global' || req.tenantId === null)
          ? null
          : req.tenantId;

      const existing = await query(
        `SELECT id FROM help_topics
         WHERE ((firm_id IS NULL AND ? IS NULL) OR firm_id = ?) AND section_key = ? LIMIT 1`,
        [targetFirmId, targetFirmId, sectionKey]
      );

      if (existing.length) {
        await query(
          `UPDATE help_topics
           SET title = ?, summary = ?, content_markdown = ?, tips_json = ?, updated_by = ?, is_active = 1
           WHERE id = ?`,
          [title, summary, content_markdown, JSON.stringify(tips_json), req.user.id, existing[0].id]
        );
      } else {
        await query(
          `INSERT INTO help_topics (firm_id, section_key, title, summary, content_markdown, tips_json, is_active, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
          [targetFirmId, sectionKey, title, summary, content_markdown, JSON.stringify(tips_json), req.user.id]
        );
      }

      await logActivity({
        firmId: targetFirmId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'UPSERT_HELP_TOPIC',
        entityType: 'help_topic',
        entityId: sectionKey,
        description: `Updated contextual help for "${sectionKey}"`,
        ipAddress: req.ip,
      });

      const updated = await query(
        `SELECT * FROM help_topics WHERE ((firm_id IS NULL AND ? IS NULL) OR firm_id = ?) AND section_key = ? LIMIT 1`,
        [targetFirmId, targetFirmId, sectionKey]
      );
      return res.json({ success: true, data: updated[0] });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
