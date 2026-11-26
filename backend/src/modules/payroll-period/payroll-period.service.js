const pool = require('../../config/db');

const COLUMNS = `id, import_id, employee_id, employee_name, employee_no, pay_date,
  tax_code, ni_number, ni_table, address,
  total_payments, basic_pay, total_hourly_pay, total_hours, total_additions,
  total_employee_pension, employee_nic, tax_deducted, net_pay,
  employer_nic, week, total_employer_pension, period_start, period_end,
  is_active, created_at, updated_at`;

function trimOrNull(v) {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function toNumberOrNull(v) {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(/[£$,]/g, '').trim());
  return Number.isFinite(n) ? n : null;
}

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

async function findAll({ search, importId, page = 1, pageSize = 50 } = {}) {
  const where = ['is_active = 1'];
  const params = [];

  if (search) {
    where.push(
      `(employee_id LIKE ? OR employee_name LIKE ? OR employee_no LIKE ?
        OR tax_code LIKE ? OR ni_number LIKE ?)`
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }
  if (importId) {
    where.push('import_id = ?');
    params.push(Number(importId));
  }

  const limit = Math.min(Math.max(Number(pageSize) || 50, 1), 10000);
  const currentPage = Math.max(Number(page) || 1, 1);
  const offset = (currentPage - 1) * limit;
  const sql = `WHERE ${where.join(' AND ')}`;

  const [[counts]] = await pool.query(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(total_hours), 0) AS totalHours,
            COALESCE(SUM(net_pay), 0) AS totalNet
       FROM payroll_period_rows ${sql}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT ${COLUMNS} FROM payroll_period_rows ${sql}
      ORDER BY employee_name ASC, id ASC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    rows,
    page: currentPage,
    pageSize: limit,
    total: counts.total,
    totalHours: Number(counts.totalHours) || 0,
    totalNet: Number(counts.totalNet) || 0,
    totalPages: Math.max(Math.ceil(counts.total / limit), 1),
  };
}

async function findById(id) {
  const [[row]] = await pool.query(
    `SELECT ${COLUMNS} FROM payroll_period_rows WHERE id = ? LIMIT 1`,
    [id]
  );
  return row || null;
}

/** All Payroll Period sheet imports (including empty batches) for filter / add-row. */
async function listImports() {
  const [rows] = await pool.query(
    `SELECT si.id, si.original_filename, si.created_at, si.status,
            COUNT(r.id) AS row_count,
            COALESCE(SUM(r.total_hours), 0) AS total_hours,
            COALESCE(SUM(r.net_pay), 0) AS total_net,
            MIN(r.period_start) AS period_start,
            MAX(r.period_end) AS period_end
       FROM sheet_imports si
       LEFT JOIN payroll_period_rows r
         ON r.import_id = si.id AND r.is_active = 1
      WHERE si.module IN ('payroll_period', 'payroll')
        AND si.status IN ('done', 'completed', 'success')
      GROUP BY si.id, si.original_filename, si.created_at, si.status
      ORDER BY si.created_at DESC`
  );
  return rows;
}

const MONEY_FIELDS = [
  'total_payments',
  'basic_pay',
  'total_hourly_pay',
  'total_additions',
  'total_employee_pension',
  'employee_nic',
  'tax_deducted',
  'net_pay',
  'employer_nic',
  'total_employer_pension',
];

