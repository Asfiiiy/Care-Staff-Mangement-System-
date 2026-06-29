const pool = require('../../config/db');

const VALID_STATUSES = ['P', 'A', 'H', 'SL', 'OFF'];
// Statuses an admin sets by hand that auto-generation must never overwrite.
const MANUAL_STATUSES = ['H', 'SL', 'OFF'];
const MAX_DAYS = 200;

// Inclusive list of { date: 'YYYY-MM-DD', day: 'Mon' } between two dates.
// Built in UTC so there is no timezone drift on the day boundaries.
function listDates(from, to) {
  const out = [];
  if (!from || !to) return out;
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return out;
  }
  let d = start;
  while (d <= end && out.length < MAX_DAYS) {
    out.push({
      date: d.toISOString().slice(0, 10),
      day: d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
    });
    d = new Date(d.getTime() + 86400000);
  }
  return out;
}

function normalizeIds(employeeIds) {
  if (Array.isArray(employeeIds)) return employeeIds.filter(Boolean);
  if (typeof employeeIds === 'string' && employeeIds.trim()) {
    return employeeIds.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

async function fetchStaff(ids) {
  if (!ids.length) return [];
  // Only staff explicitly added to attendance are tracked.
  const [rows] = await pool.query(
    `SELECT employee_id, first_name, last_name
       FROM employees
      WHERE employee_id IN (?) AND attendance_enabled = 1
      ORDER BY first_name, last_name`,
    [ids]
  );
  return rows.map((r) => ({
    employee_id: r.employee_id,
    name: `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim(),
  }));
}

// Build the attendance matrix for selected staff over a date range.
async function grid({ employeeIds, from, to } = {}) {
  const ids = normalizeIds(employeeIds);
  const dates = listDates(from, to);
  const staff = await fetchStaff(ids);

  const cells = {}; // employee_id -> { date -> status }
  const visitDays = {}; // employee_id -> { date -> visitCount }
  staff.forEach((s) => {
    cells[s.employee_id] = {};
    visitDays[s.employee_id] = {};
  });

  if (ids.length && dates.length) {
    const fromD = dates[0].date;
    const toD = dates[dates.length - 1].date;

    const [records] = await pool.query(
      `SELECT employee_id, DATE_FORMAT(date, '%Y-%m-%d') AS d, status, notes
         FROM attendance_records
        WHERE employee_id IN (?) AND date BETWEEN ? AND ?`,
      [ids, fromD, toD]
    );
    records.forEach((r) => {
      if (cells[r.employee_id]) cells[r.employee_id][r.d] = r.status;
    });

    const [visits] = await pool.query(
      `SELECT employee_id, DATE_FORMAT(visit_date, '%Y-%m-%d') AS d, COUNT(*) AS c
         FROM care_visits
        WHERE employee_id IN (?) AND visit_date BETWEEN ? AND ?
        GROUP BY employee_id, visit_date`,
      [ids, fromD, toD]
    );
    visits.forEach((v) => {
      if (visitDays[v.employee_id]) visitDays[v.employee_id][v.d] = v.c;
    });
  }

  return { dates, staff, cells, visitDays };
}

// Earliest / latest rota (care visit) date for the selected staff.
// Used to default the attendance sheet to the real rota span instead of a filter.
async function rotaRange({ employeeIds } = {}) {
  const ids = normalizeIds(employeeIds);
  if (!ids.length) return { from: null, to: null };
  const [[row]] = await pool.query(
    `SELECT DATE_FORMAT(MIN(visit_date), '%Y-%m-%d') AS minDate,
            DATE_FORMAT(MAX(visit_date), '%Y-%m-%d') AS maxDate
       FROM care_visits
      WHERE employee_id IN (?)`,
    [ids]
  );
  return { from: row?.minDate ?? null, to: row?.maxDate ?? null };
}

// Auto-fill attendance from the rota: a day with >=1 visit = Present (P),
// otherwise Absent (A). Manually-set leave/holiday/off days are preserved.
async function generate({ employeeIds, from, to } = {}) {
  const ids = normalizeIds(employeeIds);
  const dates = listDates(from, to);
  if (!ids.length) {
    const err = new Error('Select at least one staff member');
    err.statusCode = 400;
    throw err;
  }
  if (!dates.length) {
    const err = new Error('Provide a valid date range');
    err.statusCode = 400;
    throw err;
  }

  const staff = await fetchStaff(ids);
  const nameById = new Map(staff.map((s) => [s.employee_id, s.name]));
  const fromD = dates[0].date;
  const toD = dates[dates.length - 1].date;

  // Which (employee, date) pairs have at least one visit.
  const [visits] = await pool.query(
    `SELECT employee_id, DATE_FORMAT(visit_date, '%Y-%m-%d') AS d
       FROM care_visits
      WHERE employee_id IN (?) AND visit_date BETWEEN ? AND ?
      GROUP BY employee_id, visit_date`,
    [ids, fromD, toD]
  );
  const hasVisit = new Set(visits.map((v) => `${v.employee_id}|${v.d}`));

  const rows = [];
  for (const id of ids) {
    if (!nameById.has(id)) continue; // skip ids that aren't real employees
    for (const { date, day } of dates) {
      const status = hasVisit.has(`${id}|${date}`) ? 'P' : 'A';
      rows.push([id, nameById.get(id), date, day, status]);
    }
  }

  if (rows.length) {
    await pool.query(
      `INSERT INTO attendance_records
         (employee_id, employee_name, date, day_of_week, status)
       VALUES ?
       ON DUPLICATE KEY UPDATE
         employee_name = VALUES(employee_name),
         day_of_week   = VALUES(day_of_week),
         status        = IF(attendance_records.status IN ('H','SL','OFF'),
                            attendance_records.status, VALUES(status))`,
      [rows]
    );
  }

  return grid({ employeeIds: ids, from, to });
}

// Set / override a single attendance cell (admin).
async function setCell({ employee_id, date, status, notes }) {
  if (!employee_id || !date) {
    const err = new Error('employee_id and date are required');
    err.statusCode = 400;
    throw err;
  }
  if (!VALID_STATUSES.includes(status)) {
    const err = new Error(`Invalid status. Use one of: ${VALID_STATUSES.join(', ')}`);
    err.statusCode = 400;
    throw err;
  }

  const [[emp]] = await pool.query(
    `SELECT first_name, last_name FROM employees WHERE employee_id = ? LIMIT 1`,
    [employee_id]
  );
  const name = emp ? `${emp.first_name ?? ''} ${emp.last_name ?? ''}`.trim() : null;
  const day = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    timeZone: 'UTC',
  });

  await pool.query(
    `INSERT INTO attendance_records
       (employee_id, employee_name, date, day_of_week, status, notes)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       status = VALUES(status),
       notes  = VALUES(notes),
       employee_name = VALUES(employee_name),
       day_of_week   = VALUES(day_of_week)`,
    [employee_id, name, date, day, status, notes || null]
  );

  return { employee_id, date, status, notes: notes || null };
}

// A single carer's own attendance (for their dashboard).
async function listForEmployee({ employeeId, from, to } = {}) {
  if (!employeeId) return { dates: [], records: [] };
  const dates = listDates(from, to);
  const where = ['employee_id = ?'];
  const params = [employeeId];
  if (dates.length) {
    where.push('date BETWEEN ? AND ?');
    params.push(dates[0].date, dates[dates.length - 1].date);
  }
  const [records] = await pool.query(
    `SELECT DATE_FORMAT(date, '%Y-%m-%d') AS date, day_of_week, status, notes
       FROM attendance_records
      WHERE ${where.join(' AND ')}
      ORDER BY date ASC`,
    params
  );
  return { dates, records };
}

module.exports = {
  VALID_STATUSES,
  grid,
  generate,
  setCell,
  listForEmployee,
  rotaRange,
};
