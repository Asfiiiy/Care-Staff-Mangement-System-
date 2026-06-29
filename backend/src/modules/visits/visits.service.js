const pool = require('../../config/db');

const VISIT_COLUMNS = `id, import_id, employee_id, carer_name, client_id, client_name,
            visit_date, week_label, start_time, end_time, minutes, hours,
            status, completed_at`;

function buildFilters({ search, from, to, employeeId, clientId, week, status, unassigned }) {
  const where = [];
  const params = [];

  if (search) {
    where.push('(carer_name LIKE ? OR client_name LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like);
  }
  if (from) {
    where.push('visit_date >= ?');
    params.push(from);
  }
  if (to) {
    where.push('visit_date <= ?');
    params.push(to);
  }
  // `unassigned` targets the old orphaned rota rows that aren't linked to a
  // real carer record (employee_id IS NULL).
  if (unassigned === true || unassigned === 'true' || unassigned === '1') {
    where.push('employee_id IS NULL');
  } else if (employeeId) {
    where.push('employee_id = ?');
    params.push(employeeId);
  }
  if (clientId) {
    where.push('client_id = ?');
    params.push(clientId);
  }
  if (week) {
    where.push('week_label = ?');
    params.push(week);
  }
  if (status) {
    where.push('status = ?');
    params.push(status);
  }

  const sql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return { sql, params };
}

async function list({
  search,
  from,
  to,
  employeeId,
  clientId,
  week,
  status,
  unassigned,
  page = 1,
  pageSize = 50,
} = {}) {
  const { sql, params } = buildFilters({
    search,
    from,
    to,
    employeeId,
    clientId,
    week,
    status,
    unassigned,
  });
  const limit = Math.min(Math.max(Number(pageSize) || 50, 1), 500);
  const currentPage = Math.max(Number(page) || 1, 1);
  const offset = (currentPage - 1) * limit;

  const [[counts]] = await pool.query(
    `SELECT COUNT(*) AS total, COALESCE(SUM(hours), 0) AS totalHours
       FROM care_visits ${sql}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT ${VISIT_COLUMNS}
       FROM care_visits
       ${sql}
      ORDER BY visit_date DESC, carer_name ASC, start_time ASC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    rows,
    page: currentPage,
    pageSize: limit,
    total: counts.total,
    totalHours: Number(counts.totalHours) || 0,
    totalPages: Math.max(Math.ceil(counts.total / limit), 1),
  };
}

// Visits for one carer (their own), optionally a single date. Ordered by time.
async function listForCarer({ employeeId, date, from, to } = {}) {
  if (!employeeId) return [];
  const where = ['employee_id = ?'];
  const params = [employeeId];
  if (date) {
    where.push('visit_date = ?');
    params.push(date);
  } else {
    if (from) {
      where.push('visit_date >= ?');
      params.push(from);
    }
    if (to) {
      where.push('visit_date <= ?');
      params.push(to);
    }
  }
  const [rows] = await pool.query(
    `SELECT ${VISIT_COLUMNS}
       FROM care_visits
      WHERE ${where.join(' AND ')}
      ORDER BY visit_date ASC, start_time ASC`,
    params
  );
  return rows;
}

const VALID_STATUSES = ['scheduled', 'completed', 'absent', 'cancelled'];

async function getById(id) {
  const [[row]] = await pool.query(
    `SELECT ${VISIT_COLUMNS} FROM care_visits WHERE id = ? LIMIT 1`,
    [id]
  );
  return row || null;
}

// Update a visit's status. Records who/when on completion.
async function setStatus(id, status, userId) {
  if (!VALID_STATUSES.includes(status)) {
    const err = new Error(`Invalid status. Use one of: ${VALID_STATUSES.join(', ')}`);
    err.statusCode = 400;
    throw err;
  }
  const isDone = status === 'completed';
  await pool.query(
    `UPDATE care_visits
        SET status = ?,
            completed_at = ${isDone ? 'NOW()' : 'NULL'},
            completed_by = ?
      WHERE id = ?`,
    [status, isDone ? userId || null : null, id]
  );
  return getById(id);
}

// Compute hours from start/end times (handles overnight shifts).
function hoursBetween(start, end) {
  if (!start || !end) return null;
  const [sh, sm] = String(start).split(':').map(Number);
  const [eh, em] = String(end).split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return null;
  let mins = eh * 60 + em - (sh * 60 + sm);
  if (mins < 0) mins += 24 * 60;
  return { minutes: mins, hours: Math.round((mins / 60) * 100) / 100 };
}

// Manually assign / create a visit (admin).
async function create({
  employee_id,
  carer_name,
  client_id,
  client_name,
  visit_date,
  week_label,
  start_time,
  end_time,
  minutes,
  hours,
  status = 'scheduled',
}) {
  if (!employee_id) {
    const err = new Error('A carer (employee_id) is required');
    err.statusCode = 400;
    throw err;
  }
  if (!visit_date) {
    const err = new Error('A visit date is required');
    err.statusCode = 400;
    throw err;
  }

  let mins = minutes;
  let hrs = hours;
  if ((mins == null || hrs == null) && start_time && end_time) {
    const calc = hoursBetween(start_time, end_time);
    if (calc) {
      if (mins == null) mins = calc.minutes;
      if (hrs == null) hrs = calc.hours;
    }
  }

  const [result] = await pool.query(
    `INSERT INTO care_visits
       (employee_id, carer_name, client_id, client_name, visit_date, week_label,
        start_time, end_time, minutes, hours, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      employee_id,
      carer_name || null,
      client_id || null,
      client_name || null,
      visit_date,
      week_label || null,
      start_time || null,
      end_time || null,
      mins ?? null,
      hrs ?? null,
      VALID_STATUSES.includes(status) ? status : 'scheduled',
    ]
  );
  return getById(result.insertId);
}

// Edit an existing visit (admin). Recomputes hours/minutes when both times are
// present. Edits land on the same row the carer sees, so changes are reflected
// on their "My Visits" dashboard immediately.
async function update(id, data = {}) {
  const existing = await getById(id);
  if (!existing) {
    const err = new Error('Visit not found');
    err.statusCode = 404;
    throw err;
  }

  const editable = [
    'client_id',
    'client_name',
    'visit_date',
    'week_label',
    'start_time',
    'end_time',
    'minutes',
    'hours',
  ];

  const next = { ...existing };
  for (const key of editable) {
    if (data[key] !== undefined) next[key] = data[key] === '' ? null : data[key];
  }

  // If times changed and no explicit hours/minutes were supplied, recompute.
  const timesChanged =
    data.start_time !== undefined || data.end_time !== undefined;
  if (timesChanged && data.minutes === undefined && data.hours === undefined) {
    const calc = hoursBetween(next.start_time, next.end_time);
    if (calc) {
      next.minutes = calc.minutes;
      next.hours = calc.hours;
    }
  }

  await pool.query(
    `UPDATE care_visits
        SET client_id = ?, client_name = ?, visit_date = ?, week_label = ?,
            start_time = ?, end_time = ?, minutes = ?, hours = ?
      WHERE id = ?`,
    [
      next.client_id ?? null,
      next.client_name ?? null,
      next.visit_date ?? null,
      next.week_label ?? null,
      next.start_time ?? null,
      next.end_time ?? null,
      next.minutes ?? null,
      next.hours ?? null,
      id,
    ]
  );
  return getById(id);
}

// Delete a single visit.
async function remove(id) {
  const [res] = await pool.query(`DELETE FROM care_visits WHERE id = ?`, [id]);
  return res.affectedRows > 0;
}

// Bulk delete visits. Either by explicit ids (checkbox selection) or by a set
// of filters (same shape as list). One of the two is required so an empty
// request can't wipe the whole table.
async function removeMany(payload = {}) {
  const ids = Array.isArray(payload.ids)
    ? payload.ids.map((n) => Number(n)).filter((n) => Number.isInteger(n))
    : [];
  if (ids.length) {
    const [res] = await pool.query(
      `DELETE FROM care_visits WHERE id IN (?)`,
      [ids]
    );
    return res.affectedRows;
  }

  const { sql, params } = buildFilters(payload);
  if (!sql) {
    const err = new Error('Refusing to delete all visits without a filter');
    err.statusCode = 400;
    throw err;
  }
  const [res] = await pool.query(`DELETE FROM care_visits ${sql}`, params);
  return res.affectedRows;
}

// High-level stats for the whole visits dataset (cards).
async function stats() {
  const [[r]] = await pool.query(
    `SELECT COUNT(*) AS visits,
            COALESCE(SUM(hours), 0) AS hours,
            COUNT(DISTINCT employee_id) AS carers,
            COUNT(DISTINCT client_id) AS clients,
            SUM(status = 'completed') AS completed,
            SUM(status = 'absent') AS absent
       FROM care_visits`
  );
  return {
    visits: r.visits,
    hours: Number(r.hours) || 0,
    carers: r.carers,
    clients: r.clients,
    completed: Number(r.completed) || 0,
    absent: Number(r.absent) || 0,
  };
}

module.exports = {
  list,
  stats,
  listForCarer,
  getById,
  setStatus,
  create,
  update,
  remove,
  removeMany,
};
