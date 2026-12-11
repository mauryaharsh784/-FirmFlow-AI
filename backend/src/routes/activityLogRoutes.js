const express = require('express');
const { query } = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { resolveTenant } = require('../middleware/tenant');
const { parsePagination } = require('../utils/pagination');

const router = express.Router();

router.use(authenticate, resolveTenant({ requireTenant: false }));

router.get('/', async (req, res, next) => {
  try {
    const search = (req.query.search || '').trim();
    const entityType = req.query.entity_type || '';
    const { page, limit, offset } = parsePagination(req.query, ['created_at'], 'created_at');

    const where = ['1=1'];
    const params = [];

    if (req.user.role === 'super_app_admin') {
      if (req.tenantId !== null) {
        where.push('a.firm_id = ?');
        params.push(req.tenantId);
      }
    } else {
      where.push('a.firm_id = ?');
      params.push(req.tenantId);
      if (req.user.role === 'team_user') {
        where.push('a.user_id = ?');
        params.push(req.user.id);
      }
    }

    if (search) {
      where.push('(a.description LIKE ? OR a.action LIKE ? OR u.full_name LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (entityType) {
      where.push('a.entity_type = ?');
      params.push(entityType);
    }

    const whereSql = where.join(' AND ');
    const countRows = await query(
      `SELECT COUNT(*) AS total FROM activity_logs a LEFT JOIN users u ON a.user_id = u.id WHERE ${whereSql}`,
      params
    );
    const total = countRows[0].total;

    const rows = await query(
      `SELECT a.*, u.full_name AS actor_name, u.email AS actor_email, f.name AS firm_name
       FROM activity_logs a
       LEFT JOIN users u ON a.user_id = u.id
       LEFT JOIN firms f ON a.firm_id = f.id
       WHERE ${whereSql}
       ORDER BY a.created_at DESC, a.id DESC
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

module.exports = router;
