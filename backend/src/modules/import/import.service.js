const path = require('path');
const XLSX = require('xlsx');
const mammoth = require('mammoth');
const pool = require('../../config/db');
const employeesService = require('../employees/employees.service');

const EXT_TO_TYPE = {
  '.xlsx': 'xlsx',
  '.xls': 'xls',
  '.csv': 'csv',
  '.docx': 'docx',
  '.pdf': 'pdf',
};

const SPREADSHEET_TYPES = ['xlsx', 'xls', 'csv'];

function detectFileType(filename) {
  return EXT_TO_TYPE[path.extname(filename || '').toLowerCase()] || null;
}

function toNumberOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

function coerceDate(v) {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    // Use LOCAL parts: xlsx cellDates builds the Date in local time, so local
    // getters recover the calendar date the spreadsheet actually shows
    // (avoids a UTC off-by-one).
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(v).trim();
}

// Extract HH:MM:SS from Excel times (Date on the 1899 epoch), ISO strings,
// "07:00" style text, or an Excel day-fraction number.
function coerceTime(v) {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const h = String(v.getHours()).padStart(2, '0');
    const mi = String(v.getMinutes()).padStart(2, '0');
    const se = String(v.getSeconds()).padStart(2, '0');
    return `${h}:${mi}:${se}`;
  }
  const s = String(v).trim();
  const iso = s.match(/T(\d{2}:\d{2}:\d{2})/);
  if (iso) return iso[1];
  const hm = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (hm) return `${hm[1].padStart(2, '0')}:${hm[2]}:${hm[3] || '00'}`;
  const num = Number(s);
  if (!Number.isNaN(num) && num >= 0 && num < 1) {
    const total = Math.round(num * 86400);
    const h = String(Math.floor(total / 3600)).padStart(2, '0');
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
    const sec = String(total % 60).padStart(2, '0');
    return `${h}:${m}:${sec}`;
  }
  return null;
}

// Visit duration (minutes + hours) from "HH:MM[:SS]" start/end. Handles
// overnight shifts by wrapping past midnight.
function durationFromTimes(start, end) {
  if (!start || !end) return null;
  const toMin = (t) => {
    const [h, m] = String(t).split(':').map(Number);
    if (Number.isNaN(h)) return null;
    return h * 60 + (m || 0);
  };
  const s = toMin(start);
  const e = toMin(end);
  if (s == null || e == null) return null;
  let mins = e - s;
  if (mins < 0) mins += 1440;
  return { minutes: mins, hours: Math.round((mins / 60) * 100) / 100 };
}

// Resolve a field from the mapped row: explicit mapped keys win, otherwise
// auto-detect by header keyword. `excludeClient` skips client-named columns
// so e.g. a Date lookup never grabs a client column.
function getField(mapped, explicitKeys, headerIncludes, excludeClient = true) {
  for (const k of explicitKeys) {
    const v = mapped[k];
    if (v != null && String(v).trim() !== '') return v;
  }
  for (const key of Object.keys(mapped)) {
    const kk = key.toLowerCase();
    if (excludeClient && NAME_EXCLUDE.some((p) => kk.includes(p))) continue;
    if (headerIncludes.some((p) => kk.includes(p))) {
      const v = mapped[key];
      if (v != null && String(v).trim() !== '') return v;
    }
  }
  return null;
}

// Find a value whose header contains ALL of the given substrings.
function pickByHeader(mapped, mustInclude) {
  for (const key of Object.keys(mapped)) {
    const kk = key.toLowerCase();
    if (mustInclude.every((p) => kk.includes(p))) {
      const v = mapped[key];
      if (v != null && String(v).trim() !== '') return String(v).trim();
    }
  }
  return '';
}

