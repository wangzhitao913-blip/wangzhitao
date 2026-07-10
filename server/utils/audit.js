const { pool } = require('../config/db');
const logger = require('../config/logger');

async function logAudit({ userId, username, action, resource, resourceId, detail, ip }) {
  try {
    await pool.query(
      `INSERT INTO audit_logs (user_id, username, action, resource, resource_id, detail, ip) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [userId || null, username || 'system', action, resource || null, resourceId || null, detail || null, ip || null]
    );
  } catch (err) {
    logger.error('审计日志写入失败', { message: err.message });
  }
}

module.exports = { logAudit };
