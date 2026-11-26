const bcrypt = require('bcryptjs');
const pool = require('../../config/db');

const COLUMNS = `id, employee_id, employee_no, first_name, last_name, email, phone,
                 ni_number, utr, ni_table, address, role, department, start_date, hourly_rate,
                 travel_rate, is_active, attendance_enabled, utr_enabled, created_at, updated_at`;

// Whether a login (users row) is linked to this employee.
const HAS_LOGIN = `(SELECT COUNT(*) FROM users u
                    WHERE u.linked_employee_id = employees.employee_id) AS has_login`;

// Login identifier (users.email) exposed as user_name for the Employees UI/sheet.
const USER_NAME = `(SELECT u.email FROM users u
                    WHERE u.linked_employee_id = employees.employee_id
                    LIMIT 1) AS user_name`;

const LOGIN_EMAIL = `(SELECT u.email FROM users u
                      WHERE u.linked_employee_id = employees.employee_id
                      LIMIT 1) AS login_email`;

const LOGIN_PASSWORD = `(SELECT u.login_password FROM users u
                         WHERE u.linked_employee_id = employees.employee_id
                         LIMIT 1) AS password`;

const BCRYPT_ROUNDS = Number(process.env.BCRYPT_SALT_ROUNDS) || 10;

/** Prefer user_name from the sheet/form; fall back to email for older clients. */
function resolveUserName(data) {
  const v = data?.user_name ?? data?.email;
  if (v == null || String(v).trim() === '') return null;
  return String(v).trim();
}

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
// `email` here is the login identifier (User Name from the sheet/form).
async function createLoginTx(connection, { name, email, password, linkedEmployeeId }) {
  const userName = email ? String(email).trim() : '';
  if (!userName) {
    const err = new Error('A user name is required to create a login for this employee');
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
    [userName]
  );
  if (dupe.length) {
    const err = new Error('A login with this user name already exists');
    err.statusCode = 409;
    throw err;
  }
  const roleId = await getEmployeeRoleId(connection);
  const loginId = await generateLoginId(connection);
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  await connection.query(
    `INSERT INTO users
       (employee_id, name, email, password_hash, login_password, role_id, linked_employee_id, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
    [loginId, name, userName, hash, String(password), roleId, linkedEmployeeId]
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

async function findAll({ search, department, is_active, attendance, utr } = {}) {
  const where = [];
  const params = [];

  if (search) {
    where.push(
      `(first_name LIKE ? OR last_name LIKE ? OR email LIKE ? OR employee_id LIKE ?
        OR employee_no LIKE ? OR ni_number LIKE ? OR address LIKE ?
        OR EXISTS (SELECT 1 FROM users u WHERE u.linked_employee_id = employees.employee_id AND u.email LIKE ?))`
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like, like, like, like);
  }

  if (department) {
    where.push(`department = ?`);
    params.push(department);
  }

  // Default: hide soft-deleted (inactive) employees so Delete removes them from the tab.
  if (is_active !== undefined && is_active !== '') {
    where.push(`is_active = ?`);
    params.push(Number(is_active) ? 1 : 0);
  } else {
    where.push(`is_active = 1`);
  }

  if (attendance !== undefined && attendance !== '') {
    where.push(`attendance_enabled = ?`);
    params.push(Number(attendance) ? 1 : 0);
  }

  if (utr !== undefined && utr !== '') {
    where.push(`utr_enabled = ?`);
    params.push(Number(utr) ? 1 : 0);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [rows] = await pool.query(
    `SELECT ${COLUMNS}, ${HAS_LOGIN}, ${USER_NAME}, ${LOGIN_EMAIL}, ${LOGIN_PASSWORD}
       FROM employees ${whereSql}
      ORDER BY first_name ASC, last_name ASC, employee_id ASC`,
    params
  );
  return rows;
}

async function findByEmployeeId(employeeId) {
  const [rows] = await pool.query(
    `SELECT ${COLUMNS}, ${HAS_LOGIN}, ${USER_NAME}, ${LOGIN_EMAIL}, ${LOGIN_PASSWORD}
       FROM employees WHERE employee_id = ? LIMIT 1`,
    [employeeId]
  );
  return rows[0] || null;
}

async function create(data) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const requestedId =
      data.employee_id != null && String(data.employee_id).trim() !== ''
        ? String(data.employee_id).trim()
        : null;

    let employeeId = requestedId;
    if (employeeId) {
      const [[dup]] = await connection.query(
        `SELECT id FROM employees WHERE employee_id = ? LIMIT 1`,
        [employeeId]
      );
      if (dup) {
        const err = new Error(`Employee ID "${employeeId}" already exists`);
        err.statusCode = 409;
        throw err;
      }
    } else {
      employeeId = await generateEmployeeId(connection);
    }

    const userName = resolveUserName(data);

    await connection.query(
      `INSERT INTO employees
         (employee_id, employee_no, first_name, last_name, email, phone, ni_number,
          ni_table, address, role, department, start_date, hourly_rate, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employeeId,
        data.employee_no || null,
        data.first_name,
        data.last_name || null,
        userName,
        data.phone || null,
        data.ni_number || null,
        data.ni_table || null,
        data.address || null,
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
        name: fullName || userName,
        email: userName,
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

  const userName =
    data.user_name !== undefined || data.email !== undefined
      ? resolveUserName(data)
      : existing.user_name || existing.email;

  await pool.query(
    `UPDATE employees
        SET first_name = ?,
            last_name = ?,
            email = ?,
            employee_no = ?,
            ni_number = ?,
            utr = ?,
            ni_table = ?,
            address = ?,
            role = ?,
            hourly_rate = ?,
            travel_rate = ?
      WHERE employee_id = ?`,
    [
      data.first_name ?? existing.first_name,
      data.last_name ?? existing.last_name,
      userName,
      data.employee_no !== undefined ? data.employee_no || null : existing.employee_no,
      data.ni_number !== undefined ? data.ni_number || null : existing.ni_number,
      data.utr !== undefined ? data.utr || null : existing.utr,
      data.ni_table !== undefined ? data.ni_table || null : existing.ni_table,
      data.address !== undefined ? data.address || null : existing.address,
      data.role !== undefined ? data.role || null : existing.role,
      data.hourly_rate !== undefined ? data.hourly_rate ?? null : existing.hourly_rate,
      data.travel_rate !== undefined ? data.travel_rate ?? null : existing.travel_rate,
      employeeId,
    ]
  );

  // Sync / create login when user_name or password is supplied.
  const password = data.password;
  const wantsLoginUpdate =
    Boolean(password) ||
    data.user_name !== undefined ||
    data.email !== undefined;

  if (wantsLoginUpdate && (password || userName)) {
    const fullName =
      `${data.first_name ?? existing.first_name ?? ''} ${
        data.last_name ?? existing.last_name ?? ''
      }`.trim();
    const [[login]] = await pool.query(
      `SELECT id FROM users WHERE linked_employee_id = ? LIMIT 1`,
      [employeeId]
    );
    if (login) {
      if (password) {
        if (String(password).length < 6) {
          const err = new Error('Password must be at least 6 characters');
          err.statusCode = 400;
          throw err;
        }
        const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
        await pool.query(
          `UPDATE users SET password_hash = ?, login_password = ? WHERE id = ?`,
          [hash, String(password), login.id]
        );
      }
      await pool.query(`UPDATE users SET name = ? WHERE id = ?`, [
        fullName || userName,
        login.id,
      ]);
      if (userName) {
        try {
          await pool.query(`UPDATE users SET email = ? WHERE id = ?`, [
            userName,
            login.id,
          ]);
        } catch (err) {
          if (err && err.code === 'ER_DUP_ENTRY') {
            const dupe = new Error('A login with this user name already exists');
            dupe.statusCode = 409;
            throw dupe;
          }
          throw err;
        }
      }
    } else if (password) {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        await createLoginTx(connection, {
          name: fullName || userName,
          email: userName,
          password,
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

/** Opt-in for UTR Remittance Advice. */
async function setUtrEnabled(employeeId, enabled) {
  const existing = await findByEmployeeId(employeeId);
  if (!existing) return null;
  await pool.query(
    `UPDATE employees SET utr_enabled = ? WHERE employee_id = ?`,
    [enabled ? 1 : 0, employeeId]
  );
  return findByEmployeeId(employeeId);
}

/** Soft delete: deactivate employee + linked login (keeps visits/payslip history). */
async function softDelete(employeeId) {
  const existing = await findByEmployeeId(employeeId);
  if (!existing) return null;

  await pool.query(
    `UPDATE employees SET is_active = FALSE WHERE employee_id = ?`,
    [employeeId]
  );
  // Disable linked staff login so they cannot sign in after removal from the list.
  await pool.query(
    `UPDATE users SET is_active = 0 WHERE linked_employee_id = ?`,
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
  // Deactivate linked logins first (users has no FK to employees).
  const placeholders = ids.map(() => '?').join(', ');
  await pool.query(
    `UPDATE users SET is_active = 0, linked_employee_id = NULL
      WHERE linked_employee_id IN (${placeholders})`,
    ids
  );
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
  setUtrEnabled,
  softDelete,
  bulkRemove,
};