// Resolve the client's first/last name (the care recipient), never the carer.
function resolveClientName(mapped) {
  let first =
    String(mapped.client_first_name ?? mapped.client_forename ?? '').trim() ||
    pickByHeader(mapped, ['client', 'fore']) ||
    pickByHeader(mapped, ['client', 'first']);
  let last =
    String(mapped.client_last_name ?? mapped.client_surname ?? '').trim() ||
    pickByHeader(mapped, ['client', 'sur']) ||
    pickByHeader(mapped, ['client', 'last']);
  const full =
    String(mapped.client_name ?? '').trim() ||
    pickByHeader(mapped, ['client', 'name']) ||
    pickByHeader(mapped, ['patient']) ||
    pickByHeader(mapped, ['service user']) ||
    pickByHeader(mapped, ['resident']);

  if (!first && full) {
    const parts = full.split(/\s+/);
    first = parts.shift() || '';
    if (!last) last = parts.join(' ');
  }
  if (!first && !last) return null;
  return { first: first || 'Unknown', last: last || '-' };
}

function applyMapping(rawRow, mapping) {
  const out = {};
  for (const [sourceCol, field] of Object.entries(mapping || {})) {
    if (field) out[field] = rawRow[sourceCol];
  }
  return out;
}

// Care rosters often list both the staff member and the person they care for.
// We must never treat the care recipient as the employee.
const NAME_EXCLUDE = ['client', 'patient', 'service user', 'service-user', 'customer', 'resident'];

// Find the first value in `mapped` whose header matches any include keyword
// (and no exclude keyword). Lets us auto-detect name columns even when the
// user mapped them under their original sheet names.
function valueByHeader(mapped, includes) {
  for (const key of Object.keys(mapped)) {
    const k = key.toLowerCase();
    if (NAME_EXCLUDE.some((p) => k.includes(p))) continue;
    if (includes.some((p) => k.includes(p))) {
      const v = mapped[key];
      if (v != null && String(v).trim() !== '') return String(v).trim();
    }
  }
  return '';
}

// Resolve first/last name for the employees table (both columns are NOT NULL).
// Tries explicit fields, then auto-detects by header, then splits a full name.
// Never returns null/empty values.
function resolveName(mapped) {
  let first =
    String(mapped.first_name ?? '').trim() ||
    valueByHeader(mapped, ['first name', 'first_name', 'forename', 'fore name', 'given']);
  let last =
    String(mapped.last_name ?? '').trim() ||
    valueByHeader(mapped, ['last name', 'last_name', 'surname', 'sur name', 'family']);
  const full =
    String(mapped.employee_name ?? mapped.name ?? '').trim() ||
    valueByHeader(mapped, ['carer', 'care worker', 'staff', 'employee', 'worker', 'full name', 'name']);

  if (!first && full) {
    const parts = full.split(/\s+/);
    first = parts.shift() || '';
    if (!last) last = parts.join(' ');
  }
  if (first && !last) {
    const parts = first.split(/\s+/);
    if (parts.length > 1) {
      first = parts.shift();
      last = parts.join(' ');
    }
  }

  if (!first) first = 'Unknown';
  if (!last) last = '-'; // placeholder: satisfies NOT NULL without faking a surname
  return { first, last };
}

// Best-effort display name (skips the '-'/Unknown placeholders).
function displayName(mapped) {
  if (mapped.employee_name) return String(mapped.employee_name);
  if (mapped.name) return String(mapped.name);
  const { first, last } = resolveName(mapped);
  const parts = [first, last].filter((p) => p && p !== 'Unknown' && p !== '-');
  return parts.length ? parts.join(' ') : null;
}

function clientDisplayName(mapped) {
  if (mapped.client_name) return String(mapped.client_name);
  const resolved = resolveClientName(mapped);
  if (!resolved) return null;
  const parts = [resolved.first, resolved.last].filter(
    (p) => p && p !== 'Unknown' && p !== '-'
  );
  return parts.length ? parts.join(' ') : null;
}

