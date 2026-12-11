const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { query } = require('../config/db');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ success: false, message: 'Invalid authentication token' });
    }

    const decoded = jwt.verify(token, config.jwt.secret);
    const rows = await query(
      `SELECT u.id, u.firm_id, u.full_name, u.email, u.role, u.job_title, u.phone, u.timezone, u.is_active,
              f.name AS firm_name, f.slug AS firm_slug, f.base_currency_code, f.country_code, f.is_active AS firm_active
       FROM users u
       LEFT JOIN firms f ON u.firm_id = f.id
       WHERE u.id = ?
       LIMIT 1`,
      [decoded.userId]
    );

    if (!rows.length) {
      return res.status(401).json({ success: false, message: 'User account not found' });
    }

    const user = rows[0];
    if (!user.is_active) {
      return res.status(403).json({ success: false, message: 'User account is inactive' });
    }

    if (user.firm_id !== null && !user.firm_active) {
      return res.status(403).json({ success: false, message: 'Assigned firm is inactive' });
    }

    req.user = {
      id: user.id,
      firmId: user.firm_id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
      jobTitle: user.job_title,
      phone: user.phone,
      timezone: user.timezone,
      firmName: user.firm_name,
      firmSlug: user.firm_slug,
      baseCurrencyCode: user.base_currency_code || 'USD',
      countryCode: user.country_code || 'US',
    };

    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError' || err.name === 'JsonWebTokenError') {
      return res.status(401).json({ success: false, message: 'Session expired or invalid token' });
    }
    return next(err);
  }
}

function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Insufficient permissions for this action',
      });
    }
    return next();
  };
}

module.exports = {
  authenticate,
  authorize,
};
