const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const { query } = require('../config/db');
const config = require('../config/env');
const { authenticate } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const { logActivity } = require('../services/activityLogger');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Please try again later.' },
});

router.post(
  '/login',
  loginLimiter,
  [
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('password').isString().notEmpty().withMessage('Password is required'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { email, password } = req.body;
      const rows = await query(
        `SELECT u.id, u.firm_id, u.full_name, u.email, u.password_hash, u.role, u.job_title, u.phone, u.timezone, u.is_active,
                f.name AS firm_name, f.slug AS firm_slug, f.base_currency_code, f.country_code, f.is_active AS firm_active
         FROM users u
         LEFT JOIN firms f ON u.firm_id = f.id
         WHERE u.email = ?
         LIMIT 1`,
        [email]
      );

      if (!rows.length) {
        return res.status(401).json({ success: false, message: 'Invalid email or password' });
      }

      const user = rows[0];
      const validPassword = await bcrypt.compare(password, user.password_hash);
      if (!validPassword) {
        return res.status(401).json({ success: false, message: 'Invalid email or password' });
      }

      if (!user.is_active) {
        return res.status(403).json({ success: false, message: 'Account is deactivated. Contact your administrator.' });
      }

      if (user.firm_id !== null && !user.firm_active) {
        return res.status(403).json({ success: false, message: 'Your firm workspace is currently inactive.' });
      }

      await query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);

      const token = jwt.sign(
        { userId: user.id, role: user.role, firmId: user.firm_id },
        config.jwt.secret,
        { expiresIn: config.jwt.expiresIn }
      );

      await logActivity({
        firmId: user.firm_id,
        userId: user.id,
        userRole: user.role,
        action: 'LOGIN',
        entityType: 'user',
        entityId: user.id,
        description: `${user.full_name} signed in`,
        ipAddress: req.ip,
      });

      return res.json({
        success: true,
        data: {
          token,
          user: {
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
          },
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/me', authenticate, async (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});

router.put(
  '/profile',
  authenticate,
  [
    body('fullName').trim().isLength({ min: 2, max: 120 }).withMessage('Full name must be 2-120 characters'),
    body('jobTitle').optional({ nullable: true }).trim().isLength({ max: 100 }),
    body('phone').optional({ nullable: true }).trim().isLength({ max: 40 }),
    body('timezone').optional().trim().isLength({ min: 2, max: 64 }),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { fullName, jobTitle = null, phone = null, timezone = 'UTC' } = req.body;
      await query(
        'UPDATE users SET full_name = ?, job_title = ?, phone = ?, timezone = ? WHERE id = ?',
        [fullName, jobTitle, phone, timezone, req.user.id]
      );

      await logActivity({
        firmId: req.user.firmId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'UPDATE_PROFILE',
        entityType: 'user',
        entityId: req.user.id,
        description: `${fullName} updated personal profile`,
        ipAddress: req.ip,
      });

      res.json({
        success: true,
        data: {
          user: {
            ...req.user,
            fullName,
            jobTitle,
            phone,
            timezone,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/password',
  authenticate,
  [
    body('currentPassword').isString().notEmpty().withMessage('Current password is required'),
    body('newPassword').isString().isLength({ min: 8 }).withMessage('New password must be at least 8 characters'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { currentPassword, newPassword } = req.body;
      const rows = await query('SELECT password_hash FROM users WHERE id = ? LIMIT 1', [req.user.id]);
      if (!rows.length) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      const matches = await bcrypt.compare(currentPassword, rows[0].password_hash);
      if (!matches) {
        return res.status(400).json({ success: false, message: 'Current password is incorrect' });
      }

      const newHash = await bcrypt.hash(newPassword, 10);
      await query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, req.user.id]);

      await logActivity({
        firmId: req.user.firmId,
        userId: req.user.id,
        userRole: req.user.role,
        action: 'CHANGE_PASSWORD',
        entityType: 'user',
        entityId: req.user.id,
        description: `${req.user.fullName} changed account password`,
        ipAddress: req.ip,
      });

      return res.json({ success: true, message: 'Password updated successfully' });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