// --- import_id generation: IMP-YYYY-NNNN -------------------------------
async function generateImportId(connection) {
  const year = new Date().getFullYear();
  const prefix = `IMP-${year}-`;
  const [rows] = await connection.query(
    `SELECT import_id FROM sheet_imports
      WHERE import_id LIKE ?
      ORDER BY import_id DESC
      LIMIT 1
      FOR UPDATE`,
    [`${prefix}%`]
  );
  let next = 1;
  if (rows.length) {
    const lastSeq = parseInt(rows[0].import_id.slice(prefix.length), 10);
    if (!Number.isNaN(lastSeq)) next = lastSeq + 1;
  }
  return `${prefix}${String(next).padStart(4, '0')}`;
}

// --- lookups ----------------------------------------------------------
async function findImport(idOrCode) {
  const numericId = Number.isNaN(Number(idOrCode)) ? -1 : Number(idOrCode);
  const [rows] = await pool.query(
    `SELECT * FROM sheet_imports WHERE id = ? OR import_id = ? LIMIT 1`,
    [numericId, idOrCode]
  );
  return rows[0] || null;
}

async function matchEmployee(connection, name) {
  if (!name) return null;
  const like = `%${String(name).trim()}%`;
  const [rows] = await connection.query(
    `SELECT employee_id
       FROM employees
      WHERE CONCAT_WS(' ', first_name, last_name) LIKE ?
         OR first_name LIKE ?
         OR last_name LIKE ?
      LIMIT 1`,
    [like, like, like]
  );
  return rows[0]?.employee_id || null;
}

// --- UPLOAD -----------------------------------------------------------
async function upload(file, userId) {
  const fileType = detectFileType(file.originalname);
  if (!fileType) {
    const err = new Error('Unsupported file type');
    err.statusCode = 400;
    throw err;
  }

  // Generate the IMP id + create the record (transaction for the lock).
  const connection = await pool.getConnection();
  let importId;
  let insertId;
  try {
    await connection.beginTransaction();
    importId = await generateImportId(connection);
    const [result] = await connection.query(
      `INSERT INTO sheet_imports
         (import_id, original_filename, stored_path, file_type, status, uploaded_by)
       VALUES (?, ?, ?, ?, 'pending', ?)`,
      [importId, file.originalname, file.path, fileType, userId || null]
    );
    insertId = result.insertId;
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  let sheets = [];
  let preview = [];

  if (SPREADSHEET_TYPES.includes(fileType)) {
    const workbook = XLSX.readFile(file.path, { cellDates: true });
    sheets = workbook.SheetNames;
    const firstSheet = workbook.Sheets[sheets[0]];
    const rows = XLSX.utils.sheet_to_json(firstSheet, { defval: null });
    preview = rows.slice(0, 5);
  } else if (fileType === 'docx') {
    const result = await mammoth.extractRawText({ path: file.path });
    const lines = (result.value || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    preview = lines.slice(0, 5).map((text, i) => ({ line: i + 1, text }));
  } else {
    // pdf: no parser wired up; metadata is stored, preview is empty.
    preview = [];
  }

  return {
    id: insertId,
    import_id: importId,
    filename: file.originalname,
    file_type: fileType,
    sheets,
    preview,
  };
}

// --- SELECT SHEET -----------------------------------------------------
async function selectSheet(idOrCode, sheetName) {
  const record = await findImport(idOrCode);
  if (!record) {
    const err = new Error('Import not found');
    err.statusCode = 404;
    throw err;
  }

  const workbook = XLSX.readFile(record.stored_path, { cellDates: true });
  const ws = workbook.Sheets[sheetName];
  if (!ws) {
    const err = new Error(`Sheet "${sheetName}" not found`);
    err.statusCode = 400;
    throw err;
  }

  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
  const headers = (aoa[0] || []).map((h) => (h == null ? '' : String(h)));
  const preview = aoa.slice(1, 11).map((arr) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = arr[idx] ?? null;
    });
    return obj;
  });

  await pool.query(
    `UPDATE sheet_imports SET sheet_name = ?, status = 'mapping' WHERE id = ?`,
    [sheetName, record.id]
  );

  return { headers, preview };
}

