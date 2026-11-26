const pool = require('../../config/db');

const VISIT_COLUMNS = `id, import_id, rota_period_id, employee_id, carer_name, carer_first_name, carer_last_name,
            client_id, client_name, client_first_name, client_last_name, address, postal_code,
            visit_date, week_label, time_slot, start_time, end_time, minutes, hours,
            is_active, change_status, changed_fields,
            status, completed_at`;

function buildFilters({
  search,
  from,
  to,
  employeeId,
  clientId,
  week,
  rotaPeriodId,
  status,
  unassigned,
  activeOnly,
  changesOnly,
}) {
  const where = [];
  const params = [];

  if (activeOnly === true || activeOnly === 'true' || activeOnly === '1') {
    where.push('is_active = 1');
  } else if (activeOnly === false || activeOnly === 'false' || activeOnly === '0') {
    where.push('is_active = 0');
  }

  if (search) {
    where.push(
      `(carer_name LIKE ? OR client_name LIKE ? OR employee_id LIKE ? OR client_id LIKE ?
        OR carer_first_name LIKE ? OR carer_last_name LIKE ?
        OR client_first_name LIKE ? OR client_last_name LIKE ?
        OR address LIKE ? OR postal_code LIKE ?)`
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like, like, like, like, like, like);
  }
  if (from) {
    where.push('visit_date >= ?');
    params.push(from);
  }
  if (to) {
    where.push('visit_date <= ?');
    params.push(to);
  }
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
  if (rotaPeriodId) {
    where.push('rota_period_id = ?');
    params.push(rotaPeriodId);
  } else if (week) {
    where.push('week_label = ?');
    params.push(week);
  }
  if (status) {
    where.push('status = ?');
    params.push(status);
  }
  if (changesOnly === true || changesOnly === 'true' || changesOnly === '1') {
    where.push("change_status IN ('modified', 'added')");
  }

  const sql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return { sql, params };
}

/** Normalize MySQL DATE / Date / string to YYYY-MM-DD. */
function normalizeDate(d) {
  if (!d) return '';
  if (d instanceof Date) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  return String(d).slice(0, 10);
}