function toDateOrNull(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return v.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/**
 * Normalize create/update payload for the Payroll Period columns shown in the UI.
 */
async function normalizeFields(data = {}, { requireEmployeeId = true } = {}) {
  const employeeId = trimOrNull(data.employee_id);
  if (requireEmployeeId && !employeeId) {
    const err = new Error('Employee ID is required');
    err.statusCode = 400;
    throw err;
  }

  let employeeName = trimOrNull(data.employee_name);
  let employeeNo = trimOrNull(data.employee_no);

  if (employeeId) {
    const [[emp]] = await pool.query(
      `SELECT employee_id, employee_no, first_name, last_name
         FROM employees
        WHERE employee_id = ?
        LIMIT 1`,
      [employeeId]
    );
    if (emp) {
      if (!employeeName) {
        const name = `${emp.first_name || ''} ${emp.last_name || ''}`.trim();
        if (name) employeeName = name;
      }
      if (!employeeNo && emp.employee_no) employeeNo = emp.employee_no;
    }
  }

  const payDate = toDateOrNull(data.pay_date);
  const fields = {
    employee_id: employeeId,
    employee_name: employeeName,
    employee_no: employeeNo,
    tax_code: trimOrNull(data.tax_code),
    total_hours: toNumberOrNull(data.total_hours),
    week: trimOrNull(data.week),
    pay_date: payDate,
    period_start: toDateOrNull(data.period_start) || payDate,
    period_end: toDateOrNull(data.period_end) || payDate,
    import_id:
      data.import_id != null && data.import_id !== ''
        ? Number(data.import_id)
        : null,
  };

  for (const key of MONEY_FIELDS) {
    fields[key] = toNumberOrNull(data[key]);
  }

  return fields;
}

async function update(id, data = {}) {
  const row = await findById(id);
  if (!row || !row.is_active) {
    const err = new Error('Row not found');
    err.statusCode = 404;
    throw err;
  }

  // Merge: keep existing values when a field is omitted from the payload.
  const merged = {
    employee_id: data.employee_id !== undefined ? data.employee_id : row.employee_id,
    employee_name:
      data.employee_name !== undefined ? data.employee_name : row.employee_name,
    employee_no: data.employee_no !== undefined ? data.employee_no : row.employee_no,
    tax_code: data.tax_code !== undefined ? data.tax_code : row.tax_code,
    total_hours: data.total_hours !== undefined ? data.total_hours : row.total_hours,
    week: data.week !== undefined ? data.week : row.week,
    pay_date: data.pay_date !== undefined ? data.pay_date : row.pay_date,
    period_start:
      data.period_start !== undefined ? data.period_start : row.period_start,
    period_end: data.period_end !== undefined ? data.period_end : row.period_end,
    import_id: data.import_id !== undefined ? data.import_id : row.import_id,
  };
  for (const key of MONEY_FIELDS) {
    merged[key] = data[key] !== undefined ? data[key] : row[key];
  }

  const fields = await normalizeFields(merged, { requireEmployeeId: true });

  await pool.query(
    `UPDATE payroll_period_rows
        SET employee_id = ?,
            employee_name = ?,
            employee_no = ?,
            tax_code = ?,
            total_payments = ?,
            basic_pay = ?,
            total_hourly_pay = ?,
            total_hours = ?,
            total_additions = ?,
            total_employee_pension = ?,
            employee_nic = ?,
            tax_deducted = ?,
            net_pay = ?,
            employer_nic = ?,
            total_employer_pension = ?,
            pay_date = ?,
            week = ?,
            period_start = ?,
            period_end = ?,
            import_id = ?
      WHERE id = ? AND is_active = 1`,
    [
      fields.employee_id,
      fields.employee_name,
      fields.employee_no,
      fields.tax_code,
      fields.total_payments,
      fields.basic_pay,
      fields.total_hourly_pay,
      fields.total_hours,
      fields.total_additions,
      fields.total_employee_pension,
      fields.employee_nic,
      fields.tax_deducted,
      fields.net_pay,
      fields.employer_nic,
      fields.total_employer_pension,
      fields.pay_date,
      fields.week,
      fields.period_start,
      fields.period_end,
      fields.import_id,
      id,
    ]
  );

  return findById(id);
}

async function create(data = {}) {
  const fields = await normalizeFields(data, { requireEmployeeId: true });
  if (!fields.import_id) {
    const err = new Error('Select an imported sheet to add this row into');
    err.statusCode = 400;
    throw err;
  }

  const [[imp]] = await pool.query(
    `SELECT id FROM sheet_imports
      WHERE id = ? AND module IN ('payroll_period', 'payroll')
      LIMIT 1`,
    [fields.import_id]
  );
  if (!imp) {
    const err = new Error('Imported sheet not found');
    err.statusCode = 404;
    throw err;
  }

  const [result] = await pool.query(
    `INSERT INTO payroll_period_rows
       (import_id, employee_id, employee_name, employee_no, pay_date,
        tax_code, total_payments, basic_pay, total_hourly_pay, total_hours,
        total_additions, total_employee_pension, employee_nic, tax_deducted,
        net_pay, employer_nic, week, total_employer_pension,
        period_start, period_end, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      fields.import_id,
      fields.employee_id,
      fields.employee_name,
      fields.employee_no,
      fields.pay_date,
      fields.tax_code,
      fields.total_payments,
      fields.basic_pay,
      fields.total_hourly_pay,
      fields.total_hours,
      fields.total_additions,
      fields.total_employee_pension,
      fields.employee_nic,
      fields.tax_deducted,
      fields.net_pay,
      fields.employer_nic,
      fields.week,
      fields.total_employer_pension,
      fields.period_start,
      fields.period_end,
    ]
  );

  return findById(result.insertId);
}

async function remove(id) {
  const [res] = await pool.query(
    `UPDATE payroll_period_rows SET is_active = 0 WHERE id = ? AND is_active = 1`,
    [id]
  );
  return res.affectedRows > 0;
}

async function removeMany(ids) {
  if (!ids?.length) return 0;
  const [res] = await pool.query(
    `UPDATE payroll_period_rows SET is_active = 0
      WHERE is_active = 1 AND id IN (?)`,
    [ids]
  );
  return res.affectedRows || 0;
}

async function removeByImport(importId) {
  const [res] = await pool.query(
    `UPDATE payroll_period_rows SET is_active = 0
      WHERE is_active = 1 AND import_id = ?`,
    [importId]
  );
  return res.affectedRows || 0;
}

/**
 * Insert one Payroll Period row from import mapping.
 * Sheet headers (current): Employee ID, Employee, Tax Code, Total Payments,
 * Basic Pay, Total Hourly Pay, Total Hours, Total Additions,
 * Total Employee Pension, Employee NIC, Tax Deducted, Net Pay,
 * Employer NIC, Total Employer Pension, Date, Week.
 * Older optional headers still accepted: Employee no, NI, Address.
 */
async function insertFromImport(connection, importId, mapped, helpers) {
  const { coerceDate, toNumberOrNull: toNum } = helpers;
  const num = (v) => toNum(v) ?? toNumberOrNull(v);

  const employeeId = trimOrNull(
    pickExact(mapped, 'employee_id', 'Employee ID', 'employee id')
  );
  const employeeName = trimOrNull(
    pickExact(
      mapped,
      'employee',
      'Employee',
      'employee_name',
      'Employee Name',
      'employee name'
    )
  );
  const employeeNo = trimOrNull(
    pickExact(
      mapped,
      'employee_no',
      'Employee no',
      'Employee No',
      'Employee No.',
      'employee no'
    )
  );
  const payDate = coerceDate(
    pickExact(mapped, 'pay_date', 'Date', 'date', 'Pay Date', 'pay date')
  );
  const taxCode = trimOrNull(pickExact(mapped, 'tax_code', 'Tax Code', 'tax code'));
  const niNumber = trimOrNull(
    pickExact(
      mapped,
      'ni_number',
      'National Insurance No.',
      'National Insurance No',
      'National Insurance Number',
      'national insurance no.',
      'national insurance no'
    )
  );
  const niTable = trimOrNull(
    pickExact(mapped, 'ni_table', 'NI Table', 'NI table', 'ni table')
  );
  const address = trimOrNull(pickExact(mapped, 'address', 'Address', 'address'));
  const week = trimOrNull(pickExact(mapped, 'week', 'Week', 'week no', 'Week No'));

  await connection.query(
    `INSERT INTO payroll_period_rows
       (import_id, employee_id, employee_name, employee_no, pay_date,
        tax_code, ni_number, ni_table, address,
        total_payments, basic_pay, total_hourly_pay, total_hours, total_additions,
        total_employee_pension, employee_nic, tax_deducted, net_pay,
        employer_nic, week, total_employer_pension, period_start, period_end, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      importId,
      employeeId,
      employeeName,
      employeeNo,
      payDate,
      taxCode,
      niNumber,
      niTable,
      address,
      num(pickExact(mapped, 'total_payments', 'Total Payments', 'total payments')),
      num(pickExact(mapped, 'basic_pay', 'Basic Pay', 'basic pay')),
      num(
        pickExact(
          mapped,
          'total_hourly_pay',
          'Total Hourly Pay',
          'Total Hourly\nPay',
          'total hourly pay'
        )
      ),
      num(pickExact(mapped, 'total_hours', 'Total Hours', 'total hours')),
      num(pickExact(mapped, 'total_additions', 'Total Additions', 'total additions')),
      num(
        pickExact(
          mapped,
          'total_employee_pension',
          'Total Employee Pension',
          'Total\nEmployee Pension',
          'total employee pension'
        )
      ),
      num(
        pickExact(
          mapped,
          'employee_nic',
          'Employee NIC',
          'Employee\nNIC',
          'employee nic'
        )
      ),
      num(pickExact(mapped, 'tax_deducted', 'Tax Deducted', 'tax deducted')),
      num(pickExact(mapped, 'net_pay', 'Net Pay', 'net pay')),
      num(
        pickExact(
          mapped,
          'employer_nic',
          'Employer NIC',
          'Employer\nNIC',
          'employer nic'
        )
      ),
      week,
      num(
        pickExact(
          mapped,
          'total_employer_pension',
          'Total Employer Pension',
          'Total\nEmployer Pension',
          'total employer pension'
        )
      ),
      payDate || coerceDate(pickExact(mapped, 'period_start', 'Period Start', 'period start')),
      payDate || coerceDate(pickExact(mapped, 'period_end', 'Period End', 'period end')),
    ]
  );
}

module.exports = {
  findAll,
  findById,
  listImports,
  create,
  update,
  remove,
  removeMany,
  removeByImport,
  insertFromImport,
  pickExact,
};