// --- MAP COLUMNS ------------------------------------------------------
async function saveMapping(idOrCode, mapping, module, assignEmployeeId) {
  const record = await findImport(idOrCode);
  if (!record) {
    const err = new Error('Import not found');
    err.statusCode = 404;
    throw err;
  }

  const sets = ['column_mapping = ?', "status = 'mapping'"];
  const params = [JSON.stringify(mapping || {})];
  if (module) {
    sets.push('module = ?');
    params.push(module);
  }
  // `undefined` = leave as-is; an explicit value (including '') updates it so
  // the carer can be cleared by re-saving the mapping with no selection.
  if (assignEmployeeId !== undefined) {
    sets.push('assign_employee_id = ?');
    params.push(assignEmployeeId || null);
  }

  await pool.query(
    `UPDATE sheet_imports SET ${sets.join(', ')} WHERE id = ?`,
    [...params, record.id]
  );
  return findImport(record.id);
}

// --- PROCESS HELPERS --------------------------------------------------

// Normalise free-text attendance status into the strict ENUM the column
// accepts. Anything unrecognised falls back to 'P' (Present).
function normalizeStatus(value) {
  if (value == null || value === '') return 'P';
  const s = String(value).trim().toUpperCase();
  const map = {
    P: 'P', PRESENT: 'P', YES: 'P', WORKED: 'P',
    A: 'A', ABSENT: 'A', NO: 'A',
    H: 'H', HOLIDAY: 'H', AL: 'H', LEAVE: 'H',
    SL: 'SL', SICK: 'SL', 'SICK LEAVE': 'SL',
    OFF: 'OFF', O: 'OFF', 'DAY OFF': 'OFF', REST: 'OFF',
  };
  return map[s] || 'P';
}

function nameKey(first, last) {
  return `${first} ${last}`.trim().toLowerCase().replace(/\s+/g, ' ');
}

// Preload all existing employees once so we can dedupe / link in-memory
// instead of querying per row (essential for large roster sheets).
async function buildEmployeeCache(connection) {
  const [rows] = await connection.query(
    `SELECT employee_id, first_name, last_name FROM employees`
  );
  const cache = new Map();
  for (const r of rows) {
    cache.set(nameKey(r.first_name, r.last_name), r.employee_id);
  }
  return cache;
}

// Parse a money/number value, tolerating currency symbols & thousands commas
// e.g. "£13.20", "1,250.50" -> 13.2 / 1250.5
function toMoneyOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isNaN(v) ? null : v;
  const cleaned = String(v).replace(/[^0-9.\-]/g, '');
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return null;
  const n = Number(cleaned);
  return Number.isNaN(n) ? null : n;
}

const trimOrNull = (v) =>
  v != null && String(v).trim() !== '' ? String(v).trim() : null;

// Resolve every employee field from a mapped row. Works whether the user
// mapped columns to system fields (email, role, …) OR kept the original sheet
// headers ("Email", "Job Role", …) — we fall back to header keyword matching.
function collectEmployeeFields(mapped) {
  return {
    email: trimOrNull(getField(mapped, ['email'], ['email', 'e-mail', 'mail'])),
    phone: trimOrNull(getField(mapped, ['phone'], ['phone', 'mobile', 'contact', 'tel'])),
    ni_number: trimOrNull(
      getField(mapped, ['ni_number'], ['ni number', 'ni_number', 'ni no', 'national insurance', 'nino'])
    ),
    role: trimOrNull(
      getField(mapped, ['role'], ['job role', 'job_role', 'role', 'position', 'designation', 'title'])
    ),
    department: trimOrNull(getField(mapped, ['department'], ['department', 'dept'])),
    start_date: coerceDate(
      getField(mapped, ['start_date'], ['start date', 'start_date', 'joined', 'join date', 'commence', 'date of join', 'doj'])
    ),
    hourly_rate: toMoneyOrNull(
      getField(mapped, ['hourly_rate'], ['hourly rate', 'hourly_rate', 'pay rate', 'wage', 'rate'])
    ),
    password: trimOrNull(getField(mapped, ['password'], ['login password', 'password', 'pwd'])),
  };
}

