const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const pool = require('../../config/db');

const AVATAR_DIR = path.join(__dirname, '../../../uploads/avatars');
fs.mkdirSync(AVATAR_DIR, { recursive: true });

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
    `SELECT u.id, u.employee_id, u.name, u.email, u.profile_picture, u.role_id, u.is_active,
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
    profile_picture: user.profile_picture || null,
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

async function findUserWithPassword(userId) {
  const [[row]] = await pool.query(
    `SELECT u.id, u.name, u.email, u.password_hash, u.profile_picture, u.linked_employee_id,
            r.is_system AS role_is_system, r.name AS role_name
       FROM users u
       LEFT JOIN roles r ON r.id = u.role_id
      WHERE u.id = ?
      LIMIT 1`,
    [userId]
  );
  return row || null;
}

function isAdminUser(user) {
  return user?.role_is_system === 1 || user?.role_name === 'Admin';
}

function isCarerUser(user) {
  return Boolean(user?.linked_employee_id);
}

function deleteAvatarFile(relativePath) {
  if (!relativePath) return;
  const filename = path.basename(relativePath);
  const fullPath = path.join(AVATAR_DIR, filename);
  try {
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  } catch {
    /* ignore */
  }
}

async function updateProfile(userId, { name, email, current_password, new_password }) {
  const user = await findUserWithPassword(userId);
  if (!user) {
    const err = new Error('User not found');
    err.statusCode = 404;
    throw err;
  }

  const admin = isAdminUser(user);
  const carer = isCarerUser(user);

  if (carer) {
    if (name !== undefined && String(name).trim() !== user.name) {
      const err = new Error('Carers cannot change their display name');
      err.statusCode = 403;
      throw err;
    }
    if (email !== undefined && String(email).trim() !== user.email) {
      const err = new Error('Carers cannot change their login username');
      err.statusCode = 403;
      throw err;
    }
    if (new_password) {
      const err = new Error('Carers cannot change their password here');
      err.statusCode = 403;
      throw err;
    }
  }

  if (!admin && new_password) {
    const err = new Error('Only administrators can change passwords here');
    err.statusCode = 403;
    throw err;
  }

  const fields = [];
  const params = [];
  const changingSensitive = Boolean(new_password) || (email && email !== user.email);

  if (changingSensitive) {
    if (!current_password) {
      const err = new Error('Current password is required to change email or password');
      err.statusCode = 400;
      throw err;
    }
    const match = await bcrypt.compare(current_password, user.password_hash);
    if (!match) {
      const err = new Error('Current password is incorrect');
      err.statusCode = 400;
      throw err;
    }
  }

  if (name !== undefined) {
    const trimmed = String(name).trim();
    if (!trimmed) {
      const err = new Error('Name is required');
      err.statusCode = 400;
      throw err;
    }
    fields.push('name = ?');
    params.push(trimmed);
  }

  if (email !== undefined) {
    const trimmed = String(email).trim();
    if (!trimmed) {
      const err = new Error('Email / username is required');
      err.statusCode = 400;
      throw err;
    }
    const [dupe] = await pool.query(
      `SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1`,
      [trimmed, userId]
    );
    if (dupe.length) {
      const err = new Error('This email / username is already in use');
      err.statusCode = 409;
      throw err;
    }
    fields.push('email = ?');
    params.push(trimmed);
  }

  if (new_password) {
    if (String(new_password).length < 6) {
      const err = new Error('New password must be at least 6 characters');
      err.statusCode = 400;
      throw err;
    }
    fields.push('password_hash = ?');
    params.push(await hashPassword(new_password));
    fields.push('login_password = ?');
    params.push(String(new_password));
  }

  if (fields.length > 0) {
    params.push(userId);
    await pool.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, params);
  }

  return me(userId);
}

async function updateAvatar(userId, file) {
  if (!file) {
    const err = new Error('No image uploaded');
    err.statusCode = 400;
    throw err;
  }

  const user = await findUserWithPassword(userId);
  if (!user) {
    const err = new Error('User not found');
    err.statusCode = 404;
    throw err;
  }

  const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
  const filename = `user-${userId}-${Date.now()}${ext}`;
  const dest = path.join(AVATAR_DIR, filename);
  fs.renameSync(file.path, dest);

  const relativePath = `/uploads/avatars/${filename}`;
  if (user.profile_picture) deleteAvatarFile(user.profile_picture);

  await pool.query(`UPDATE users SET profile_picture = ? WHERE id = ?`, [
    relativePath,
    userId,
  ]);

  return me(userId);
}

async function removeAvatar(userId) {
  const user = await findUserWithPassword(userId);
  if (!user) {
    const err = new Error('User not found');
    err.statusCode = 404;
    throw err;
  }

  if (user.profile_picture) {
    deleteAvatarFile(user.profile_picture);
    await pool.query(`UPDATE users SET profile_picture = NULL WHERE id = ?`, [userId]);
  }

  return me(userId);
}

module.exports = {
  login,
  refresh,
  logout,
  me,
  updateProfile,
  updateAvatar,
  removeAvatar,
  hashPassword,
  signAccessToken,
};
