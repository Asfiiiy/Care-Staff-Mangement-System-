const pool = require('../../config/db');
const {
  resolvePrivateClient,
  relinkAllPrivateVisits,
} = require('../private-clients/private-client-visit-match');

const COLUMNS = `id, import_id, private_client_id, sheet_client_id, employee_id,
  carer_first_name, carer_last_name, carer_name,
  client_first_name, client_last_name, client_name,
  visit_date, planned_start_time, planned_end_time,
  actual_start_time, actual_end_time, start_time, end_time,
  minutes, hours, confirmed, cancelled, status, is_active,
  created_at, updated_at`;

function trimOrNull(v) {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function toYmd(v) {
  if (!v) return null;
  if (v instanceof Date) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(v).slice(0, 10);
}

async function findAll({
  search,
  from,
  to,
  privateClientId,
  page = 1,
  pageSize = 50,
} = {}) {
  const where = ['is_active = 1'];
  const params = [];

  if (search) {
    where.push(
      `(sheet_client_id LIKE ? OR private_client_id LIKE ?
        OR carer_name LIKE ? OR carer_first_name LIKE ? OR carer_last_name LIKE ?
        OR client_name LIKE ? OR client_first_name LIKE ? OR client_last_name LIKE ?)`
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like, like, like, like);
  }
  if (from) {
    where.push('visit_date >= ?');
    params.push(from);
  }
  if (to) {
    where.push('visit_date <= ?');
    params.push(to);
  }
  if (privateClientId) {
    where.push('private_client_id = ?');
    params.push(privateClientId);
  }

  const limit =
    String(pageSize).toLowerCase() === 'all'
      ? 10000
      : Math.min(Math.max(Number(pageSize) || 50, 1), 10000);
  const currentPage = Math.max(Number(page) || 1, 1);
  const offset = (currentPage - 1) * limit;
  const sql = `WHERE ${where.join(' AND ')}`;

  const [[counts]] = await pool.query(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(
              CASE
                WHEN minutes IS NOT NULL AND minutes > 0 THEN minutes / 60
                WHEN hours IS NOT NULL AND hours > 0 THEN hours
                ELSE 0
              END
            ), 0) AS totalHours,
            COALESCE(SUM(
              CASE
                WHEN minutes IS NOT NULL AND minutes > 0 THEN minutes
                WHEN hours IS NOT NULL AND hours > 0 THEN ROUND(hours * 60)
                ELSE 0
              END
            ), 0) AS totalMinutes
       FROM private_care_visits ${sql}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT ${COLUMNS} FROM private_care_visits ${sql}
      ORDER BY visit_date ASC, start_time ASC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    rows,
    page: currentPage,
    pageSize: limit,
    total: counts.total,
    totalHours: Number(counts.totalHours) || 0,
    totalMinutes: Number(counts.totalMinutes) || 0,
    totalPages: Math.max(Math.ceil(counts.total / limit), 1),
  };
}

async function remove(id) {
  const [res] = await pool.query(
    `UPDATE private_care_visits SET is_active = 0 WHERE id = ?`,
    [id]
  );
  return res.affectedRows > 0;
}

async function removeMany(ids) {
  if (!Array.isArray(ids) || !ids.length) return 0;
  const [res] = await pool.query(
    `UPDATE private_care_visits SET is_active = 0 WHERE id IN (?)`,
    [ids]
  );
  return res.affectedRows;
}

async function findById(id) {
  const [[row]] = await pool.query(
    `SELECT ${COLUMNS} FROM private_care_visits WHERE id = ? LIMIT 1`,
    [id]
  );
  return row || null;
}

function toTimeOrNull(v) {
  if (v == null || v === '') return null;
  const s = String(v).trim();
  if (!s) return null;
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(s)) {
    const parts = s.split(':');
    return `${parts[0].padStart(2, '0')}:${parts[1]}:${parts[2] || '00'}`;
  }
  return s.slice(0, 8);
}