// Create a login for an employee if a password (and email) were provided and no
// login exists yet. Failures (e.g. duplicate email) never block the import.
async function maybeCreateLogin(connection, employeeId, first, last, f) {
  if (!f.password || !f.email || f.password.length < 6) return;
  // A login is identified by its email. If one already exists for this email we
  // leave it untouched (idempotent re-imports). We intentionally do NOT skip
  // just because the employee is already linked to some other account, so the
  // sheet email always becomes a usable login.
  const [[existing]] = await connection.query(
    `SELECT id FROM users WHERE email = ? LIMIT 1`,
    [f.email]
  );
  if (existing) return;
  try {
    await employeesService.createLoginTx(connection, {
      name: `${first} ${last}`.trim() || f.email,
      email: f.email,
      password: f.password,
      linkedEmployeeId: employeeId,
    });
  } catch (err) {
    // Keep the employee even if the login couldn't be created, but surface why
    // so import login failures are not silently lost.
    console.error(
      `[import] could not create login for ${f.email} (${employeeId}): ${err.message}`
    );
  }
}

// Update an existing employee with any fields supplied by the sheet (used when
// re-importing the Employees module so blank records get back-filled).
async function enrichEmployee(connection, employeeId, first, last, f) {
  const sets = [];
  const params = [];
  for (const col of ['email', 'phone', 'ni_number', 'role', 'department', 'start_date', 'hourly_rate']) {
    if (f[col] != null) {
      sets.push(`${col} = ?`);
      params.push(f[col]);
    }
  }
  if (sets.length) {
    params.push(employeeId);
    await connection.query(
      `UPDATE employees SET ${sets.join(', ')} WHERE employee_id = ?`,
      params
    );
  }
  await maybeCreateLogin(connection, employeeId, first, last, f);
}

