const path = require('path');
const XLSX = require('xlsx');
const mammoth = require('mammoth');
const bcrypt = require('bcryptjs');
const pool = require('../../config/db');
const employeesService = require('../employees/employees.service');
const clientsService = require('../clients/clients.service');
const privateClientsService = require('../private-clients/private-clients.service');
const privateVisitsService = require('../private-visits/private-visits.service');
const payrollPeriodService = require('../payroll-period/payroll-period.service');
const rotaPeriodsService = require('../rota-periods/rota-periods.service');
const attendanceService = require('../attendance/attendance.service');
const { visitMatchKey, diffVisitFields } = require('../visits/visit-diff');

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
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return s;
}

/** Normalise any date value to YYYY-MM-DD (MySQL DATE objects use UTC midnight). */
function toYmd(v) {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const y = v.getUTCFullYear();
    const m = String(v.getUTCMonth() + 1).padStart(2, '0');
    const d = String(v.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return s.slice(0, 10);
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
    pickByHeader(mapped, ['client', 'first']) ||
    pickByHeader(mapped, ['client first']);
  let last =
    String(mapped.client_last_name ?? mapped.client_surname ?? '').trim() ||
    pickByHeader(mapped, ['client', 'sur']) ||
    pickByHeader(mapped, ['client', 'last']) ||
    pickByHeader(mapped, ['client', 'second']) ||
    pickByHeader(mapped, ['client second']);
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
    String(
      mapped.carer_forename ??
        mapped.carer_first_name ??
        mapped.first_name ??
        ''
    ).trim() ||
    valueByHeader(mapped, [
      'carer forename',
      'carer first',
      'carer_first',
      'first name',
      'first_name',
      'forename',
      'fore name',
      'given',
    ]);
  let last =
    String(
      mapped.carer_surname ??
        mapped.carer_last_name ??
        mapped.last_name ??
        ''
    ).trim() ||
    valueByHeader(mapped, [
      'carer surname',
      'carer second',
      'carer last',
      'carer_last',
      'second name',
      'last name',
      'last_name',
      'surname',
      'sur name',
      'family',
    ]);
  const full =
    String(mapped.employee ?? mapped.employee_name ?? mapped.name ?? '').trim() ||
    valueByHeader(mapped, [
      'carer',
      'care worker',
      'staff',
      'employee',
      'worker',
      'full name',
      'name',
    ]);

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
  const carerFirst = String(mapped.carer_first_name ?? '').trim();
  const carerLast = String(mapped.carer_last_name ?? '').trim();
  if (carerFirst || carerLast) {
    return [carerFirst, carerLast].filter(Boolean).join(' ');
  }
  if (mapped.employee_name) return String(mapped.employee_name);
  if (mapped.name) return String(mapped.name);
  const { first, last } = resolveName(mapped);
  const parts = [first, last].filter((p) => p && p !== 'Unknown' && p !== '-');
  return parts.length ? parts.join(' ') : null;
}

function clientDisplayName(mapped) {
  const clientFirst = String(mapped.client_first_name ?? '').trim();
  const clientLast = String(mapped.client_last_name ?? '').trim();
  if (clientFirst || clientLast) {
    return [clientFirst, clientLast].filter(Boolean).join(' ');
  }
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
async function saveMapping(idOrCode, mapping, module, assignEmployeeId, rotaPeriodId) {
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
  if (assignEmployeeId !== undefined) {
    sets.push('assign_employee_id = ?');
    params.push(assignEmployeeId || null);
  }
  if (rotaPeriodId !== undefined) {
    sets.push('rota_period_id = ?');
    params.push(rotaPeriodId || null);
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
// Cache keys: by employee_id, by name, and by login user_name / email.
async function buildEmployeeCache(connection) {
  const [rows] = await connection.query(
    `SELECT e.employee_id, e.first_name, e.last_name, e.email,
            (SELECT u.email FROM users u
              WHERE u.linked_employee_id = e.employee_id LIMIT 1) AS user_name
       FROM employees e`
  );
  const cache = new Map();
  for (const r of rows) {
    cache.set(`id:${String(r.employee_id).toLowerCase()}`, r.employee_id);
    cache.set(`name:${nameKey(r.first_name, r.last_name)}`, r.employee_id);
    if (r.user_name) {
      cache.set(`user:${String(r.user_name).toLowerCase()}`, r.employee_id);
    }
    if (r.email) {
      cache.set(`user:${String(r.email).toLowerCase()}`, r.employee_id);
    }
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
// mapped columns to system fields OR kept the original sheet headers.
function collectEmployeeFields(mapped) {
  const userName = trimOrNull(
    getField(
      mapped,
      ['user_name', 'email'],
      ['user name', 'username', 'user_name', 'login', 'login name', 'email', 'e-mail']
    )
  );
  return {
    employee_id: trimOrNull(
      getField(
        mapped,
        ['employee_id'],
        ['employee id', 'employee_id', 'emp id', 'emp_id', 'staff id', 'staff_id']
      )
    ),
    employee_no: trimOrNull(
      getField(
        mapped,
        ['employee_no'],
        ['employee no', 'employee no.', 'employee_no', 'emp no', 'staff no']
      )
    ),
    ni_number: trimOrNull(
      getField(
        mapped,
        ['ni_number'],
        [
          'national insurance no.',
          'national insurance no',
          'national insurance number',
          'ni number',
          'ni no',
          'nino',
        ]
      )
    ),
    ni_table: trimOrNull(
      getField(mapped, ['ni_table'], ['ni table', 'ni_table', 'ni category', 'ni letter'])
    ),
    address: trimOrNull(
      getField(mapped, ['address'], ['address', 'home address', 'postal address'])
    ),
    user_name: userName,
    // Keep email alias so older login helpers still work (User Name stored as login id).
    email: userName,
    role: trimOrNull(
      getField(mapped, ['role'], ['job role', 'job_role', 'role', 'position', 'designation', 'title'])
    ),
    hourly_rate: toMoneyOrNull(
      getField(mapped, ['hourly_rate'], ['hourly rate', 'hourly_rate', 'pay rate', 'wage', 'rate'])
    ),
    password: trimOrNull(getField(mapped, ['password'], ['login password', 'password', 'pwd'])),
  };
}

// Create a login for an employee if a password (and user name) were provided and no
// login exists yet. Failures (e.g. duplicate user name) never block the import.
async function maybeCreateLogin(connection, employeeId, first, last, f) {
  if (!f.password || !f.user_name || f.password.length < 6) return;
  const [[existing]] = await connection.query(
    `SELECT id FROM users WHERE email = ? LIMIT 1`,
    [f.user_name]
  );
  if (existing) return;
  try {
    await employeesService.createLoginTx(connection, {
      name: `${first} ${last}`.trim() || f.user_name,
      email: f.user_name,
      password: f.password,
      linkedEmployeeId: employeeId,
    });
  } catch (err) {
    console.error(
      `[import] could not create login for ${f.user_name} (${employeeId}): ${err.message}`
    );
  }
}

// Update an existing employee with any fields supplied by the sheet (used when
// re-importing the Employees module so blank records get back-filled).
async function enrichEmployee(connection, employeeId, first, last, f) {
  const sets = [];
  const params = [];
  if (first && first !== 'Unknown') {
    sets.push('first_name = ?');
    params.push(first);
  }
  if (last && last !== '-') {
    sets.push('last_name = ?');
    params.push(last);
  }
  if (f.user_name != null) {
    sets.push('email = ?');
    params.push(f.user_name);
  }
  for (const col of ['employee_no', 'ni_number', 'ni_table', 'address', 'role', 'hourly_rate']) {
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
  // Sync login user name / password when provided.
  if (f.user_name || f.password) {
    const [[login]] = await connection.query(
      `SELECT id FROM users WHERE linked_employee_id = ? LIMIT 1`,
      [employeeId]
    );
    if (login) {
      if (f.user_name) {
        await connection
          .query(`UPDATE users SET email = ?, name = ? WHERE id = ?`, [
            f.user_name,
            `${first} ${last}`.trim() || f.user_name,
            login.id,
          ])
          .catch(() => {});
      }
      if (f.password && f.password.length >= 6) {
        const hash = await bcrypt.hash(
          f.password,
          Number(process.env.BCRYPT_SALT_ROUNDS) || 10
        );
        await connection.query(`UPDATE users SET password_hash = ?, login_password = ? WHERE id = ?`, [
          hash,
          f.password,
          login.id,
        ]);
      }
    } else {
      await maybeCreateLogin(connection, employeeId, first, last, f);
    }
  }
}

// Resolve an employee for a mapped row: reuse an existing match, otherwise
// create one on the fly. Returns the employee_id (or null if no usable name).
// Pass { enrich: true } (Employees module) to also update an existing record.
async function findOrCreateEmployee(connection, cache, mapped, options = {}) {
  const enrich = options.enrich === true;
  const { first, last } = resolveName(mapped);
  const f = collectEmployeeFields(mapped);

  // Prefer explicit Employee ID from the sheet when present.
  if (f.employee_id) {
    const idKey = `id:${f.employee_id.toLowerCase()}`;
    if (cache.has(idKey)) {
      const existingId = cache.get(idKey);
      if (enrich) await enrichEmployee(connection, existingId, first, last, f);
      return existingId;
    }
    // Insert with the provided Employee ID (if unused in DB).
    const [[dup]] = await connection.query(
      `SELECT employee_id FROM employees WHERE employee_id = ? LIMIT 1`,
      [f.employee_id]
    );
    if (dup) {
      cache.set(idKey, dup.employee_id);
      if (enrich) await enrichEmployee(connection, dup.employee_id, first, last, f);
      return dup.employee_id;
    }

    if (first === 'Unknown' && last === '-') {
      // Still allow create when we have an ID + other fields.
    }

    await connection.query(
      `INSERT INTO employees
         (employee_id, employee_no, first_name, last_name, email,
          ni_number, ni_table, address, role, hourly_rate, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        f.employee_id,
        f.employee_no,
        first === 'Unknown' ? (f.user_name || f.employee_id) : first,
        last === '-' ? '-' : last,
        f.user_name,
        f.ni_number,
        f.ni_table,
        f.address,
        f.role,
        f.hourly_rate,
      ]
    );
    const displayFirst = first === 'Unknown' ? (f.user_name || f.employee_id) : first;
    const displayLast = last === '-' ? '-' : last;
    cache.set(idKey, f.employee_id);
    cache.set(`name:${nameKey(displayFirst, displayLast)}`, f.employee_id);
    if (f.user_name) cache.set(`user:${f.user_name.toLowerCase()}`, f.employee_id);
    await maybeCreateLogin(connection, f.employee_id, displayFirst, displayLast, f);
    return f.employee_id;
  }

  // Match by user name next.
  if (f.user_name) {
    const userKey = `user:${f.user_name.toLowerCase()}`;
    if (cache.has(userKey)) {
      const existingId = cache.get(userKey);
      if (enrich) await enrichEmployee(connection, existingId, first, last, f);
      return existingId;
    }
  }

  // No real name available -> cannot link or create meaningfully (unless user_name alone).
  if (first === 'Unknown' && last === '-' && !f.user_name) return null;

  const key = `name:${nameKey(first, last)}`;

  if (cache.has(key)) {
    const existingId = cache.get(key);
    if (enrich) await enrichEmployee(connection, existingId, first, last, f);
    return existingId;
  }

  const employeeId = await employeesService.generateEmployeeId(connection);
  await connection.query(
    `INSERT INTO employees
       (employee_id, employee_no, first_name, last_name, email,
        ni_number, ni_table, address, role, hourly_rate, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      employeeId,
      f.employee_no,
      first,
      last,
      f.user_name,
      f.ni_number,
      f.ni_table,
      f.address,
      f.role,
      f.hourly_rate,
    ]
  );
  cache.set(key, employeeId);
  cache.set(`id:${employeeId.toLowerCase()}`, employeeId);
  if (f.user_name) cache.set(`user:${f.user_name.toLowerCase()}`, employeeId);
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
    `SELECT client_id, first_name, last_name FROM clients WHERE is_active = 1`
  );
  const cache = new Map();
  for (const r of rows) {
    const key = nameKey(r.first_name, r.last_name);
    if (!key || key === 'unknown -') continue;
    if (cache.has(key) && cache.get(key) !== r.client_id) {
      // Same name on multiple client records — prefer billing LCA id over auto CLI id.
      const a = cache.get(key);
      const b = r.client_id;
      const pick = (id) => (String(id).startsWith('LCA') ? 0 : 1);
      cache.set(key, pick(a) <= pick(b) ? a : b);
    } else {
      cache.set(key, r.client_id);
    }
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
async function insertForModule(
  connection,
  moduleType,
  mapped,
  importId,
  employeeId,
  clientId,
  rotaContext = null
) {
  if (moduleType === 'visits') {
    const carer = resolveName(mapped);
    const client = resolveClientName(mapped);
    const carerFirst =
      carer.first !== 'Unknown' ? carer.first : trimOrNull(mapped.carer_first_name);
    const carerLast = carer.last !== '-' ? carer.last : trimOrNull(mapped.carer_last_name);
    const clientFirst = client && client.first !== 'Unknown' ? client.first : null;
    const clientLast = client && client.last !== '-' ? client.last : null;
    const carerFull =
      displayName(mapped) ||
      [carerFirst, carerLast].filter(Boolean).join(' ') ||
      null;
    const clientFull =
      clientDisplayName(mapped) ||
      [clientFirst, clientLast].filter(Boolean).join(' ') ||
      null;

    // Excel often sends Start/End as Date objects (1899 epoch). Always coerce
    // to HH:MM:SS — never String(date), which overflows varchar columns.
    const startRaw = getField(mapped, ['start_time', 'start'], ['start']);
    const endRaw = getField(mapped, ['end_time', 'end'], ['end']);
    let startTime = coerceTime(startRaw);
    let endTime = coerceTime(endRaw);

    // Explicit Minutes column from the rota sheet.
    let minutesVal = toNumberOrNull(getField(mapped, ['minutes'], ['minute']));
    if (minutesVal == null) {
      for (const key of Object.keys(mapped)) {
        if (key.toLowerCase().trim() === 'minutes') {
          minutesVal = toNumberOrNull(mapped[key]);
          break;
        }
      }
    }

    // Call Time/HR = visit duration in hours.
    let hoursVal = toNumberOrNull(
      getField(mapped, ['hours', 'call_time'], ['call time', 'call_time'])
    );
    if (hoursVal == null) {
      for (const key of Object.keys(mapped)) {
        const k = key.toLowerCase().trim();
        if (
          k === 'hr' ||
          k === 'hrs' ||
          k === 'hours' ||
          k === 'call time/hr' ||
          k === 'call time / hr'
        ) {
          hoursVal = toNumberOrNull(mapped[key]);
          break;
        }
      }
    }

    // Legacy sheets: End column may hold duration minutes instead of a clock time.
    if (!endTime && minutesVal == null) {
      const endAsMinutes = toNumberOrNull(endRaw);
      if (endAsMinutes != null && endAsMinutes > 0 && endAsMinutes <= 24 * 60) {
        minutesVal = Math.round(endAsMinutes);
        if (startTime) {
          const [sh, sm] = startTime.split(':').map(Number);
          const total = (sh * 60 + (sm || 0) + minutesVal) % (24 * 60);
          const eh = String(Math.floor(total / 60)).padStart(2, '0');
          const em = String(total % 60).padStart(2, '0');
          endTime = `${eh}:${em}:00`;
        }
      }
    }

    // Derive missing duration from explicit sheet values or start/end clocks.
    if (minutesVal != null && hoursVal == null) {
      hoursVal = Math.round((minutesVal / 60) * 100) / 100;
    } else if (hoursVal != null && minutesVal == null) {
      minutesVal = Math.round(hoursVal * 60);
    } else if (minutesVal == null && hoursVal == null) {
      const calc = durationFromTimes(startTime, endTime);
      if (calc) {
        minutesVal = calc.minutes;
        hoursVal = calc.hours;
      }
    }

    const periodVal =
      trimOrNull(getField(mapped, ['week', 'week_label', 'period'], ['week', 'period'])) ||
      rotaContext?.periodName ||
      null;

    const visitDate = coerceDate(getField(mapped, ['date', 'visit_date'], ['date']));
    if (rotaContext && visitDate) {
      const d = toYmd(visitDate);
      const start = toYmd(rotaContext.periodStart);
      const end = toYmd(rotaContext.periodEnd);
      if (d < start || d > end) {
        throw new Error(
          `Date ${d} is outside ${rotaContext.periodName} (${start} to ${end})`
        );
      }
    }

    // Allow "Client Address" / "Postal Code" headers (do not exclude client-*).
    const addressVal = trimOrNull(
      getField(mapped, ['address', 'client_address'], ['address'], false)
    );
    const postalVal = trimOrNull(
      getField(
        mapped,
        ['postal_code', 'postcode', 'post_code', 'zip', 'zip_code'],
        ['postal', 'postcode', 'post code', 'zip'],
        false
      )
    );

    const newSnapshot = {
      employee_id: employeeId,
      carer_first_name: carerFirst || null,
      carer_last_name: carerLast || null,
      client_first_name: clientFirst,
      client_last_name: clientLast,
      address: addressVal,
      postal_code: postalVal,
      visit_date: visitDate,
      week_label: periodVal,
      start_time: startTime,
      end_time: endTime,
      minutes: minutesVal,
      hours: hoursVal,
    };

    let changeStatus = null;
    let changedFieldsJson = null;
    if (rotaContext?.oldByKey?.size) {
      const prev = rotaContext.oldByKey.get(visitMatchKey(newSnapshot));
      if (prev) {
        const diff = diffVisitFields(prev, newSnapshot);
        changeStatus = diff.length ? 'modified' : 'unchanged';
        changedFieldsJson = diff.length ? JSON.stringify(diff) : null;
      } else {
        changeStatus = 'added';
      }
    }

    await connection.query(
      `INSERT INTO care_visits
         (import_id, rota_period_id, employee_id, carer_name, carer_first_name, carer_last_name,
          client_id, client_name, client_first_name, client_last_name, address, postal_code,
          visit_date, week_label, start_time, end_time, minutes, hours,
          is_active, change_status, changed_fields)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        importId,
        rotaContext?.rotaPeriodId ?? null,
        employeeId,
        carerFull,
        carerFirst || null,
        carerLast || null,
        clientId,
        clientFull,
        clientFirst,
        clientLast,
        addressVal,
        postalVal,
        visitDate,
        periodVal,
        startTime,
        endTime,
        minutesVal,
        hoursVal,
        changeStatus,
        changedFieldsJson,
      ]
    );
  } else if (
    moduleType === 'clients' ||
    moduleType === 'private_clients' ||
    moduleType === 'private_visits' ||
    moduleType === 'payroll_period' ||
    moduleType === 'payroll'
  ) {
    // Handled in process loop (payroll → payroll_period_rows).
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
  let changesSummary = { added: 0, modified: 0, unchanged: 0, removed: 0 };

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    let rotaContext = null;
    if (moduleType === 'visits') {
      if (!record.rota_period_id) {
        const err = new Error('Select a rota period before processing this import');
        err.statusCode = 400;
        throw err;
      }
      const rotaPeriod = await rotaPeriodsService.findById(record.rota_period_id);
      if (!rotaPeriod) {
        const err = new Error('Selected rota period not found');
        err.statusCode = 400;
        throw err;
      }

      const [[{ cnt }]] = await connection.query(
        `SELECT COUNT(*) AS cnt FROM care_visits WHERE import_id = ?`,
        [record.id]
      );
      const oldByKey = new Map();
      if (Number(cnt) === 0) {
        const [oldActive] = await connection.query(
          `SELECT * FROM care_visits WHERE rota_period_id = ? AND is_active = 1`,
          [record.rota_period_id]
        );
        for (const r of oldActive) {
          oldByKey.set(visitMatchKey(r), r);
        }
        changesSummary.removed = oldActive.length;
        await connection.query(
          `UPDATE care_visits
              SET is_active = 0, change_status = 'removed'
            WHERE rota_period_id = ? AND is_active = 1`,
          [record.rota_period_id]
        );
      }
      rotaContext = {
        rotaPeriodId: rotaPeriod.id,
        periodName: rotaPeriod.name,
        periodStart: rotaPeriod.start_date,
        periodEnd: rotaPeriod.end_date,
        oldByKey,
      };
    }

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
    await connection.query(`DELETE FROM payroll_period_rows WHERE import_id = ?`, [
      record.id,
    ]);
    await connection.query(`DELETE FROM care_visits WHERE import_id = ?`, [
      record.id,
    ]);
    await connection.query(`DELETE FROM private_care_visits WHERE import_id = ?`, [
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
        } else if (moduleType === 'clients') {
          await clientsService.upsertFromImport(connection, mapped);
        } else if (moduleType === 'private_clients') {
          await privateClientsService.upsertFromImport(connection, mapped);
        } else if (moduleType === 'private_visits') {
          await privateVisitsService.insertFromImport(connection, record.id, mapped, {
            getField,
            coerceDate,
            coerceTime,
            durationFromTimes,
            toNumberOrNull,
          });
        } else if (moduleType === 'payroll_period' || moduleType === 'payroll') {
          // Prefer sheet Employee ID; fall back to name match / create.
          const sheetEmpId = trimOrNull(
            getField(
              mapped,
              ['employee_id'],
              ['employee id', 'employee_id', 'emp id', 'emp_id', 'staff id', 'staff_id']
            )
          );
          if (sheetEmpId) mapped.employee_id = sheetEmpId;
          // Map "Employee" column into employee_name for findOrCreate
          if (!mapped.employee_name && (mapped.employee || mapped.Employee)) {
            mapped.employee_name = mapped.employee || mapped.Employee;
          }
          employeeId = await findOrCreateEmployee(connection, employeeCache, mapped, {
            enrich: false,
          });
          if (employeeId) mapped.employee_id = employeeId;
          await payrollPeriodService.insertFromImport(connection, record.id, mapped, {
            coerceDate,
            toNumberOrNull,
          });
        } else if (moduleType === 'visits') {
          // Rota sheets carry Employee ID per row — split visits across carers.
          const sheetEmpId = trimOrNull(
            getField(
              mapped,
              ['employee_id'],
              ['employee id', 'employee_id', 'emp id', 'emp_id', 'staff id', 'staff_id']
            )
          );
          if (!sheetEmpId) {
            throw new Error(
              'No Employee ID — map the Employee ID column so each rota row goes to the right carer.'
            );
          }
          // Ensure mapped.employee_id is set for findOrCreateEmployee.
          mapped.employee_id = sheetEmpId;
          employeeId = await findOrCreateEmployee(connection, employeeCache, mapped, {
            enrich: false,
          });
          if (!employeeId) {
            throw new Error(`Could not resolve employee for Employee ID "${sheetEmpId}".`);
          }
          clientId = await findOrCreateClient(connection, clientCache, mapped);
        } else {
          // attendance / payroll / employees: reuse or create the carer.
          employeeId = await findOrCreateEmployee(connection, employeeCache, mapped, {
            enrich: moduleType === 'employees',
          });
          if (moduleType === 'employees' && !employeeId) {
            throw new Error(
              'No employee found — map columns to Employee ID, First Name / Last Name, or User Name.'
            );
          }
        }

        await insertForModule(
          connection,
          moduleType,
          mapped,
          record.id,
          employeeId,
          clientId,
          rotaContext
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

    if (rotaContext) {
      const [cs] = await connection.query(
        `SELECT change_status, COUNT(*) AS cnt
           FROM care_visits
          WHERE import_id = ? AND is_active = 1
          GROUP BY change_status`,
        [record.id]
      );
      for (const r of cs) {
        if (r.change_status === 'added') changesSummary.added = r.cnt;
        if (r.change_status === 'modified') changesSummary.modified = r.cnt;
        if (r.change_status === 'unchanged') changesSummary.unchanged = r.cnt;
      }
    }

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

  let attendanceSync = null;
  if (moduleType === 'visits' && record.rota_period_id && imported > 0) {
    try {
      attendanceSync = await attendanceService.syncAfterRotaImport(record.rota_period_id);
    } catch (syncErr) {
      // Import succeeded; attendance sync is best-effort.
      attendanceSync = { error: syncErr.message };
    }
  }

  const finalRecord = await findImport(record.id);
  return {
    ...finalRecord,
    employees_created: employeesCreated,
    changes: changesSummary,
    attendance_sync: attendanceSync,
  };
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
