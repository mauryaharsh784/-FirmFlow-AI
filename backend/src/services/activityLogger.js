const { query } = require('../config/db');

async function logActivity({
  firmId = null,
  userId = null,
  userRole = null,
  action,
  entityType,
  entityId = null,
  description,
  metadata = null,
  ipAddress = null,
}, conn = null) {
  try {
    const sql = `
      INSERT INTO activity_logs (firm_id, user_id, user_role, action, entity_type, entity_id, description, metadata_json, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const params = [
      firmId,
      userId,
      userRole,
      action,
      entityType,
      entityId !== null && entityId !== undefined ? String(entityId) : null,
      description,
      metadata ? JSON.stringify(metadata) : null,
      ipAddress,
    ];
    if (conn) {
      await conn.execute(sql, params);
    } else {
      await query(sql, params);
    }
  } catch (err) {
    console.error('[ActivityLogger Warning]:', err.message);
  }
}

module.exports = {
  logActivity,
};
