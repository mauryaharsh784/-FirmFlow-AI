const { query } = require('../config/db');

function resolveTenant(options = {}) {
  const { requireTenant = false } = options;

  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }

      const requestedFirmIdRaw =
        req.headers['x-firm-id'] ?? req.query.firmId ?? req.body?.firm_id ?? null;

      if (req.user.role === 'super_app_admin') {
        if (requestedFirmIdRaw !== null && requestedFirmIdRaw !== '' && requestedFirmIdRaw !== undefined) {
          const parsedFirmId = Number(requestedFirmIdRaw);
          if (!Number.isInteger(parsedFirmId) || parsedFirmId <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid firm identifier' });
          }

          const firms = await query(
            'SELECT id, name, base_currency_code, country_code, is_active FROM firms WHERE id = ? LIMIT 1',
            [parsedFirmId]
          );
          if (!firms.length) {
            return res.status(404).json({ success: false, message: 'Selected firm does not exist' });
          }
          req.tenantId = firms[0].id;
          req.tenantFirm = firms[0];
        } else {
          req.tenantId = null;
          req.tenantFirm = null;
        }

        if (requireTenant && req.tenantId === null) {
          return res.status(400).json({
            success: false,
            message: 'Please select a target firm context to perform this operation',
          });
        }
        return next();
      }

      // Firm-scoped roles: firm_admin, manager, team_user
      if (!req.user.firmId) {
        return res.status(403).json({ success: false, message: 'No firm assigned to user' });
      }

      if (requestedFirmIdRaw !== null && requestedFirmIdRaw !== '' && requestedFirmIdRaw !== undefined) {
        const parsedRequested = Number(requestedFirmIdRaw);
        if (parsedRequested !== req.user.firmId) {
          return res.status(403).json({
            success: false,
            message: 'Cross-tenant access denied',
          });
        }
      }

      req.tenantId = req.user.firmId;
      req.tenantFirm = {
        id: req.user.firmId,
        name: req.user.firmName,
        base_currency_code: req.user.baseCurrencyCode,
        country_code: req.user.countryCode,
      };
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = {
  resolveTenant,
};
