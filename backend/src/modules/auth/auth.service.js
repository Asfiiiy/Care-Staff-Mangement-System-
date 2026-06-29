const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../../config/db');

const ACCESS_SECRET = () =>
  process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;
const ACCESS_EXPIRES_IN = () => process.env.JWT_ACCESS_EXPIRES_IN || '15m';
const REFRESH_TTL_DAYS = 7;

function buildAccessPayload(user) {
  return {
    id: user.id,
    employee_id: user.employee_id,
    name: user.name,
    email: user.email,
    role_id: user.role_id,
  };
}

function signAccessToken(user) {
  return jwt.sign(buildAccessPayload(user), ACCESS_SECRET(), {
    expiresIn: ACCESS_EXPIRES_IN(),
  });
}

function generateRefreshToken() {
  return crypto.randomBytes(48).toString('hex');
}

async function storeRefreshToken(userId, token) {
  // expires_at = NOW() + 7 days (column is NOT NULL)
  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token, expires_at)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))`,
    [userId, token, REFRESH_TTL_DAYS]
  );
}

async function login(email, password) {
  const [rows] = await pool.query(
    `SELECT id, employee_id, name, email, password_hash, role_id, is_active
       FROM users
      WHERE email = ?
      LIMIT 1`,
    [email]
  );

  const user = rows[0];
  if (!user) {
    const err = new Error('Invalid credentials');
    err.statusCode = 401;
    throw err;
  }

  if (!user.is_active) {
    const err = new Error('Account is inactive');
    err.statusCode = 403;
    throw err;
  }

  const match = await bcrypt.compare(password, user.password_hash);
  if (!match) {
    const err = new Error('Invalid credentials');
    err.statusCode = 401;
    throw err;
  }

  const accessToken = signAccessToken(user);
  const refreshToken = generateRefreshToken();
  await storeRefreshToken(user.id, refreshToken);

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      employee_id: user.employee_id,
      name: user.name,
      email: user.email,
      role_id: user.role_id,
    },
  };
}

async function refresh(refreshToken) {
  if (!refreshToken) {
    const err = new Error('Refresh token is required');
    err.statusCode = 400;
    throw err;
  }

  // Valid only if it exists and has not expired.
  const [rows] = await pool.query(
    `SELECT u.id, u.employee_id, u.name, u.email, u.role_id, u.is_active
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id
      WHERE rt.token = ?
        AND rt.expires_at > NOW()
      LIMIT 1`,
    [refreshToken]
  );

  const user = rows[0];
  if (!user) {
    const err = new Error('Invalid or expired refresh token');
    err.statusCode = 401;
    throw err;
  }

  if (!user.is_active) {
    const err = new Error('Account is inactive');
    err.statusCode = 403;
    throw err;
  }

  return { accessToken: signAccessToken(user) };
}

async function logout(refreshToken) {
  if (!refreshToken) return;
  await pool.query(`DELETE FROM refresh_tokens WHERE token = ?`, [refreshToken]);
}

/**
 * Return the current user enriched with their role and module permissions.
 * Used by the frontend so the sidebar / permission gates work for every user
 * (not just admins), without needing read access to the roles module.
 */
async function me(userId) {
  const [rows] = await pool.query(
    `SELECT u.id, u.employee_id, u.name, u.email, u.role_id, u.is_active,
            u.linked_employee_id,
            r.name AS role_name, r.is_system AS role_is_system,
            CONCAT_WS(' ', e.first_name, e.last_name) AS carer_name
       FROM users u
       LEFT JOIN roles r ON r.id = u.role_id
       LEFT JOIN employees e ON e.employee_id = u.linked_employee_id
      WHERE u.id = ?
      LIMIT 1`,
    [userId]
  );
  const user = rows[0];
  if (!user) {
    const err = new Error('User not found');
    err.statusCode = 404;
    throw err;
  }

  let permissions = [];
  if (user.role_id) {
    const [perms] = await pool.query(
      `SELECT module, can_read, can_create, can_update, can_delete
         FROM permissions
        WHERE role_id = ?`,
      [user.role_id]
    );
    permissions = perms.map((p) => ({
      module: p.module,
      can_read: Boolean(p.can_read),
      can_create: Boolean(p.can_create),
      can_update: Boolean(p.can_update),
      can_delete: Boolean(p.can_delete),
    }));
  }

  return {
    id: user.id,
    employee_id: user.employee_id,
    name: user.name,
    email: user.email,
    role_id: user.role_id,
    linked_employee_id: user.linked_employee_id || null,
    carer_name: user.carer_name || null,
    is_active: Boolean(user.is_active),
    role: user.role_id
      ? {
          id: user.role_id,
          name: user.role_name,
          is_system: Boolean(user.role_is_system),
        }
      : null,
    permissions,
  };
}

async function hashPassword(plain) {
  const rounds = Number(process.env.BCRYPT_SALT_ROUNDS) || 10;
  return bcrypt.hash(plain, rounds);
}

module.exports = {
  login,
  refresh,
  logout,
  me,
  hashPassword,
  signAccessToken,
};
