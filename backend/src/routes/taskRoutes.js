const express = require('express');
const { body, param } = require('express-validator');
const { query } = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { resolveTenant } = require('../middleware/tenant');
const { validateRequest } = require('../middleware/validate');
const { parsePagination } = require('../utils/pagination');
const { logActivity } = require('../services/activityLogger');

const router = express.Router();

router.use(authenticate, resolveTenant({ requireTenant: true }));

router.get('/', async (req, res, next) => {
  try {
    const search = (req.query.search || '').trim();
    const statusId = req.query.status_option_id || '';
    const priorityId = req.query.priority_option_id || '';
    const assignedTo = req.query.assigned_to || '';
    const { page, limit, offset, sortBy, sortDir } = parsePagination(
      req.query,
      ['id', 'title', 'due_date', 'created_at'],
      'due_date'
    );

    const where = ['t.firm_id = ?'];
    const params = [req.tenantId];

    if (req.user.role === 'team_user') {
      where.push('(t.assigned_to = ? OR t.created_by = ?)');
      params.push(req.user.id, req.user.id);
    } else if (assignedTo) {
      where.push('t.assigned_to = ?');
      params.push(Number(assignedTo));
    }

    if (search) {
      where.push('(t.title LIKE ? OR t.description LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like);
    }
    if (statusId) {
      where.push('t.status_option_id = ?');
      params.push(Number(statusId));
    }
    if (priorityId) {
      where.push('t.priority_option_id = ?');
      params.push(Number(priorityId));
    }

    const whereSql = where.join(' AND ');
    const countRows = await query(`SELECT COUNT(*) AS total FROM tasks t WHERE ${whereSql}`, params);
    const total = countRows[0].total;

    const rows = await query(
      `SELECT t.*,
              pr.option_label AS priority_label, pr.color_hex AS priority_color,
              st.option_label AS status_label, st.color_hex AS status_color, st.option_value AS status_value,
              tp.option_label AS type_label, tp.color_hex AS type_color,
              u.full_name AS assignee_name
       FROM tasks t
       LEFT JOIN dropdown_options pr ON t.priority_option_id = pr.id
       LEFT JOIN dropdown_options st ON t.status_option_id = st.id
       LEFT JOIN dropdown_options tp ON t.type_option_id = tp.id
       LEFT JOIN users u ON t.assigned_to = u.id
       WHERE ${whereSql}
       ORDER BY t.${sortBy} ${sortDir}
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
    body('entity_type').optional().isIn(['general', 'customer', 'contact', 'lead', 'deal']),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const {
        title,
        description = null,
        entity_type = 'general',
        entity_id = null,
        priority_option_id = null,
        status_option_id = null,
        type_option_id = null,
        due_date = null,
        assigned_to = req.user.id,
      } = req.body;

      const ins = await query(
        `INSERT INTO tasks (firm_id, title, description, entity_type, entity_id, priority_option_id, status_option_id, type_option_id, due_date, assigned_to, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.tenantId,
          title,
          description,
          entity_type,
          entity_id || null,
          priority_option_id || null,
          status_option_id || null,
          type_option_id || null,
          due_date ? new Date(due_date) : null,
          assigned_to || req.user.id,
          req.user.id,
        ]
      );

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CREATE_TASK',
        entityType: 'task',
        entityId: ins.insertId,
        description: `Created task "${title}"`,
        ipAddress: req.ip,
      });

      const created = await query('SELECT * FROM tasks WHERE id = ? AND firm_id = ?', [ins.insertId, req.tenantId]);
      res.status(201).json({ success: true, data: created[0] });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/:id',
  [param('id').isInt({ min: 1 }), body('title').trim().isLength({ min: 2, max: 180 })],
  validateRequest,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const existing = await query('SELECT * FROM tasks WHERE id = ? AND firm_id = ? LIMIT 1', [id, req.tenantId]);
      if (!existing.length) {
        return res.status(404).json({ success: false, message: 'Task not found' });
      }
      const cur = existing[0];
      if (req.user.role === 'team_user' && cur.assigned_to !== req.user.id && cur.created_by !== req.user.id) {
        return res.status(403).json({ success: false, message: 'You can only update your own or assigned tasks' });
      }

      const {
        title,
        description = cur.description,
        entity_type = cur.entity_type,
        entity_id = cur.entity_id,
        priority_option_id = cur.priority_option_id,
        status_option_id = cur.status_option_id,
        type_option_id = cur.type_option_id,
        due_date = cur.due_date,
        assigned_to = cur.assigned_to,
      } = req.body;

      let completedAt = cur.completed_at;
      if (status_option_id) {
        const stRow = await query('SELECT option_value FROM dropdown_options WHERE id = ? LIMIT 1', [status_option_id]);
        if (stRow.length && stRow[0].option_value === 'completed') {
          completedAt = cur.completed_at || new Date();
        } else {
          completedAt = null;
        }
      }

      await query(
        `UPDATE tasks
         SET title = ?, description = ?, entity_type = ?, entity_id = ?, priority_option_id = ?, status_option_id = ?, type_option_id = ?, due_date = ?, completed_at = ?, assigned_to = ?
         WHERE id = ? AND firm_id = ?`,
        [
          title,
          description,
          entity_type,
          entity_id || null,
          priority_option_id || null,
          status_option_id || null,
          type_option_id || null,
          due_date ? new Date(due_date) : null,
          completedAt,
          assigned_to || null,
          id,
          req.tenantId,
        ]
      );

      await logActivity({
        firmId: req.tenantId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'UPDATE_TASK',
        entityType: 'task',
        entityId: id,
        description: `Updated task "${title}"`,
        ipAddress: req.ip,
      });

      const updated = await query('SELECT * FROM tasks WHERE id = ? AND firm_id = ?', [id, req.tenantId]);
      return res.json({ success: true, data: updated[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.delete('/:id', [param('id').isInt({ min: 1 })], validateRequest, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await query('SELECT * FROM tasks WHERE id = ? AND firm_id = ? LIMIT 1', [id, req.tenantId]);
    if (!existing.length) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }
    if (req.user.role === 'team_user' && existing[0].created_by !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Team Users can only delete tasks they created' });
    }

    await query('DELETE FROM tasks WHERE id = ? AND firm_id = ?', [id, req.tenantId]);

    await logActivity({
      firmId: req.tenantId,
      userId: req.user.id,
      userRole: req.user.role,
      action: 'DELETE_TASK',
      entityType: 'task',
      entityId: id,
      description: `Deleted task "${existing[0].title}"`,
      ipAddress: req.ip,
    });

    return res.json({ success: true, message: 'Task deleted successfully' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