async function update(id, data) {
  const existing = await findById(id);
  if (!existing || !existing.is_active) return null;

  const sheetClientId =
    data.sheet_client_id !== undefined
      ? trimOrNull(data.sheet_client_id)
      : existing.sheet_client_id;
  const carerFirst =
    data.carer_first_name !== undefined
      ? trimOrNull(data.carer_first_name)
      : existing.carer_first_name;
  const carerLast =
    data.carer_last_name !== undefined
      ? trimOrNull(data.carer_last_name)
      : existing.carer_last_name;
  const clientFirst =
    data.client_first_name !== undefined
      ? trimOrNull(data.client_first_name)
      : existing.client_first_name;
  const clientLast =
    data.client_last_name !== undefined
      ? trimOrNull(data.client_last_name)
      : existing.client_last_name;

  const visitDate =
    data.visit_date !== undefined ? toYmd(data.visit_date) : toYmd(existing.visit_date);
  const plannedStart =
    data.planned_start_time !== undefined
      ? toTimeOrNull(data.planned_start_time)
      : existing.planned_start_time;
  const plannedEnd =
    data.planned_end_time !== undefined
      ? toTimeOrNull(data.planned_end_time)
      : existing.planned_end_time;
  const actualStart =
    data.actual_start_time !== undefined
      ? toTimeOrNull(data.actual_start_time)
      : existing.actual_start_time;
  const actualEnd =
    data.actual_end_time !== undefined
      ? toTimeOrNull(data.actual_end_time)
      : existing.actual_end_time;

  let minutes =
    data.minutes !== undefined && data.minutes !== ''
      ? Number(data.minutes)
      : existing.minutes;
  let hours =
    data.hours !== undefined && data.hours !== '' ? Number(data.hours) : existing.hours;
  if (Number.isNaN(minutes)) minutes = null;
  if (Number.isNaN(hours)) hours = null;

  const actualMissing =
    !actualStart ||
    !actualEnd ||
    (String(actualStart).slice(0, 8) === '00:00:00' &&
      String(actualEnd).slice(0, 8) === '00:00:00');

  if (actualMissing) {
    // Blank Actual start/end → zero billable time
    minutes = 0;
    hours = 0;
  } else {
    if ((hours == null || hours === 0) && minutes != null && minutes > 0) {
      hours = Math.round((minutes / 60) * 10000) / 10000;
    }
    if ((minutes == null || minutes === 0) && hours != null && hours > 0) {
      minutes = Math.round(hours * 60);
    }
  }

  const confirmed =
    data.confirmed !== undefined
      ? data.confirmed === true || data.confirmed === 1 || data.confirmed === '1' || data.confirmed === 'Yes'
        ? 1
        : 0
      : existing.confirmed
        ? 1
        : 0;
  const cancelled =
    data.cancelled !== undefined
      ? data.cancelled === true || data.cancelled === 1 || data.cancelled === '1' || data.cancelled === 'Yes'
        ? 1
        : 0
      : existing.cancelled
        ? 1
        : 0;

  let status = existing.status || 'scheduled';
  if (cancelled) status = 'cancelled';
  else if (confirmed) status = 'completed';
  else status = 'scheduled';

  const startTime = actualStart || plannedStart;
  const endTime = actualEnd || plannedEnd;
  const carerName = [carerFirst, carerLast].filter(Boolean).join(' ') || null;
  const clientName = [clientFirst, clientLast].filter(Boolean).join(' ') || null;

  let privateClientId = existing.private_client_id;
  if (
    data.sheet_client_id !== undefined ||
    data.client_first_name !== undefined ||
    data.client_last_name !== undefined
  ) {
    const connection = await pool.getConnection();
    try {
      privateClientId = await resolvePrivateClient(connection, {
        sheetClientId,
        firstName: clientFirst,
        lastName: clientLast,
      });
    } finally {
      connection.release();
    }
  }

  await pool.query(
    `UPDATE private_care_visits SET
       private_client_id = ?, sheet_client_id = ?,
       carer_first_name = ?, carer_last_name = ?, carer_name = ?,
       client_first_name = ?, client_last_name = ?, client_name = ?,
       visit_date = ?, planned_start_time = ?, planned_end_time = ?,
       actual_start_time = ?, actual_end_time = ?, start_time = ?, end_time = ?,
       minutes = ?, hours = ?, confirmed = ?, cancelled = ?, status = ?
     WHERE id = ?`,
    [
      privateClientId,
      sheetClientId,
      carerFirst,
      carerLast,
      carerName,
      clientFirst,
      clientLast,
      clientName,
      visitDate,
      plannedStart,
      plannedEnd,
      actualStart,
      actualEnd,
      startTime,
      endTime,
      minutes,
      hours,
      confirmed,
      cancelled,
      status,
      id,
    ]
  );
  return findById(id);
}