// Resolve an employee for a mapped row: reuse an existing match, otherwise
// create one on the fly. Returns the employee_id (or null if no usable name).
// Pass { enrich: true } (Employees module) to also update an existing record.
async function findOrCreateEmployee(connection, cache, mapped, options = {}) {
  const enrich = options.enrich === true;
  const { first, last } = resolveName(mapped);
  // No real name available -> cannot link or create meaningfully.
  if (first === 'Unknown' && last === '-') return null;

  const key = nameKey(first, last);
  const f = collectEmployeeFields(mapped);

  if (cache.has(key)) {
    const existingId = cache.get(key);
    if (enrich) await enrichEmployee(connection, existingId, first, last, f);
    return existingId;
  }

  const employeeId = await employeesService.generateEmployeeId(connection);
  await connection.query(
    `INSERT INTO employees
       (employee_id, first_name, last_name, email, phone, ni_number,
        role, department, start_date, hourly_rate, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      employeeId,
      first,
      last,
      f.email,
      f.phone,
      f.ni_number,
      f.role,
      f.department,
      f.start_date,
      f.hourly_rate,
    ]
  );
  cache.set(key, employeeId);
  await maybeCreateLogin(connection, employeeId, first, last, f);
  return employeeId;
}

// --- CLIENTS ----------------------------------------------------------
async function generateClientId(connection) {
  const year = new Date().getFullYear();
  const prefix = `CLI-${year}-`;
  const [rows] = await connection.query(
    `SELECT client_id FROM clients
      WHERE client_id LIKE ?
      ORDER BY client_id DESC LIMIT 1 FOR UPDATE`,
    [`${prefix}%`]
  );
  let next = 1;
  if (rows.length) {
    const lastSeq = parseInt(rows[0].client_id.slice(prefix.length), 10);
    if (!Number.isNaN(lastSeq)) next = lastSeq + 1;
  }
  return `${prefix}${String(next).padStart(4, '0')}`;
}

async function buildClientCache(connection) {
  const [rows] = await connection.query(
    `SELECT client_id, first_name, last_name FROM clients`
  );
  const cache = new Map();
  for (const r of rows) {
    cache.set(nameKey(r.first_name, r.last_name), r.client_id);
  }
  return cache;
}

async function findOrCreateClient(connection, cache, mapped) {
  const resolved = resolveClientName(mapped);
  if (!resolved) return null;
  const { first, last } = resolved;

  const key = nameKey(first, last);
  if (cache.has(key)) return cache.get(key);

  const clientId = await generateClientId(connection);
  await connection.query(
    `INSERT INTO clients (client_id, first_name, last_name, is_active)
     VALUES (?, ?, ?, 1)`,
    [clientId, first, last]
  );
  cache.set(key, clientId);
  return clientId;
}

// --- PROCESS ----------------------------------------------------------
// Writes the row into its target table. Employee creation/dedupe is handled
// by the caller (findOrCreateEmployee), so this only receives a resolved id.
async function insertForModule(connection, moduleType, mapped, importId, employeeId, clientId, carerNameOverride = null) {
  if (moduleType === 'visits') {
    const startTime = coerceTime(getField(mapped, ['start_time', 'start'], ['start']));
    const endTime = coerceTime(getField(mapped, ['end_time', 'end'], ['end']));
    let minutesVal = toNumberOrNull(getField(mapped, ['minutes'], ['minute']));
    let hoursVal = toNumberOrNull(getField(mapped, ['hours'], ['hour']));
    // The actual visit duration comes from start/end times. Trust those over
    // any "hours" column in the sheet (which is often really minutes).
    const calc = durationFromTimes(startTime, endTime);
    if (calc) {
      minutesVal = calc.minutes;
      hoursVal = calc.hours;
    }
    await connection.query(
      `INSERT INTO care_visits
         (import_id, employee_id, carer_name, client_id, client_name,
          visit_date, week_label, start_time, end_time, minutes, hours)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        importId,
        employeeId,
        carerNameOverride || displayName(mapped),
        clientId,
        clientDisplayName(mapped),
        coerceDate(getField(mapped, ['date', 'visit_date'], ['date'])),
        getField(mapped, ['week', 'week_label'], ['week']),
        startTime,
        endTime,
        minutesVal,
        hoursVal,
      ]
    );
  } else if (moduleType === 'attendance') {
    // Upsert on (employee_id, date) so multiple shifts on the same day or a
    // re-import won't violate the UNIQUE key.
    await connection.query(
      `INSERT INTO attendance_records
         (import_id, employee_id, employee_name, date, day_of_week, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         import_id     = VALUES(import_id),
         employee_name = VALUES(employee_name),
         day_of_week   = VALUES(day_of_week),
         status        = VALUES(status),
         notes         = VALUES(notes)`,
      [
        importId,
        employeeId,
        displayName(mapped),
        coerceDate(mapped.date),
        mapped.day_of_week || null,
        normalizeStatus(mapped.status),
        mapped.notes || null,
      ]
    );
  } else if (moduleType === 'payroll') {
    await connection.query(
      `INSERT INTO payroll_records
         (import_id, employee_id, employee_name, period_start, period_end,
          total_hours, hourly_rate, gross_pay, travel_allowance, deductions,
          net_pay, tax_code, ni_number)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        importId,
        employeeId,
        displayName(mapped),
        coerceDate(mapped.period_start),
        coerceDate(mapped.period_end),
        toNumberOrNull(mapped.total_hours),
        toNumberOrNull(mapped.hourly_rate),
        toNumberOrNull(mapped.gross_pay),
        toNumberOrNull(mapped.travel_allowance) ?? 0,
        toNumberOrNull(mapped.deductions) ?? 0,
        toNumberOrNull(mapped.net_pay),
        mapped.tax_code || null,
        mapped.ni_number || null,
      ]
    );
  }
  // 'employees': already created/deduped via findOrCreateEmployee.
  // 'custom' (or unknown): no concrete target table; the row is still
  // recorded in import_rows (raw + mapped) for review.
}

async function process(idOrCode) {
  const record = await findImport(idOrCode);
  if (!record) {
    const err = new Error('Import not found');
    err.statusCode = 404;
    throw err;
  }
  if (!record.column_mapping) {
    const err = new Error('No column mapping saved for this import');
    err.statusCode = 400;
    throw err;
  }

  const mapping = JSON.parse(record.column_mapping);
  const moduleType = record.module || 'custom';

  // Rota imports may be pinned to one carer: every visit row is linked to them
  // (and stamped with their name) regardless of any carer column in the sheet.
  let assignedCarer = null;
  if (moduleType === 'visits' && record.assign_employee_id) {
    const [[emp]] = await pool.query(
      `SELECT employee_id, first_name, last_name
         FROM employees WHERE employee_id = ? LIMIT 1`,
      [record.assign_employee_id]
    );
    if (!emp) {
      const err = new Error('Assigned carer no longer exists');
      err.statusCode = 400;
      throw err;
    }
    assignedCarer = {
      id: emp.employee_id,
      name: `${emp.first_name ?? ''} ${emp.last_name ?? ''}`.trim(),
    };
  }

  const workbook = XLSX.readFile(record.stored_path, { cellDates: true });
  const sheetName = record.sheet_name || workbook.SheetNames[0];
  const ws = workbook.Sheets[sheetName];
  if (!ws) {
    const err = new Error('Selected sheet not found in file');
    err.statusCode = 400;
    throw err;
  }

  const rows = XLSX.utils.sheet_to_json(ws, { defval: null });

  let imported = 0;
  let failed = 0;
  let employeesCreated = 0;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Allow re-processing by clearing prior rows for this import.
    await connection.query(`DELETE FROM import_rows WHERE import_id = ?`, [
      record.id,
    ]);
    await connection.query(
      `DELETE FROM attendance_records WHERE import_id = ?`,
      [record.id]
    );
    await connection.query(`DELETE FROM payroll_records WHERE import_id = ?`, [
      record.id,
    ]);
    await connection.query(`DELETE FROM care_visits WHERE import_id = ?`, [
      record.id,
    ]);

    // In-memory indexes for dedupe + auto-create across the whole file.
    const employeeCache = await buildEmployeeCache(connection);
    const clientCache = await buildClientCache(connection);
    const employeesBefore = employeeCache.size;

    for (let i = 0; i < rows.length; i++) {
      const rawRow = rows[i];
      const mapped = applyMapping(rawRow, mapping);
      let status = 'success';
      let errorMessage = null;
      let employeeId = null;
      let clientId = null;

      try {
        if (moduleType === 'custom') {
          // Don't manufacture employees from arbitrary custom rows; just link
          // if an existing employee clearly matches.
          employeeId = await matchEmployee(
            connection,
            mapped.employee_name || mapped.name || null
          );
        } else if (moduleType === 'visits' && assignedCarer) {
          // Pinned rota import: force every row onto the chosen carer.
          employeeId = assignedCarer.id;
          clientId = await findOrCreateClient(connection, clientCache, mapped);
        } else {
          // attendance / payroll / employees / visits: reuse or create the carer.
          employeeId = await findOrCreateEmployee(connection, employeeCache, mapped, {
            enrich: moduleType === 'employees',
          });
          // The Employees module's whole purpose is to create a person, so a
          // row that yields no employee is a real failure (not a silent skip).
          if (moduleType === 'employees' && !employeeId) {
            throw new Error(
              'No name found — map a column to Employee Name (or First name / Last name).'
            );
          }
          // Visits also link/create the client being cared for.
          if (moduleType === 'visits') {
            clientId = await findOrCreateClient(connection, clientCache, mapped);
          }
        }

        await insertForModule(
          connection,
          moduleType,
          mapped,
          record.id,
          employeeId,
          clientId,
          assignedCarer ? assignedCarer.name : null
        );
        imported += 1;
      } catch (rowErr) {
        status = 'failed';
        errorMessage = rowErr.message;
        failed += 1;
      }

      await connection.query(
        `INSERT INTO import_rows
           (import_id, \`row_number\`, raw_data, mapped_data, status, error_message, employee_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          record.id,
          i + 1,
          JSON.stringify(rawRow),
          JSON.stringify(mapped),
          status,
          errorMessage,
          employeeId,
        ]
      );
    }

    employeesCreated = employeeCache.size - employeesBefore;

    await connection.query(
      `UPDATE sheet_imports
          SET total_rows = ?, imported_rows = ?, failed_rows = ?, status = 'done'
        WHERE id = ?`,
      [rows.length, imported, failed, record.id]
    );

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    await pool.query(
      `UPDATE sheet_imports SET status = 'failed' WHERE id = ?`,
      [record.id]
    );
    throw err;
  } finally {
    connection.release();
  }

  const finalRecord = await findImport(record.id);
  return { ...finalRecord, employees_created: employeesCreated };
}

// --- LIST / DETAIL / ROWS / DELETE -----------------------------------
async function list() {
  const [rows] = await pool.query(
    `SELECT id, import_id, original_filename, file_type, module, sheet_name,
            total_rows, imported_rows, failed_rows, status, uploaded_by,
            created_at, updated_at
       FROM sheet_imports
      ORDER BY id DESC`
  );
  return rows;
}

async function detail(idOrCode) {
  const record = await findImport(idOrCode);
  if (!record) return null;

  const [stats] = await pool.query(
    `SELECT status, COUNT(*) AS count
       FROM import_rows
      WHERE import_id = ?
      GROUP BY status`,
    [record.id]
  );

  const rowStats = stats.reduce((acc, r) => {
    acc[r.status] = r.count;
    return acc;
  }, {});

  return { ...record, rowStats };
}

async function rows(idOrCode, { page = 1, status } = {}) {
  const record = await findImport(idOrCode);
  if (!record) return null;

  const pageNum = Math.max(1, Number(page) || 1);
  const pageSize = 25;
  const offset = (pageNum - 1) * pageSize;

  const where = [`import_id = ?`];
  const params = [record.id];
  if (status) {
    where.push(`status = ?`);
    params.push(status);
  }
  const whereSql = `WHERE ${where.join(' AND ')}`;

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM import_rows ${whereSql}`,
    params
  );
  const total = countRows[0].total;

  const [dataRows] = await pool.query(
    `SELECT id, \`row_number\`, raw_data, mapped_data, status, error_message, employee_id, created_at
       FROM import_rows
       ${whereSql}
      ORDER BY \`row_number\` ASC
      LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );

  const parsed = dataRows.map((r) => ({
    ...r,
    raw_data: safeParse(r.raw_data),
    mapped_data: safeParse(r.mapped_data),
  }));

  return {
    rows: parsed,
    page: pageNum,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
  };
}

function safeParse(value) {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

async function remove(idOrCode) {
  const record = await findImport(idOrCode);
  if (!record) return false;
  // import_rows are removed via ON DELETE CASCADE.
  const [result] = await pool.query(`DELETE FROM sheet_imports WHERE id = ?`, [
    record.id,
  ]);
  return result.affectedRows > 0;
}

module.exports = {
  detectFileType,
  generateImportId,
  upload,
  selectSheet,
  saveMapping,
  process,
  list,
  detail,
  rows,
  remove,
};
