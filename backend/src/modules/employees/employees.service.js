const bcrypt = require('bcryptjs');
const pool = require('../../config/db');

const COLUMNS = `id, employee_id, first_name, last_name, email, phone,
                 ni_number, role, department, start_date, hourly_rate,
                 is_active, attendance_enabled, created_at, updated_at`;

// Whether a login (users row) is linked to this employee.
const HAS_LOGIN = `(SELECT COUNT(*) FROM users u
                    WHERE u.linked_employee_id = employees.employee_id) AS has_login`;

const BCRYPT_ROUNDS = Number(process.env.BCRYPT_SALT_ROUNDS) || 10;

/**
 * The shared role given to every carer login. Created on demand so we never
 * need one role per employee. Admins tune its permissions once and it applies
 * to all carer logins.
 */
async function getEmployeeRoleId(connection) {
  const [[role]] = await connection.query(
    `SELECT id FROM roles WHERE name = 'Employee' LIMIT 1`
  );
  if (role) return role.id;
  const [res] = await connection.query(
    `INSERT INTO roles (name, description, is_system)
     VALUES ('Employee', 'Care staff login (shared role)', 0)`
  );
  return res.insertId;
}

// Generate the next login id USR-YYYY-NNNN (users.employee_id).
async function generateLoginId(connection) {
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
    const seq = parseInt(rows[0].employee_id.slice(prefix.length), 10);
    if (!Number.isNaN(seq)) next = seq + 1;
  }
  return `${prefix}${String(next).padStart(4, '0')}`;
}

// Create a login linked to an employee, inside an existing transaction.
async function createLoginTx(connection, { name, email, password, linkedEmployeeId }) {
  if (!email) {
    const err = new Error('An email is required to create a login for this employee');
    err.statusCode = 400;
    throw err;
  }
  if (String(password).length < 6) {
    const err = new Error('Password must be at least 6 characters');
    err.statusCode = 400;
    throw err;
  }
  const [dupe] = await connection.query(
    `SELECT id FROM users WHERE email = ? LIMIT 1`,
    [email]
  );
  if (dupe.length) {
    const err = new Error('A login with this email already exists');
    err.statusCode = 409;
    throw err;
  }
  const roleId = await getEmployeeRoleId(connection);
  const loginId = await generateLoginId(connection);
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  await connection.query(
    `INSERT INTO users
       (employee_id, name, email, password_hash, role_id, linked_employee_id, is_active)
     VALUES (?, ?, ?, ?, ?, ?, 1)`,
    [loginId, name, email, hash, roleId, linkedEmployeeId]
  );
}

/**
 * Generates the next employee_id in the format EMP-YYYY-NNNN for the current
 * year. Reads the current MAX for the year prefix (locking the row inside a
 * transaction) and increments it.
 */
async function generateEmployeeId(connection) {
  const year = new Date().getFullYear();
  const prefix = `EMP-${year}-`;

  const [rows] = await connection.query(
    `SELECT employee_id
       FROM employees
      WHERE employee_id LIKE ?
      ORDER BY employee_id DESC
      LIMIT 1
      FOR UPDATE`,
    [`${prefix}%`]
  );

  let next = 1;
  if (rows.length) {
    const lastSeq = parseInt(rows[0].employee_id.slice(prefix.length), 10);
    if (!Number.isNaN(lastSeq)) next = lastSeq + 1;
  }

  return `${prefix}${String(next).padStart(4, '0')}`;
}