/** Soft-delete all active visits matching filters (or all if no filters). */
async function removeByFilter({ search, from, to, privateClientId } = {}) {
  const where = ['is_active = 1'];
  const params = [];
  if (search) {
    where.push(
      `(sheet_client_id LIKE ? OR private_client_id LIKE ?
        OR carer_name LIKE ? OR carer_first_name LIKE ? OR carer_last_name LIKE ?
        OR client_name LIKE ? OR client_first_name LIKE ? OR client_last_name LIKE ?)`
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like, like, like, like);
  }
  if (from) {
    where.push('visit_date >= ?');
    params.push(from);
  }
  if (to) {
    where.push('visit_date <= ?');
    params.push(to);
  }
  if (privateClientId) {
    where.push('private_client_id = ?');
    params.push(privateClientId);
  }
  const [res] = await pool.query(
    `UPDATE private_care_visits SET is_active = 0 WHERE ${where.join(' AND ')}`,
    params
  );
  return res.affectedRows;
}

async function matchEmployeeId(connection, firstName, lastName) {
  const first = trimOrNull(firstName);
  const last = trimOrNull(lastName);
  if (!first) return null;
  const [[emp]] = await connection.query(
    `SELECT employee_id FROM employees
      WHERE is_active = 1
        AND LOWER(TRIM(first_name)) = LOWER(?)
        AND (last_name IS NULL OR last_name = '' OR LOWER(TRIM(last_name)) = LOWER(?))
      LIMIT 1`,
    [first, last || '']
  );
  return emp?.employee_id || null;
}

function truthyFlag(v) {
  if (v == null || v === '') return 0;
  const s = String(v).trim().toLowerCase();
  if (['1', 'y', 'yes', 'true', 'confirmed', 't'].includes(s)) return 1;
  if (['0', 'n', 'no', 'false', 'f'].includes(s)) return 0;
  return Number(v) ? 1 : 0;
}

/**
 * Pick a value by exact system key or exact sheet header (case / underscore insensitive).
 * Does NOT skip "client*" headers — P C Rota needs Client ID / Client forename / etc.
 */
function pickExact(mapped, ...aliases) {
  if (!mapped) return null;
  const entries = Object.entries(mapped);
  const norm = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/_/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  for (const alias of aliases) {
    if (mapped[alias] != null && String(mapped[alias]).trim() !== '') {
      return mapped[alias];
    }
    const want = norm(alias);
    for (const [key, val] of entries) {
      if (norm(key) === want && val != null && String(val).trim() !== '') {
        return val;
      }
    }
  }
  return null;
}

/**
 * Insert one P C Rota row from import mapping.
 * Sheet headers (exact): Client ID, Carer forename, Carer surname, Client forename,
 * Client surname, Date, Planned start time, Planned end time, Actual start time,
 * Actual end time, Minutes, Hour, Confirmed, Cancelled.
 */
