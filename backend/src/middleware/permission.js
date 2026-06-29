const pool = require('../config/db');
const { error } = require('../utils/response');
const logger = require('../utils/logger');

// Whitelist actions -> permission columns (prevents SQL column injection).
const ACTION_COLUMN = {
  read: 'can_read',
  create: 'can_create',
  update: 'can_update',
  delete: 'can_delete',
};

/**
 * Route guard checking the authenticated user's role permissions.
 *
 *   permission('employees', 'read')
 *
 * Looks up SELECT can_{action} FROM permissions WHERE role_id = ? AND module = ?
 * and denies (403) when the column is false or no row exists.
 *
 * Expects req.user.role_id (set by the authenticate middleware from the JWT).
 */
function permission(module, action) {
  const column = ACTION_COLUMN[action];

  return async function permissionGuard(req, res, next) {
    try {
      if (!column) {
        logger.error(`Invalid permission action: ${action}`);
        return error(res, 'Access denied', 403);
      }

      const roleId = req.user?.role_id;
      if (!roleId) {
        return error(res, 'Access denied', 403);
      }

      // System roles (is_system = true, e.g. Admin) have full access.
      const [roleRows] = await pool.query(
        `SELECT is_system FROM roles WHERE id = ? LIMIT 1`,
        [roleId]
      );
      if (roleRows[0]?.is_system) {
        return next();
      }

      const [rows] = await pool.query(
        `SELECT ${column} AS allowed
           FROM permissions
          WHERE role_id = ?
            AND module = ?
          LIMIT 1`,
        [roleId, module]
      );

      if (!rows.length || !rows[0].allowed) {
        return error(res, 'Access denied', 403);
      }

      return next();
    } catch (err) {
      logger.error('Permission check failed:', err.message);
      return error(res, 'Access denied', 403);
    }
  };
}

module.exports = permission;