async function findAll({ search, department, is_active, attendance } = {}) {
  const where = [];
  const params = [];

  if (search) {
    where.push(
      `(first_name LIKE ? OR last_name LIKE ? OR email LIKE ? OR employee_id LIKE ?)`
    );
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  if (department) {
    where.push(`department = ?`);
    params.push(department);
  }

  if (is_active !== undefined && is_active !== '') {
    where.push(`is_active = ?`);
    params.push(Number(is_active) ? 1 : 0);
  }

  if (attendance !== undefined && attendance !== '') {
    where.push(`attendance_enabled = ?`);
    params.push(Number(attendance) ? 1 : 0);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [rows] = await pool.query(
    `SELECT ${COLUMNS}, ${HAS_LOGIN} FROM employees ${whereSql} ORDER BY id DESC`,
    params
  );
  return rows;
}

async function findByEmployeeId(employeeId) {
  const [rows] = await pool.query(
    `SELECT ${COLUMNS}, ${HAS_LOGIN},
            (SELECT u.email FROM users u
              WHERE u.linked_employee_id = employees.employee_id LIMIT 1) AS login_email
       FROM employees WHERE employee_id = ? LIMIT 1`,
    [employeeId]
  );
  return rows[0] || null;
}

async function create(data) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const employeeId = await generateEmployeeId(connection);

    await connection.query(
      `INSERT INTO employees
         (employee_id, first_name, last_name, email, phone, ni_number,
          role, department, start_date, hourly_rate, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employeeId,
        data.first_name,
        data.last_name || null,
        data.email || null,
        data.phone || null,
        data.ni_number || null,
        data.role || null,
        data.department || null,
        data.start_date || null,
        data.hourly_rate ?? null,
        data.is_active === undefined ? 1 : data.is_active ? 1 : 0,
      ]
    );

    // Optionally create a login for this employee (shared 'Employee' role).
    if (data.password) {
      const fullName = `${data.first_name || ''} ${data.last_name || ''}`.trim();
      await createLoginTx(connection, {
        name: fullName || data.email,
        email: data.email,
        password: data.password,
        linkedEmployeeId: employeeId,
      });
    }

    await connection.commit();
    return findByEmployeeId(employeeId);
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

async function update(employeeId, data) {
  const existing = await findByEmployeeId(employeeId);
  if (!existing) return null;

  await pool.query(
    `UPDATE employees
        SET first_name = ?,
            last_name = ?,
            email = ?,
            phone = ?,
            ni_number = ?,
            role = ?,
            department = ?,
            start_date = ?,
            hourly_rate = ?,
            is_active = ?
      WHERE employee_id = ?`,
    [
      data.first_name ?? existing.first_name,
      data.last_name ?? existing.last_name,
      data.email ?? existing.email,
      data.phone ?? existing.phone,
      data.ni_number ?? existing.ni_number,
      data.role ?? existing.role,
      data.department ?? existing.department,
      data.start_date ?? existing.start_date,
      data.hourly_rate ?? existing.hourly_rate,
      data.is_active === undefined ? existing.is_active : data.is_active ? 1 : 0,
      employeeId,
    ]
  );

  // Manage the linked login when a password is supplied.
  if (data.password) {
    const fullName =
      `${data.first_name ?? existing.first_name ?? ''} ${
        data.last_name ?? existing.last_name ?? ''
      }`.trim();
    const email = data.email ?? existing.email;
    const [[login]] = await pool.query(
      `SELECT id FROM users WHERE linked_employee_id = ? LIMIT 1`,
      [employeeId]
    );
    if (login) {
      if (String(data.password).length < 6) {
        const err = new Error('Password must be at least 6 characters');
        err.statusCode = 400;
        throw err;
      }
      const hash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
      await pool.query(
        `UPDATE users SET password_hash = ?, name = ? WHERE id = ?`,
        [hash, fullName || email, login.id]
      );
      if (email) {
        // Keep the login email in sync; ignore if it collides with another user.
        await pool
          .query(`UPDATE users SET email = ? WHERE id = ?`, [email, login.id])
          .catch(() => {});
      }
    } else {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        await createLoginTx(connection, {
          name: fullName || email,
          email,
          password: data.password,
          linkedEmployeeId: employeeId,
        });
        await connection.commit();
      } catch (err) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }
    }
  }

  return findByEmployeeId(employeeId);
}

/** Add/remove an employee from attendance tracking. */
async function setAttendanceEnabled(employeeId, enabled) {
  const existing = await findByEmployeeId(employeeId);
  if (!existing) return null;
  await pool.query(
    `UPDATE employees SET attendance_enabled = ? WHERE employee_id = ?`,
    [enabled ? 1 : 0, employeeId]
  );
  return findByEmployeeId(employeeId);
}

/** Soft delete: set is_active = false (hard delete is not allowed). */
async function softDelete(employeeId) {
  const existing = await findByEmployeeId(employeeId);
  if (!existing) return null;

  await pool.query(
    `UPDATE employees SET is_active = FALSE WHERE employee_id = ?`,
    [employeeId]
  );
  return findByEmployeeId(employeeId);
}

/**
 * Hard delete multiple employees by employee_id. Related rows in
 * care_visits / attendance / payroll use ON DELETE SET NULL, so history is
 * kept but unlinked. Returns the number of rows removed.
 */
async function bulkRemove(employeeIds) {
  const ids = (employeeIds || []).filter(Boolean);
  if (ids.length === 0) return 0;
  const placeholders = ids.map(() => '?').join(', ');
  const [result] = await pool.query(
    `DELETE FROM employees WHERE employee_id IN (${placeholders})`,
    ids
  );
  return result.affectedRows;
}

module.exports = {
  generateEmployeeId,
  getEmployeeRoleId,
  createLoginTx,
  findAll,
  findByEmployeeId,
  create,
  update,
  setAttendanceEnabled,
  softDelete,
  bulkRemove,
};
