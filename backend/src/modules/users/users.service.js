const bcrypt = require('bcryptjs');
const pool = require('../../config/db');

async function hashPassword(plain) {
  const rounds = Number(process.env.BCRYPT_SALT_ROUNDS) || 10;
  return bcrypt.hash(plain, rounds);
}

// Generate a unique login id: USR-YYYY-NNNN (users.employee_id is NOT NULL UNIQUE).
async function generateUserId(connection) {
  const year = new Date().getFullYear();
  const prefix = `USR-${year}-`;
  const [rows] = await connection.query(
    `SELECT employee_id FROM users
      WHERE employee_id LIKE ?
      ORDER BY employee_id DESC LIMIT 1 FOR UPDATE`,
    [`${prefix}%`]
  );
  let next = 1;
  if (rows.length) {
    const lastSeq = parseInt(rows[0].employee_id.slice(prefix.length), 10);
    if (!Number.isNaN(lastSeq)) next = lastSeq + 1;
  }
  return `${prefix}${String(next).padStart(4, '0')}`;
}

async function findAll({ search } = {}) {
  const where = [];
  const params = [];
  if (search) {
    where.push('(u.name LIKE ? OR u.email LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like);
  }
  const sql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [rows] = await pool.query(
    `SELECT u.id, u.employee_id, u.name, u.email, u.role_id, u.is_active, u.created_at,
            u.linked_employee_id, r.name AS role_name,
            CONCAT_WS(' ', e.first_name, e.last_name) AS carer_name
       FROM users u
       LEFT JOIN roles r ON r.id = u.role_id
       LEFT JOIN employees e ON e.employee_id = u.linked_employee_id
       ${sql}
      ORDER BY u.created_at DESC`,
    params
  );
  return rows;
}

async function create({
  name,
  email,
  password,
  role_id,
  linked_employee_id,
  is_active = true,
}) {
  if (!name || !email || !password) {
    const err = new Error('name, email and password are required');
    err.statusCode = 400;
    throw err;
  }
  if (String(password).length < 6) {
    const err = new Error('Password must be at least 6 characters');
    err.statusCode = 400;
    throw err;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [dupe] = await connection.query(
      `SELECT id FROM users WHERE email = ? LIMIT 1`,
      [email]
    );
    if (dupe.length) {
      const err = new Error('A user with this email already exists');
      err.statusCode = 409;
      throw err;
    }

    const employeeId = await generateUserId(connection);
    const passwordHash = await hashPassword(password);

    const [result] = await connection.query(
      `INSERT INTO users
         (employee_id, name, email, password_hash, login_password, role_id, linked_employee_id, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employeeId,
        name,
        email,
        passwordHash,
        String(password),
        role_id || null,
        linked_employee_id || null,
        is_active ? 1 : 0,
      ]
    );

    await connection.commit();
    return findById(result.insertId);
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

async function findById(id) {
  const [[row]] = await pool.query(
    `SELECT u.id, u.employee_id, u.name, u.email, u.role_id, u.is_active, u.created_at,
            u.linked_employee_id, r.name AS role_name,
            CONCAT_WS(' ', e.first_name, e.last_name) AS carer_name
       FROM users u
       LEFT JOIN roles r ON r.id = u.role_id
       LEFT JOIN employees e ON e.employee_id = u.linked_employee_id
      WHERE u.id = ? LIMIT 1`,
    [id]
  );
  return row || null;
}

async function update(
  id,
  { name, email, role_id, linked_employee_id, is_active, password }
) {
  const fields = [];
  const params = [];

  if (name !== undefined) {
    fields.push('name = ?');
    params.push(name);
  }
  if (email !== undefined) {
    // Guard against assigning an email already used by another user.
    const [dupe] = await pool.query(
      `SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1`,
      [email, id]
    );
    if (dupe.length) {
      const err = new Error('A user with this email already exists');
      err.statusCode = 409;
      throw err;
    }
    fields.push('email = ?');
    params.push(email);
  }
  if (role_id !== undefined) {
    fields.push('role_id = ?');
    params.push(role_id || null);
  }
  if (linked_employee_id !== undefined) {
    fields.push('linked_employee_id = ?');
    params.push(linked_employee_id || null);
  }
  if (is_active !== undefined) {
    fields.push('is_active = ?');
    params.push(is_active ? 1 : 0);
  }
  if (password) {
    if (String(password).length < 6) {
      const err = new Error('Password must be at least 6 characters');
      err.statusCode = 400;
      throw err;
    }
    fields.push('password_hash = ?');
    params.push(await hashPassword(password));
    fields.push('login_password = ?');
    params.push(String(password));
  }

  if (fields.length === 0) return findById(id);

  params.push(id);
  await pool.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, params);
  return findById(id);
}

async function remove(id) {
  // Drop refresh tokens first (FK), then the user.
  await pool.query(`DELETE FROM refresh_tokens WHERE user_id = ?`, [id]);
  const [result] = await pool.query(`DELETE FROM users WHERE id = ?`, [id]);
  return result.affectedRows > 0;
}

module.exports = { findAll, findById, create, update, remove };