async function insertFromImport(connection, importId, mapped, helpers) {
  const { coerceDate, coerceTime, durationFromTimes, toNumberOrNull } = helpers;

  const sheetClientId = trimOrNull(
    pickExact(mapped, 'client_id', 'Client ID', 'client id')
  );
  const carerFirst = trimOrNull(
    pickExact(
      mapped,
      'carer_forename',
      'carer_first_name',
      'Carer forename',
      'carer forename',
      'Carer first name'
    )
  );
  const carerLast = trimOrNull(
    pickExact(
      mapped,
      'carer_surname',
      'carer_last_name',
      'Carer surname',
      'carer surname',
      'Carer last name'
    )
  );
  const clientFirst = trimOrNull(
    pickExact(
      mapped,
      'client_forename',
      'client_first_name',
      'Client forename',
      'client forename',
      'Client first name'
    )
  );
  const clientLast = trimOrNull(
    pickExact(
      mapped,
      'client_surname',
      'client_last_name',
      'Client surname',
      'client surname',
      'Client last name',
      'Client second name'
    )
  );

  const visitDate = coerceDate(
    pickExact(mapped, 'date', 'visit_date', 'Date', 'Visit Date')
  );
  if (!visitDate) {
    const err = new Error('Date is required');
    err.statusCode = 400;
    throw err;
  }

  const plannedStart = coerceTime(
    pickExact(
      mapped,
      'planned_start_time',
      'Planned start time',
      'planned start time',
      'Planned Start Time'
    )
  );
  const plannedEnd = coerceTime(
    pickExact(
      mapped,
      'planned_end_time',
      'Planned end time',
      'planned end time',
      'Planned End Time'
    )
  );
  const actualStart = coerceTime(
    pickExact(
      mapped,
      'actual_start_time',
      'Actual start time',
      'actual start time',
      'Actual Start Time'
    )
  );
  const actualEnd = coerceTime(
    pickExact(
      mapped,
      'actual_end_time',
      'Actual end time',
      'actual end time',
      'Actual End Time'
    )
  );

  let startTime = actualStart || plannedStart;
  let endTime = actualEnd || plannedEnd;

  // Blank actual times (null or Excel midnight) mean no visit took place → zero billable time.
  const actualMissing =
    !actualStart ||
    !actualEnd ||
    (actualStart === '00:00:00' && actualEnd === '00:00:00');

  // Excel often stores blank actual times as midnight — treat 00:00/00:00 as missing.
  if (actualMissing && plannedStart && plannedEnd) {
    startTime = plannedStart;
    endTime = plannedEnd;
  }

  let minutesVal = toNumberOrNull(
    pickExact(mapped, 'minutes', 'Minutes', 'minute', 'Minute')
  );
  let hoursVal = toNumberOrNull(
    pickExact(mapped, 'hour', 'hours', 'Hour', 'Hours', 'call_time')
  );

  if (actualMissing) {
    // Dashes / blank Actual start & end → zero time (do not use planned duration for billing).
    minutesVal = 0;
    hoursVal = 0;
  } else if (startTime && endTime) {
    const calc = durationFromTimes(startTime, endTime);
    if (calc) {
      if (minutesVal == null) minutesVal = calc.minutes;
      if (hoursVal == null) hoursVal = calc.hours;
    }
  }

  // Sheet often has Hour = 0 while Minutes is correct (e.g. 45). Keep them in sync.
  if (!actualMissing) {
    if ((hoursVal == null || hoursVal === 0) && minutesVal != null && minutesVal > 0) {
      hoursVal = Math.round((minutesVal / 60) * 10000) / 10000;
    }
    if ((minutesVal == null || minutesVal === 0) && hoursVal != null && hoursVal > 0) {
      minutesVal = Math.round(hoursVal * 60);
    }
  }

  const confirmed = truthyFlag(
    pickExact(mapped, 'confirmed', 'Confirmed', 'confirm')
  );
  const cancelled = truthyFlag(
    pickExact(mapped, 'cancelled', 'canceled', 'Cancelled', 'Canceled', 'cancel')
  );

  let status = 'scheduled';
  if (cancelled) status = 'cancelled';
  else if (confirmed) status = 'completed';

  const privateClientId = await resolvePrivateClient(connection, {
    sheetClientId,
    firstName: clientFirst,
    lastName: clientLast,
  });
  const employeeId = await matchEmployeeId(connection, carerFirst, carerLast);

  const carerName = [carerFirst, carerLast].filter(Boolean).join(' ') || null;
  const clientName = [clientFirst, clientLast].filter(Boolean).join(' ') || null;

  await connection.query(
    `INSERT INTO private_care_visits
       (import_id, private_client_id, sheet_client_id, employee_id,
        carer_first_name, carer_last_name, carer_name,
        client_first_name, client_last_name, client_name,
        visit_date, planned_start_time, planned_end_time,
        actual_start_time, actual_end_time, start_time, end_time,
        minutes, hours, confirmed, cancelled, status, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      importId,
      privateClientId,
      sheetClientId,
      employeeId,
      carerFirst,
      carerLast,
      carerName,
      clientFirst,
      clientLast,
      clientName,
      visitDate,
      plannedStart,
      plannedEnd,
      actualStart === '00:00:00' && actualEnd === '00:00:00' ? null : actualStart,
      actualStart === '00:00:00' && actualEnd === '00:00:00' ? null : actualEnd,
      startTime,
      endTime,
      minutesVal,
      hoursVal,
      confirmed,
      cancelled,
      status,
    ]
  );
}

module.exports = {
  findAll,
  findById,
  update,
  remove,
  removeMany,
  removeByFilter,
  insertFromImport,
  resolvePrivateClient,
  relinkAllPrivateVisits,
  toYmd,
};