/** Convert TIME / HH:MM(:SS) / Date to minutes from midnight. */
function timeToMinutes(t) {
  if (t == null || t === '') return null;
  if (t instanceof Date) {
    return t.getHours() * 60 + t.getMinutes();
  }
  const s = String(t);
  const m = s.match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * True when two time ranges on the same day overlap (adjacent ends do not count).
 * e.g. 09:00–10:45 overlaps 10:35–11:20.
 */
function timesOverlap(aStart, aEnd, bStart, bEnd) {
  let as = timeToMinutes(aStart);
  let ae = timeToMinutes(aEnd);
  let bs = timeToMinutes(bStart);
  let be = timeToMinutes(bEnd);
  if (as == null || ae == null || bs == null || be == null) return false;
  // Overnight wrap on same stored date
  if (ae <= as) ae += 24 * 60;
  if (be <= bs) be += 24 * 60;
  return as < be && bs < ae;
}

/**
 * From peer rows (id, employee_id, visit_date, start_time, end_time),
 * return Set of visit ids that overlap another visit for the same carer/date.
 */
function collectConflictIds(peerRows) {
  const groups = new Map();
  for (const p of peerRows || []) {
    if (!p.employee_id || !p.visit_date) continue;
    const key = `${p.employee_id}|${normalizeDate(p.visit_date)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }

  const conflictIds = new Set();
  for (const group of groups.values()) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        if (
          timesOverlap(
            group[i].start_time,
            group[i].end_time,
            group[j].start_time,
            group[j].end_time
          )
        ) {
          conflictIds.add(group[i].id);
          conflictIds.add(group[j].id);
        }
      }
    }
  }
  return conflictIds;
}

/**
 * All visit IDs with Start/End conflicts inside the current filter scope.
 */
async function listConflictIds(filterOpts = {}) {
  const { sql, params } = buildFilters(filterOpts);
  const [peers] = await pool.query(
    `SELECT id, employee_id, visit_date, start_time, end_time
       FROM care_visits
       ${sql}`,
    params
  );
  return [...collectConflictIds(peers)];
}

/**
 * Flag visits where the same carer has overlapping start/end times on the same date.
 * Checks peers outside the current page so conflicts still show under pagination.
 */
async function markTimeConflicts(rows, { activeOnly = true } = {}) {
  if (!rows.length) return rows;

  const pageKeys = new Set();
  for (const r of rows) {
    if (!r.employee_id || !r.visit_date) continue;
    pageKeys.add(`${r.employee_id}|${normalizeDate(r.visit_date)}`);
  }
  if (!pageKeys.size) {
    return rows.map((r) => ({ ...r, has_time_conflict: false }));
  }

  const employeeIds = [...new Set([...pageKeys].map((k) => k.split('|')[0]))];
  const dates = [...new Set([...pageKeys].map((k) => k.split('|')[1]))];

  const activeClause =
    activeOnly === false || activeOnly === 'false' || activeOnly === '0'
      ? 'is_active = 0'
      : 'is_active = 1';

  const [peers] = await pool.query(
    `SELECT id, employee_id, visit_date, start_time, end_time
       FROM care_visits
      WHERE ${activeClause}
        AND employee_id IN (?)
        AND visit_date IN (?)`,
    [employeeIds, dates]
  );

  const relevant = (peers || []).filter((p) =>
    pageKeys.has(`${p.employee_id}|${normalizeDate(p.visit_date)}`)
  );
  const conflictIds = collectConflictIds(relevant);

  return rows.map((r) => ({
    ...r,
    has_time_conflict: conflictIds.has(r.id),
  }));
}

async function list({
  search,
  from,
  to,
  employeeId,
  clientId,
  week,
  rotaPeriodId,
  status,
  unassigned,
  activeOnly = true,
  changesOnly,
  conflictsOnly,
  page = 1,
  pageSize = 50,
} = {}) {
  const filterOpts = {
    search,
    from,
    to,
    employeeId,
    clientId,
    week,
    rotaPeriodId,
    status,
    unassigned,
    activeOnly,
    changesOnly,
  };
  const { sql, params } = buildFilters(filterOpts);
  const limit = resolvePageSize(pageSize);
  const currentPage = Math.max(Number(page) || 1, 1);
  const offset = (currentPage - 1) * limit;

  const wantConflictsOnly =
    conflictsOnly === true || conflictsOnly === 'true' || conflictsOnly === '1';

  let finalSql = sql;
  let finalParams = [...params];

  if (wantConflictsOnly) {
    const conflictIds = await listConflictIds(filterOpts);
    if (!conflictIds.length) {
      return {
        rows: [],
        page: currentPage,
        pageSize: limit,
        total: 0,
        totalHours: 0,
        totalPages: 1,
        conflictCount: 0,
      };
    }
    finalSql = sql
      ? `${sql} AND id IN (?)`
      : 'WHERE id IN (?)';
    finalParams = [...params, conflictIds];
  }

  const [[counts]] = await pool.query(
    `SELECT COUNT(*) AS total, COALESCE(SUM(hours), 0) AS totalHours
       FROM care_visits ${finalSql}`,
    finalParams
  );

  const [rows] = await pool.query(
    `SELECT ${VISIT_COLUMNS}
       FROM care_visits
       ${finalSql}
      ORDER BY visit_date ASC, week_label ASC, carer_first_name ASC, carer_last_name ASC, start_time ASC
      LIMIT ? OFFSET ?`,
    [...finalParams, limit, offset]
  );

  const mapped = rows.map((r) => ({
    ...r,
    changed_fields: r.changed_fields
      ? typeof r.changed_fields === 'string'
        ? JSON.parse(r.changed_fields)
        : r.changed_fields
      : null,
  }));

  const withConflicts = await markTimeConflicts(mapped, { activeOnly });

  return {
    rows: withConflicts,
    page: currentPage,
    pageSize: limit,
    total: counts.total,
    totalHours: Number(counts.totalHours) || 0,
    totalPages: Math.max(Math.ceil(counts.total / limit), 1),
  };
}

function resolvePageSize(pageSize) {
  if (String(pageSize).toLowerCase() === 'all') return 10000;
  return Math.min(Math.max(Number(pageSize) || 50, 1), 10000);
}

// Visits for one carer (their own), optionally a single date. Active rota only.
async function listForCarer({
  employeeId,
  date,
  from,
  to,
  rotaPeriodId,
  page = 1,
  pageSize = 50,
} = {}) {
  if (!employeeId) {
    return { rows: [], page: 1, pageSize: 50, total: 0, totalPages: 1, totalHours: 0 };
  }
  const where = ['employee_id = ?', 'is_active = 1'];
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
  if (rotaPeriodId) {
    where.push('rota_period_id = ?');
    params.push(rotaPeriodId);
  }

  const sql = `WHERE ${where.join(' AND ')}`;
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
      ORDER BY visit_date ASC, start_time ASC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    rows: rows.map((r) => ({
      ...r,
      changed_fields: r.changed_fields
        ? typeof r.changed_fields === 'string'
          ? JSON.parse(r.changed_fields)
          : r.changed_fields
        : null,
    })),
    page: currentPage,
    pageSize: limit,
    total: counts.total,
    totalHours: Number(counts.totalHours) || 0,
    totalPages: Math.max(Math.ceil(counts.total / limit), 1),
  };
}

/** Rota periods that include this carer's active visits (for My Visits filter).
 *  Newest first. Includes is_current when today's date falls in the period. */
async function listPeriodsForCarer(employeeId) {
  if (!employeeId) return [];
  const [rows] = await pool.query(
    `SELECT DISTINCT rp.id, rp.period_no, rp.name, rp.start_date, rp.end_date,
            (rp.start_date <= CURDATE() AND rp.end_date >= CURDATE()) AS is_current
       FROM rota_periods rp
       INNER JOIN care_visits cv ON cv.rota_period_id = rp.id
      WHERE cv.employee_id = ? AND cv.is_active = 1
      ORDER BY rp.period_no DESC`,
    [employeeId]
  );
  return rows.map((r) => ({
    ...r,
    is_current: Boolean(r.is_current),
  }));
}

/** Prefer the period covering today for this carer; else the newest period with visits. */
async function resolveCurrentPeriodForCarer(employeeId) {
  const periods = await listPeriodsForCarer(employeeId);
  if (!periods.length) return null;
  return periods.find((p) => p.is_current) || periods[0];
}

const VALID_STATUSES = ['scheduled', 'completed', 'absent', 'cancelled'];

async function getById(id) {
  const [[row]] = await pool.query(
    `SELECT ${VISIT_COLUMNS} FROM care_visits WHERE id = ? LIMIT 1`,
    [id]
  );
  if (!row) return null;
  return {
    ...row,
    changed_fields: row.changed_fields
      ? typeof row.changed_fields === 'string'
        ? JSON.parse(row.changed_fields)
        : row.changed_fields
      : null,
  };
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

function joinName(first, last, fallback) {
  const parts = [first, last].filter((p) => p && String(p).trim() !== '');
  if (parts.length) return parts.join(' ').trim();
  return fallback || null;
}

async function create({
  employee_id,
  carer_name,
  carer_first_name,
  carer_last_name,
  client_id,
  client_name,
  client_first_name,
  client_last_name,
  visit_date,
  week_label,
  time_slot,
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

  const carerFull = joinName(carer_first_name, carer_last_name, carer_name);
  const clientFull = joinName(client_first_name, client_last_name, client_name);

  const [result] = await pool.query(
    `INSERT INTO care_visits
       (employee_id, carer_name, carer_first_name, carer_last_name,
        client_id, client_name, client_first_name, client_last_name,
        visit_date, week_label, time_slot, start_time, end_time, minutes, hours,
        is_active, change_status, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'added', ?)`,
    [
      employee_id,
      carerFull,
      carer_first_name || null,
      carer_last_name || null,
      client_id || null,
      clientFull,
      client_first_name || null,
      client_last_name || null,
      visit_date,
      week_label || null,
      time_slot || null,
      start_time || null,
      end_time || null,
      mins ?? null,
      hrs ?? null,
      VALID_STATUSES.includes(status) ? status : 'scheduled',
    ]
  );
  return getById(result.insertId);
}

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
    'client_first_name',
    'client_last_name',
    'visit_date',
    'week_label',
    'time_slot',
    'start_time',
    'end_time',
    'minutes',
    'hours',
  ];

  const next = { ...existing };
  for (const key of editable) {
    if (data[key] !== undefined) next[key] = data[key] === '' ? null : data[key];
  }

  if (data.client_first_name !== undefined || data.client_last_name !== undefined) {
    next.client_name = joinName(
      next.client_first_name,
      next.client_last_name,
      next.client_name
    );
  }

  const timesChanged =
    data.start_time !== undefined || data.end_time !== undefined;
  if (
    timesChanged &&
    data.minutes === undefined &&
    data.hours === undefined
  ) {
    const calc = hoursBetween(next.start_time, next.end_time);
    if (calc) {
      next.minutes = calc.minutes;
      next.hours = calc.hours;
    }
  } else if (data.minutes !== undefined && data.hours === undefined) {
    const m = next.minutes == null ? null : Number(next.minutes);
    next.hours =
      m == null || Number.isNaN(m) ? null : Math.round((m / 60) * 100) / 100;
  } else if (data.hours !== undefined && data.minutes === undefined) {
    const h = next.hours == null ? null : Number(next.hours);
    next.minutes = h == null || Number.isNaN(h) ? null : Math.round(h * 60);
  }

  await pool.query(
    `UPDATE care_visits
        SET client_id = ?, client_name = ?, client_first_name = ?, client_last_name = ?,
            visit_date = ?, week_label = ?, time_slot = ?,
            start_time = ?, end_time = ?, minutes = ?, hours = ?
      WHERE id = ?`,
    [
      next.client_id ?? null,
      next.client_name ?? null,
      next.client_first_name ?? null,
      next.client_last_name ?? null,
      next.visit_date ?? null,
      next.week_label ?? null,
      next.time_slot ?? null,
      next.start_time ?? null,
      next.end_time ?? null,
      next.minutes ?? null,
      next.hours ?? null,
      id,
    ]
  );
  return getById(id);
}

async function remove(id) {
  const [res] = await pool.query(`DELETE FROM care_visits WHERE id = ?`, [id]);
  return res.affectedRows > 0;
}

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

  const filterOpts = { ...payload, activeOnly: payload.activeOnly };
  const wantConflictsOnly =
    payload.conflictsOnly === true ||
    payload.conflictsOnly === 'true' ||
    payload.conflictsOnly === '1';

  if (wantConflictsOnly) {
    const conflictIds = await listConflictIds(filterOpts);
    if (!conflictIds.length) return 0;
    const [res] = await pool.query(`DELETE FROM care_visits WHERE id IN (?)`, [
      conflictIds,
    ]);
    return res.affectedRows;
  }

  const { sql, params } = buildFilters(filterOpts);
  if (!sql) {
    const err = new Error('Refusing to delete all visits without a filter');
    err.statusCode = 400;
    throw err;
  }
  const [res] = await pool.query(`DELETE FROM care_visits ${sql}`, params);
  return res.affectedRows;
}

async function stats(payload = {}) {
  const { sql, params } = buildFilters(payload);
  const [[r]] = await pool.query(
    `SELECT COUNT(*) AS visits,
            COALESCE(SUM(hours), 0) AS hours,
            COUNT(DISTINCT employee_id) AS carers,
            COUNT(DISTINCT client_id) AS clients,
            SUM(status = 'completed') AS completed,
            SUM(status = 'absent') AS absent
       FROM care_visits
       ${sql}`,
    params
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

/** Rota periods from the period calendar (for filters). */
async function listPeriods() {
  const [rows] = await pool.query(
    `SELECT id, period_no, name, start_date, end_date
       FROM rota_periods
      ORDER BY period_no ASC`
  );
  return rows;
}

/**
 * Fetch active Care Staff Rota rows for PDF export.
 * Requires rotaPeriodId; optional employeeIds (single or many).
 */
async function listForExport({ rotaPeriodId, employeeIds } = {}) {
  if (!rotaPeriodId) {
    const err = new Error('Select a rota period');
    err.statusCode = 400;
    throw err;
  }

  const where = ['is_active = 1', 'rota_period_id = ?'];
  const params = [Number(rotaPeriodId)];

  let ids = employeeIds;
  if (ids != null && !Array.isArray(ids)) ids = [ids];
  ids = (ids || [])
    .map((id) => String(id || '').trim())
    .filter(Boolean);

  if (ids.length === 1) {
    where.push('employee_id = ?');
    params.push(ids[0]);
  } else if (ids.length > 1) {
    where.push('employee_id IN (?)');
    params.push(ids);
  }

  const [[period]] = await pool.query(
    `SELECT id, period_no, name, start_date, end_date
       FROM rota_periods WHERE id = ? LIMIT 1`,
    [Number(rotaPeriodId)]
  );
  if (!period) {
    const err = new Error('Rota period not found');
    err.statusCode = 404;
    throw err;
  }

  const [rows] = await pool.query(
    `SELECT id, employee_id, carer_first_name, carer_last_name, carer_name,
            client_name, client_first_name, client_last_name, address, postal_code,
            visit_date, week_label, start_time, end_time, hours, minutes
       FROM care_visits
      WHERE ${where.join(' AND ')}
      ORDER BY carer_last_name ASC, carer_first_name ASC, employee_id ASC,
               visit_date ASC, week_label ASC, start_time ASC`,
    params
  );

  return { period, rows, employeeIds: ids };
}

async function exportPdf({ rotaPeriodId, employeeIds } = {}) {
  const { rotaExportPdfBuffer, groupRowsByStaff } = require('./rota-export-pdf');
  const { buildZipBuffer } = require('../../utils/zip');
  const { period, rows, employeeIds: ids } = await listForExport({
    rotaPeriodId,
    employeeIds,
  });

  // Resolve staff display names for PDF header + download filename
  let staffNames = [];
  const nameByEmployeeId = new Map();
  if (ids.length) {
    const [emps] = await pool.query(
      `SELECT employee_id, first_name, last_name
         FROM employees
        WHERE employee_id IN (?)`,
      [ids]
    );
    for (const e of emps || []) {
      const label =
        `${e.first_name || ''} ${e.last_name || ''}`.trim() || e.employee_id;
      nameByEmployeeId.set(String(e.employee_id), label);
    }
    staffNames = ids.map((id) => {
      const sid = String(id);
      if (nameByEmployeeId.has(sid)) return nameByEmployeeId.get(sid);
      const row = rows.find((r) => String(r.employee_id) === sid);
      if (row) {
        const label =
          `${row.carer_first_name || ''} ${row.carer_last_name || ''}`.trim() ||
          row.carer_name ||
          sid;
        nameByEmployeeId.set(sid, label);
        return label;
      }
      return sid;
    });
  } else {
    // All staff in period — resolve names from employees table for known IDs
    const uniqIds = [
      ...new Set(
        (rows || [])
          .map((r) => (r.employee_id != null ? String(r.employee_id).trim() : ''))
          .filter(Boolean)
      ),
    ];
    if (uniqIds.length) {
      const [emps] = await pool.query(
        `SELECT employee_id, first_name, last_name
           FROM employees
          WHERE employee_id IN (?)`,
        [uniqIds]
      );
      for (const e of emps || []) {
        nameByEmployeeId.set(
          String(e.employee_id),
          `${e.first_name || ''} ${e.last_name || ''}`.trim() || e.employee_id
        );
      }
    }
    for (const r of rows || []) {
      const sid = r.employee_id != null ? String(r.employee_id) : '';
      if (!sid || nameByEmployeeId.has(sid)) continue;
      nameByEmployeeId.set(
        sid,
        `${r.carer_first_name || ''} ${r.carer_last_name || ''}`.trim() ||
          r.carer_name ||
          sid
      );
    }
    staffNames = [...nameByEmployeeId.values()];
  }

  const safe = (s) =>
    String(s || '')
      .replace(/[^\w.\-]+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');

  const periodPart = safe(period.name || `Period_${period.id}`) || 'Period';
  const groups = groupRowsByStaff(rows || [], nameByEmployeeId);

  // One employee → single PDF. Multiple → ZIP of individual PDFs.
  if (groups.length <= 1) {
    const g = groups[0];
    const buffer = await rotaExportPdfBuffer({
      period,
      rows: g ? g.rows : rows,
      staffNames: g ? [g.staffName] : staffNames,
      nameByEmployeeId,
    });
    const staffPart = safe(g?.staffName || staffNames[0] || 'Rota') || 'Rota';
    const filename = `${periodPart}_${staffPart}.pdf`.slice(0, 180);
    return {
      buffer,
      filename,
      contentType: 'application/pdf',
      period,
      rowCount: rows.length,
      staffNames,
      fileCount: 1,
    };
  }

  const files = [];
  const usedNames = new Map();
  for (const g of groups) {
    const pdf = await rotaExportPdfBuffer({
      period,
      rows: g.rows,
      staffNames: [g.staffName],
      nameByEmployeeId,
    });
    let base = safe(g.staffName) || safe(g.key) || 'Staff';
    const n = (usedNames.get(base) || 0) + 1;
    usedNames.set(base, n);
    if (n > 1) base = `${base}_${n}`;
    files.push({
      name: `${periodPart}_${base}.pdf`.slice(0, 160),
      content: pdf,
    });
  }

  const folder = `${periodPart}_Individual_Rotas`;
  const buffer = await buildZipBuffer(files, folder);
  return {
    buffer,
    filename: `${folder}.zip`.slice(0, 180),
    contentType: 'application/zip',
    period,
    rowCount: rows.length,
    staffNames,
    fileCount: files.length,
  };
}

module.exports = {
  list,
  stats,
  listPeriods,
  listForCarer,
  listPeriodsForCarer,
  resolveCurrentPeriodForCarer,
  listForExport,
  exportPdf,
  getById,
  setStatus,
  create,
  update,
  remove,
  removeMany,
};
