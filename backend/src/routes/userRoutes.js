const express = require('express');
const bcrypt = require('bcryptjs');
const { body, param } = require('express-validator');
const { query } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { resolveTenant } = require('../middleware/tenant');
const { validateRequest } = require('../middleware/validate');
const { parsePagination } = require('../utils/pagination');
const { logActivity } = require('../services/activityLogger');

const router = express.Router();

router.use(authenticate, resolveTenant({ requireTenant: false }));

// Accessible by super_app_admin, firm_admin, and manager (for assigning CRM records)
router.get('/', authorize('super_app_admin', 'firm_admin', 'manager', 'team_user'), async (req, res, next) => {
  try {
    // team_user and manager get lightweight assignable directory if ?compact=true or regular read-only list for their firm
    const search = (req.query.search || '').trim();
    const roleFilter = req.query.role || '';
    const { page, limit, offset, sortBy, sortDir } = parsePagination(
      req.query,
      ['id', 'full_name', 'email', 'role', 'is_active', 'created_at'],
      'created_at'
    );

    const where = ['1=1'];
    const params = [];

    if (req.user.role === 'super_app_admin') {
      if (req.tenantId !== null) {
        where.push('u.firm_id = ?');
        params.push(req.tenantId);
      }
    } else {
      where.push('u.firm_id = ?');
      params.push(req.tenantId);
    }

    if (search) {
      where.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.job_title LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    if (roleFilter) {
      where.push('u.role = ?');
      params.push(roleFilter);
    }

    const whereSql = where.join(' AND ');
    const countRows = await query(`SELECT COUNT(*) AS total FROM users u WHERE ${whereSql}`, params);
    const total = countRows[0].total;

    const rows = await query(
      `SELECT u.id, u.firm_id, u.full_name, u.email, u.role, u.job_title, u.phone, u.timezone, u.is_active, u.last_login_at, u.created_at,
              f.name AS firm_name
       FROM users u
       LEFT JOIN firms f ON u.firm_id = f.id
       WHERE ${whereSql}
       ORDER BY u.${sortBy} ${sortDir}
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
  authorize('super_app_admin', 'firm_admin'),
  [
    body('full_name').trim().isLength({ min: 2, max: 120 }),
    body('email').isEmail().normalizeEmail(),
    body('password').isString().isLength({ min: 8 }),
    body('role').isIn(['super_app_admin', 'firm_admin', 'manager', 'team_user']),
    body('firm_id').optional({ nullable: true }).isInt({ min: 1 }),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { full_name, email, password, role, job_title = null, phone = null, timezone = 'UTC' } = req.body;

      // Prevent privilege escalation
      if (req.user.role === 'firm_admin' && role === 'super_app_admin') {
        return res.status(403).json({ success: false, message: 'Firm Admin cannot create Super App Admin accounts' });
      }

      const targetFirmId =
        role === 'super_app_admin'
          ? null
          : req.user.role === 'super_app_admin'
            ? (req.body.firm_id || req.tenantId)
            : req.tenantId;

      if (role !== 'super_app_admin' && !targetFirmId) {
        return res.status(400).json({ success: false, message: 'firm_id is required for firm-level roles' });
      }

      const existing = await query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
      if (existing.length) {
        return res.status(409).json({ success: false, message: 'Email is already registered' });
      }

      if (targetFirmId) {
        const [firm] = await query('SELECT id, max_users FROM firms WHERE id = ? LIMIT 1', [targetFirmId]);
        if (!firm) {
          return res.status(404).json({ success: false, message: 'Target firm not found' });
        }
        const [cnt] = await query('SELECT COUNT(*) AS c FROM users WHERE firm_id = ?', [targetFirmId]);
        if (cnt.c >= firm.max_users) {
          return res.status(400).json({ success: false, message: `Firm user limit (${firm.max_users}) reached` });
        }
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const ins = await query(
        `INSERT INTO users (firm_id, full_name, email, password_hash, role, job_title, phone, timezone, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [targetFirmId, full_name, email, passwordHash, role, job_title, phone, timezone]
      );

      await logActivity({
        firmId: targetFirmId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CREATE_USER',
        entityType: 'user',
        entityId: ins.insertId,
        description: `Created user ${full_name} (${role})`,
        ipAddress: req.ip,
      });

      const created = await query(
        `SELECT id, firm_id, full_name, email, role, job_title, phone, timezone, is_active, created_at
         FROM users WHERE id = ?`,
        [ins.insertId]
      );
      return res.status(201).json({ success: true, data: created[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.put(
  '/:id',
  authorize('super_app_admin', 'firm_admin'),
  [
    param('id').isInt({ min: 1 }),
    body('full_name').trim().isLength({ min: 2, max: 120 }),
    body('role').isIn(['super_app_admin', 'firm_admin', 'manager', 'team_user']),
    body('is_active').optional().isBoolean(),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const targetId = Number(req.params.id);
      const rows = await query('SELECT * FROM users WHERE id = ? LIMIT 1', [targetId]);
      if (!rows.length) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }
      const target = rows[0];

      if (req.user.role !== 'super_app_admin' && target.firm_id !== req.tenantId) {
        return res.status(403).json({ success: false, message: 'Cross-tenant user modification denied' });
      }

      if (req.user.role === 'firm_admin' && (target.role === 'super_app_admin' || req.body.role === 'super_app_admin')) {
        return res.status(403).json({ success: false, message: 'Cannot modify or escalate to Super App Admin' });
      }

      const {
        full_name,
        role,
        job_title = target.job_title,
        phone = target.phone,
        timezone = target.timezone,
        is_active = target.is_active,
        password,
      } = req.body;

      if (password && String(password).length >= 8) {
        const hash = await bcrypt.hash(password, 10);
        await query(
          `UPDATE users SET full_name = ?, role = ?, job_title = ?, phone = ?, timezone = ?, is_active = ?, password_hash = ?
           WHERE id = ?`,
          [full_name, role, job_title, phone, timezone, is_active ? 1 : 0, hash, targetId]
        );
      } else {
        await query(
          `UPDATE users SET full_name = ?, role = ?, job_title = ?, phone = ?, timezone = ?, is_active = ?
           WHERE id = ?`,
          [full_name, role, job_title, phone, timezone, is_active ? 1 : 0, targetId]
        );
      }

      await logActivity({
        firmId: target.firm_id,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'UPDATE_USER',
        entityType: 'user',
        entityId: targetId,
        description: `Updated user ${full_name} (${role})`,
        ipAddress: req.ip,
      });

      const updated = await query(
        `SELECT id, firm_id, full_name, email, role, job_title, phone, timezone, is_active, created_at
         FROM users WHERE id = ?`,
        [targetId]
      );
      return res.json({ success: true, data: updated[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.delete('/:id', authorize('super_app_admin', 'firm_admin'), [param('id').isInt({ min: 1 })], validateRequest, async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    if (targetId === req.user.id) {
      return res.status(400).json({ success: false, message: 'Cannot delete your own active account' });
    }

    const rows = await query('SELECT * FROM users WHERE id = ? LIMIT 1', [targetId]);
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    const target = rows[0];

    if (req.user.role !== 'super_app_admin' && target.firm_id !== req.tenantId) {
      return res.status(403).json({ success: false, message: 'Cross-tenant user deletion denied' });
    }
    if (req.user.role === 'firm_admin' && target.role === 'super_app_admin') {
      return res.status(403).json({ success: false, message: 'Cannot delete Super App Admin' });
    }

    await query('DELETE FROM users WHERE id = ?', [targetId]);

    await logActivity({
      firmId: target.firm_id,
      userId: req.user.id,
      userRole: req.user.role,
      action: 'DELETE_USER',
      entityType: 'user',
      entityId: targetId,
      description: `Deleted user ${target.full_name} (${target.email})`,
      ipAddress: req.ip,
    });

    return res.json({ success: true, message: 'User deleted successfully' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
