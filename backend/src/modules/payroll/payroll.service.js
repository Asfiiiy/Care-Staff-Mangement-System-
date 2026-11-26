const pool = require('../../config/db');
const { toYmd } = require('../visits/visit-diff');

async function getCompany() {
  const [[c]] = await pool.query(`SELECT * FROM company_settings WHERE id = 1`);
  return (
    c || {
      company_name: 'Lets Care All Ltd',
      default_hourly_rate: 14.8,
      default_travel_rate: 0.2,
    }
  );
}

async function generatePayslipNo(connection) {
  const year = new Date().getFullYear();
  const prefix = `PS-${year}-`;
  const [rows] = await connection.query(
    `SELECT payslip_no FROM payslips
      WHERE payslip_no LIKE ?
      ORDER BY payslip_no DESC LIMIT 1 FOR UPDATE`,
    [`${prefix}%`]
  );
  let next = 1;
  if (rows.length) {
    const lastSeq = parseInt(rows[0].payslip_no.slice(prefix.length), 10);
    if (!Number.isNaN(lastSeq)) next = lastSeq + 1;
  }
  return `${prefix}${String(next).padStart(4, '0')}`;
}

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Match a date to Rota Periods tab (period_no / name).
 * Used for payslip Tax Period (e.g. 16 Jul 2026 → Period 4 → Pd 4).
 */
async function findRotaPeriodForDate(dateValue, connection = pool) {
  const ymd = toYmd(dateValue);
  if (!ymd) return null;
  const [[row]] = await connection.query(
    `SELECT id, period_no, name, start_date, end_date
       FROM rota_periods
      WHERE start_date <= ? AND end_date >= ?
      ORDER BY period_no ASC
      LIMIT 1`,
    [ymd, ymd]
  );
  return row || null;
}

async function resolveRotaPeriodNo(dateValue, connection = pool) {
  const row = await findRotaPeriodForDate(dateValue, connection);
  if (!row || row.period_no == null) return null;
  const n = Number(row.period_no);
  return Number.isFinite(n) ? n : null;
}

/**
 * Correct pay_periods.period_no from Rota Periods using each period's end/start date.
 * Fixes already-generated slips that used sheet Week instead of rota period.
 */
async function syncTaxPeriodsFromRota() {
  const [periods] = await pool.query(
    `SELECT id, period_no, start_date, end_date FROM pay_periods`
  );
  let updated = 0;
  for (const p of periods || []) {
    const rota =
      (await findRotaPeriodForDate(p.end_date)) ||
      (await findRotaPeriodForDate(p.start_date));
    if (!rota || rota.period_no == null) continue;
    const nextNo = Number(rota.period_no);
    if (!Number.isFinite(nextNo)) continue;
    if (Number(p.period_no) === nextNo) continue;
    await pool.query(`UPDATE pay_periods SET period_no = ? WHERE id = ?`, [
      nextNo,
      p.id,
    ]);
    updated += 1;
  }
  return { checked: (periods || []).length, updated };
}

// Earliest / latest rota date for a carer (used when generating for one
// employee without picking dates — we just go off the rota they completed).
async function rotaRangeForEmployee(employeeId) {
  const [[row]] = await pool.query(
    `SELECT DATE_FORMAT(MIN(visit_date), '%Y-%m-%d') AS minDate,
            DATE_FORMAT(MAX(visit_date), '%Y-%m-%d') AS maxDate
       FROM care_visits
      WHERE employee_id = ? AND status = 'completed'`,
    [employeeId]
  );
  return { from: row?.minDate || null, to: row?.maxDate || null };
}

/**
 * Generate payslips from imported Payroll Period rows (not from Care Staff Rota).
 */
async function generateFromPayrollPeriod({
  import_id,
  employee_id,
  name,
  start_date,
  end_date,
  period_no,
}) {
  if (!import_id) {
    const err = new Error('Select a Payroll Period import');
    err.statusCode = 400;
    throw err;
  }

  const [[imp]] = await pool.query(
    `SELECT id, original_filename, created_at FROM sheet_imports WHERE id = ? LIMIT 1`,
    [import_id]
  );
  if (!imp) {
    const err = new Error('Payroll Period import not found');
    err.statusCode = 404;
    throw err;
  }

  const where = ['is_active = 1', 'import_id = ?'];
  const params = [import_id];
  if (employee_id) {
    where.push('employee_id = ?');
    params.push(employee_id);
  }

  const [rows] = await pool.query(
    `SELECT * FROM payroll_period_rows WHERE ${where.join(' AND ')} ORDER BY employee_name ASC`,
    params
  );

  if (!rows.length) {
    const err = new Error(
      employee_id
        ? 'No Payroll Period rows found for this employee in the selected import'
        : 'No Payroll Period rows found in the selected import'
    );
    err.statusCode = 400;
    throw err;
  }

  // Period dates: explicit → sheet Date / pay_date → import date
  let startDate = start_date ? toYmd(start_date) : null;
  let endDate = end_date ? toYmd(end_date) : null;
  if (!startDate || !endDate) {
    const payDates = rows.map((r) => toYmd(r.pay_date)).filter(Boolean).sort();
    const starts = rows.map((r) => toYmd(r.period_start)).filter(Boolean).sort();
    const ends = rows.map((r) => toYmd(r.period_end)).filter(Boolean).sort();
    if (!startDate) {
      startDate = payDates[0] || starts[0] || toYmd(imp.created_at);
    }
    if (!endDate) {
      endDate =
        payDates[payDates.length - 1] || ends[ends.length - 1] || toYmd(imp.created_at);
    }
  }
  if (!startDate || !endDate) {
    const err = new Error('Period start and end dates are required');
    err.statusCode = 400;
    throw err;
  }

  const periodName =
    name ||
    (imp.original_filename
      ? `Payroll — ${imp.original_filename.replace(/\.[^.]+$/, '')}`
      : `Payroll Period ${startDate} to ${endDate}`);

  // Tax Period must come from Rota Periods (by pay/period date), not sheet Week.
  let resolvedPeriodNo =
    period_no != null && String(period_no).trim() !== ''
      ? parseInt(String(period_no).replace(/[^\d]/g, ''), 10)
      : null;
  if (!Number.isFinite(resolvedPeriodNo)) resolvedPeriodNo = null;

  if (resolvedPeriodNo == null) {
    const samplePay = rows.map((r) => toYmd(r.pay_date)).filter(Boolean).sort();
    resolvedPeriodNo =
      (await resolveRotaPeriodNo(endDate)) ||
      (await resolveRotaPeriodNo(startDate)) ||
      (samplePay.length ? await resolveRotaPeriodNo(samplePay[samplePay.length - 1]) : null) ||
      (samplePay.length ? await resolveRotaPeriodNo(samplePay[0]) : null);
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    await connection.query(
      `INSERT INTO pay_periods (name, period_no, start_date, end_date, status)
       VALUES (?, ?, ?, ?, 'processed')
       ON DUPLICATE KEY UPDATE name = VALUES(name),
         period_no = VALUES(period_no), status = 'processed'`,
      [periodName, resolvedPeriodNo || null, startDate, endDate]
    );
    const [[period]] = await connection.query(
      `SELECT * FROM pay_periods WHERE start_date = ? AND end_date = ? LIMIT 1`,
      [startDate, endDate]
    );

    // Replace payslips previously generated from this import / employee for this period
    if (employee_id) {
      await connection.query(
        `DELETE FROM payslips WHERE period_id = ? AND employee_id = ?`,
        [period.id, employee_id]
      );
    } else {
      await connection.query(
        `DELETE FROM payslips WHERE period_id = ? AND source_import_id = ?`,
        [period.id, import_id]
      );
    }

    let created = 0;
    for (const row of rows) {
      let empId = row.employee_id ? String(row.employee_id).trim() : null;

      // Resolve employee: by Employee ID, else by Employee No. from the sheet.
      let [[emp]] = empId
        ? await connection.query(
            `SELECT employee_id, employee_no, first_name, last_name, tax_code,
                    ni_number, ni_table, address
               FROM employees WHERE employee_id = ? LIMIT 1`,
            [empId]
          )
        : [[]];

      if (!emp && row.employee_no) {
        [[emp]] = await connection.query(
          `SELECT employee_id, employee_no, first_name, last_name, tax_code,
                  ni_number, ni_table, address
             FROM employees
            WHERE employee_no = ? AND is_active = 1
            LIMIT 1`,
          [String(row.employee_no).trim()]
        );
        if (emp) empId = emp.employee_id;
      }

      if (!empId) {
        // Skip unmatched rows — cannot attach payslip without employee
        continue;
      }

      // Sheet values win when present; missing identity fields come from Employees tab
      // (matched by Employee ID / Employee No.).
      const pick = (sheetVal, empVal) => {
        const s = sheetVal != null && String(sheetVal).trim() !== '' ? String(sheetVal).trim() : null;
        const e = empVal != null && String(empVal).trim() !== '' ? String(empVal).trim() : null;
        return s || e || null;
      };
      const employeeNo = pick(row.employee_no, emp?.employee_no);
      const taxCode = pick(row.tax_code, emp?.tax_code);
      const niNumber = pick(row.ni_number, emp?.ni_number);
      const niTable = pick(row.ni_table, emp?.ni_table);
      const address = pick(row.address, emp?.address);
      const empName =
        pick(row.employee_name, null) ||
        [emp?.first_name, emp?.last_name].filter(Boolean).join(' ').trim() ||
        empId;

      const hours = r2(row.total_hours);
      const basic = r2(row.basic_pay);
      const hourlyPay = r2(row.total_hourly_pay);
      const additions = r2(row.total_additions);
      const totalPayments = r2(
        row.total_payments != null ? row.total_payments : basic + hourlyPay + additions
      );
      const tax = r2(row.tax_deducted);
      const empNi = r2(row.employee_nic);
      const empPension = r2(row.total_employee_pension);
      const employerNi = r2(row.employer_nic);
      const employerPension = r2(row.total_employer_pension);
      const totalDeductions = r2(tax + empNi + empPension);
      const net =
        row.net_pay != null ? r2(row.net_pay) : r2(totalPayments - totalDeductions);
      // Prefer Total Hourly Pay as gross when present; else Basic Pay / Total Payments
      const gross = hourlyPay || basic || totalPayments;
      const payDate = toYmd(row.pay_date) || endDate;

      // Back-fill Employees tab only for fields still empty there
      await connection.query(
        `UPDATE employees SET
           employee_no = COALESCE(NULLIF(employee_no, ''), ?),
           tax_code = COALESCE(NULLIF(tax_code, ''), ?),
           ni_number = COALESCE(NULLIF(ni_number, ''), ?),
           ni_table = COALESCE(NULLIF(ni_table, ''), ?),
           address = COALESCE(NULLIF(address, ''), ?)
         WHERE employee_id = ?`,
        [
          employeeNo || null,
          taxCode || null,
          niNumber || null,
          niTable || null,
          address || null,
          empId,
        ]
      );

      const payslipNo = await generatePayslipNo(connection);
      await connection.query(
        `INSERT INTO payslips
           (payslip_no, period_id, employee_id, employee_name, employee_no, tax_code,
            pay_date, ni_number, ni_table, address,
            period_start, period_end,
            total_hours, hourly_rate, gross_pay, basic_pay, total_hourly_pay, total_additions,
            travel_rate, travel_cost, total_payments,
            income_tax, national_insurance, employee_pension,
            employer_ni, employer_pension,
            other_deductions, total_deductions, net_pay, visit_count, source_import_id, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, 0, ?, ?, 0, ?, 'draft')`,
        [
          payslipNo,
          period.id,
          empId,
          empName,
          employeeNo,
          taxCode,
          payDate,
          niNumber,
          niTable,
          address,
          startDate,
          endDate,
          hours,
          gross,
          basic,
          hourlyPay,
          additions,
          totalPayments,
          tax,
          empNi,
          empPension,
          employerNi,
          employerPension,
          totalDeductions,
          net,
          import_id,
        ]
      );
      created += 1;
    }

    if (!created) {
      const err = new Error(
        'No payslips created — ensure Payroll Period rows have a matched Employee ID'
      );
      err.statusCode = 400;
      throw err;
    }

    await connection.commit();
    return { period, payslips_created: created, import_id };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

/**
 * Generate payslips — from Payroll Period import (preferred) or legacy rota.
 */
async function generate(payload) {
  if (payload?.import_id) {
    return generateFromPayrollPeriod(payload);
  }
  // Legacy rota-based generate kept for compatibility
  return generateFromRota(payload);
}

/**
 * Generate payslips from active rota visits for a rota period.
 * Total hours = sum of Call Time/HR (hours column). Gross = hours × hourly rate.
 */
async function generateFromRota({ rota_period_id, employee_id, name, start_date, end_date, period_no }) {
  if (!rota_period_id) {
    const err = new Error('Select a rota period');
    err.statusCode = 400;
    throw err;
  }

  const [[rotaPeriod]] = await pool.query(
    `SELECT id, period_no, name, start_date, end_date FROM rota_periods WHERE id = ? LIMIT 1`,
    [rota_period_id]
  );
  if (!rotaPeriod) {
    const err = new Error('Rota period not found');
    err.statusCode = 404;
    throw err;
  }

  const startDate = start_date || toYmd(rotaPeriod.start_date);
  const endDate = end_date || toYmd(rotaPeriod.end_date);
  const periodName = name || rotaPeriod.name;
  const periodNo = period_no ?? rotaPeriod.period_no;

  const company = await getCompany();
  const defHourly = Number(company.default_hourly_rate) || 14.8;
  const defTravel = Number(company.default_travel_rate) || 0.2;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    await connection.query(
      `INSERT INTO pay_periods (name, period_no, start_date, end_date, status)
       VALUES (?, ?, ?, ?, 'processed')
       ON DUPLICATE KEY UPDATE name = VALUES(name),
         period_no = VALUES(period_no), status = 'processed'`,
      [periodName, periodNo || null, startDate, endDate]
    );
    const [[period]] = await connection.query(
      `SELECT * FROM pay_periods WHERE start_date = ? AND end_date = ? LIMIT 1`,
      [startDate, endDate]
    );

    if (employee_id) {
      await connection.query(
        `DELETE FROM payslips WHERE period_id = ? AND employee_id = ?`,
        [period.id, employee_id]
      );
    } else {
      await connection.query(`DELETE FROM payslips WHERE period_id = ?`, [period.id]);
    }

    const [groups] = await connection.query(
      `SELECT v.employee_id,
              MAX(v.carer_name) AS carer_name,
              SUM(COALESCE(v.hours, 0)) AS total_hours,
              COUNT(*) AS visit_count,
              e.first_name, e.last_name, e.hourly_rate, e.travel_rate
         FROM care_visits v
         JOIN employees e ON e.employee_id = v.employee_id
        WHERE v.rota_period_id = ?
          AND v.is_active = 1
          AND v.employee_id IS NOT NULL
          ${employee_id ? 'AND v.employee_id = ?' : ''}
        GROUP BY v.employee_id, e.first_name, e.last_name, e.hourly_rate, e.travel_rate
        HAVING total_hours > 0
        ORDER BY e.first_name, e.last_name`,
      employee_id ? [rota_period_id, employee_id] : [rota_period_id]
    );

    if (!groups.length) {
      const err = new Error(
        employee_id
          ? 'No rota visits with hours found for this employee in the selected period'
          : 'No rota visits with hours found in the selected period'
      );
      err.statusCode = 400;
      throw err;
    }

    let created = 0;
    for (const g of groups) {
      const hours = r2(g.total_hours);
      const hourlyRate = g.hourly_rate != null ? Number(g.hourly_rate) : defHourly;
      const travelRate = g.travel_rate != null ? Number(g.travel_rate) : defTravel;
      const gross = r2(hours * hourlyRate);
      const travel = r2(hours * travelRate);
      const totalPayments = r2(gross + travel);
      const empName =
        g.carer_name ||
        `${g.first_name || ''} ${g.last_name || ''}`.trim() ||
        g.employee_id;

      const payslipNo = await generatePayslipNo(connection);
      await connection.query(
        `INSERT INTO payslips
           (payslip_no, period_id, employee_id, employee_name, period_start, period_end,
            total_hours, hourly_rate, gross_pay, travel_rate, travel_cost, total_payments,
            income_tax, national_insurance, employer_ni, other_deductions, total_deductions,
            net_pay, visit_count, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, ?, ?, 'draft')`,
        [
          payslipNo, period.id, g.employee_id, empName, startDate, endDate,
          hours, hourlyRate, gross, travelRate, travel, totalPayments,
          totalPayments, g.visit_count,
        ]
      );
      created += 1;
    }

    await connection.commit();
    return { period, payslips_created: created, rota_period_id };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

async function listPeriods() {
  const [rows] = await pool.query(
    `SELECT p.*,
            COUNT(s.id) AS payslip_count,
            COALESCE(SUM(s.net_pay), 0) AS total_net,
            COALESCE(SUM(s.total_hours), 0) AS total_hours
       FROM pay_periods p
       LEFT JOIN payslips s ON s.period_id = p.id
      GROUP BY p.id
      ORDER BY p.start_date DESC`
  );
  return rows;
}

async function listPayslips({ periodId } = {}) {
  const where = [];
  const params = [];
  if (periodId) {
    where.push('period_id = ?');
    params.push(periodId);
  }
  const sql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [rows] = await pool.query(
    `SELECT * FROM payslips ${sql} ORDER BY employee_name ASC`,
    params
  );
  return rows;
}

// First day of the UK tax year (6 April) that the given date falls in.
function taxYearStart(dateValue) {
  const ref = dateValue ? new Date(dateValue) : new Date();
  const m = ref.getMonth() + 1;
  const d = ref.getDate();
  const year = m > 4 || (m === 4 && d >= 6) ? ref.getFullYear() : ref.getFullYear() - 1;
  return `${year}-04-06`;
}

// Full payslip with employee + company details, pay period and Year-To-Date
// totals (for the template / printing).
async function getPayslip(id) {
  const [[slip]] = await pool.query(`SELECT * FROM payslips WHERE id = ? LIMIT 1`, [id]);
  if (!slip) return null;

  const [[employee]] = await pool.query(
    `SELECT employee_id, employee_no, first_name, last_name, email, phone,
            ni_number, utr, tax_code, ni_table, address, payment_method,
            bank_account_name, bank_account_number, sort_code
       FROM employees WHERE employee_id = ? LIMIT 1`,
    [slip.employee_id]
  );

  let period = null;
  if (slip.period_id) {
    const [[p]] = await pool.query(
      `SELECT id, name, period_no, start_date, end_date FROM pay_periods WHERE id = ? LIMIT 1`,
      [slip.period_id]
    );
    period = p || null;
  }

  // Tax Period from Rota Periods tab by payslip date (overrides sheet Week on pay_periods).
  const taxDate =
    toYmd(slip.pay_date) || toYmd(slip.period_end) || toYmd(period?.end_date) || toYmd(period?.start_date);
  const rotaTax = await findRotaPeriodForDate(taxDate);
  if (rotaTax && period) {
    period = {
      ...period,
      period_no: rotaTax.period_no,
      rota_period_name: rotaTax.name,
      rota_period_id: rotaTax.id,
    };
  } else if (rotaTax && !period) {
    period = {
      id: null,
      name: rotaTax.name,
      period_no: rotaTax.period_no,
      start_date: rotaTax.start_date,
      end_date: rotaTax.end_date,
      rota_period_name: rotaTax.name,
      rota_period_id: rotaTax.id,
    };
  }

  // Year-To-Date: sum this carer's payslips in the same tax year, up to and
  // including this slip's period end. Travel cost is non-taxable, so the
  // taxable gross uses gross_pay (hourly pay) only.
  const from = taxYearStart(slip.period_end);
  const [[ytd]] = await pool.query(
    `SELECT COALESCE(SUM(gross_pay), 0)          AS taxable_gross,
            COALESCE(SUM(income_tax), 0)         AS income_tax,
            COALESCE(SUM(national_insurance), 0) AS employee_ni,
            COALESCE(SUM(employer_ni), 0)        AS employer_ni
       FROM payslips
      WHERE employee_id = ? AND period_end BETWEEN ? AND ?`,
    [slip.employee_id, from, slip.period_end || from]
  );

  const company = await getCompany();
  // Prefer Payroll Period sheet snapshot on the payslip over employee master.
  const employeeMerged = {
    ...(employee || {}),
    employee_no: slip.employee_no || employee?.employee_no || null,
    tax_code: slip.tax_code || employee?.tax_code || null,
    ni_number: slip.ni_number || employee?.ni_number || null,
    ni_table: slip.ni_table || employee?.ni_table || null,
    address: slip.address || employee?.address || null,
  };
  return {
    ...slip,
    employee: employeeMerged,
    company,
    period,
    ytd,
  };
}

// Update the manually-entered deduction figures and recompute totals + net pay.
async function updatePayslip(id, data = {}) {
  const [[slip]] = await pool.query(`SELECT * FROM payslips WHERE id = ? LIMIT 1`, [id]);
  if (!slip) {
    const err = new Error('Payslip not found');
    err.statusCode = 404;
    throw err;
  }
  const pick = (key) =>
    data[key] !== undefined && data[key] !== '' ? r2(data[key]) : Number(slip[key]) || 0;

  const incomeTax = pick('income_tax');
  const nationalInsurance = pick('national_insurance');
  const employerNi = pick('employer_ni');
  const otherDeductions = pick('other_deductions');
  const totalDeductions = r2(incomeTax + nationalInsurance + otherDeductions);
  const netPay = r2(Number(slip.total_payments) - totalDeductions);

  await pool.query(
    `UPDATE payslips
        SET income_tax = ?, national_insurance = ?, employer_ni = ?,
            other_deductions = ?, total_deductions = ?, net_pay = ?
      WHERE id = ?`,
    [incomeTax, nationalInsurance, employerNi, otherDeductions, totalDeductions, netPay, id]
  );
  return getPayslip(id);
}

// A carer's own payslips (for their dashboard).
async function listForEmployee(employeeId) {
  if (!employeeId) return [];
  const [rows] = await pool.query(
    `SELECT s.*, p.name AS period_name, p.period_no
       FROM payslips s
       LEFT JOIN pay_periods p ON p.id = s.period_id
      WHERE s.employee_id = ?
      ORDER BY s.period_end DESC, s.created_at DESC`,
    [employeeId]
  );
  return rows;
}

// A single payslip, but only if it belongs to the given carer.
async function getForEmployee(employeeId, id) {
  const [[owner]] = await pool.query(
    `SELECT employee_id FROM payslips WHERE id = ? LIMIT 1`,
    [id]
  );
  if (!owner || owner.employee_id !== employeeId) return null;
  return getPayslip(id);
}

async function deletePeriod(id) {
  // payslips.period_id is ON DELETE SET NULL, so remove its payslips first.
  await pool.query(`DELETE FROM payslips WHERE period_id = ?`, [id]);
  const [result] = await pool.query(`DELETE FROM pay_periods WHERE id = ?`, [id]);
  return result.affectedRows > 0;
}

async function deletePayslip(id) {
  const [result] = await pool.query(`DELETE FROM payslips WHERE id = ?`, [id]);
  return result.affectedRows > 0;
}

async function deletePayslips(ids = []) {
  const list = [...new Set((ids || []).map(Number).filter(Boolean))];
  if (!list.length) {
    const err = new Error('Select at least one payslip');
    err.statusCode = 400;
    throw err;
  }
  const [result] = await pool.query(`DELETE FROM payslips WHERE id IN (?)`, [list]);
  return result.affectedRows || 0;
}

/**
 * Build a single payslip as a PDF buffer.
 * Returns { buffer, filename }.
 */
async function downloadPayslipPdf(id) {
  const slip = await getPayslip(id);
  if (!slip) {
    const err = new Error('Payslip not found');
    err.statusCode = 404;
    throw err;
  }
  const { payslipHtml } = require('./payslip-html');
  const { htmlToPdfBuffer } = require('../../utils/pdf');
  const buffer = await htmlToPdfBuffer(payslipHtml(slip));
  const safeNo = String(slip.payslip_no || `payslip-${id}`).replace(/[^\w.\-]+/g, '_');
  const namePart = String(slip.employee_name || 'employee')
    .replace(/[^\w.\- ]+/g, '_')
    .trim();
  return {
    buffer,
    filename: `${safeNo}_${namePart}.pdf`,
  };
}

/**
 * Build a zip of PDF payslips for the given ids.
 * Returns { buffer, filename, count }.
 */
async function downloadPayslipsZip(ids = []) {
  const list = [...new Set((ids || []).map(Number).filter(Boolean))];
  if (!list.length) {
    const err = new Error('Select at least one payslip');
    err.statusCode = 400;
    throw err;
  }

  const { payslipHtml } = require('./payslip-html');
  const { htmlToPdfBuffer } = require('../../utils/pdf');
  const { buildZipBuffer } = require('../../utils/zip');

  const files = [];
  for (const id of list) {
    const slip = await getPayslip(id);
    if (!slip) continue;
    const pdf = await htmlToPdfBuffer(payslipHtml(slip));
    const safeNo = String(slip.payslip_no || `payslip-${id}`).replace(/[^\w.\-]+/g, '_');
    const namePart = String(slip.employee_name || 'employee').replace(/[^\w.\- ]+/g, '_').trim();
    files.push({
      name: `${safeNo}_${namePart}.pdf`,
      content: pdf,
    });
  }

  if (!files.length) {
    const err = new Error('No payslips found for the selected ids');
    err.statusCode = 404;
    throw err;
  }

  const folder = `payslips_pdf_${new Date().toISOString().slice(0, 10)}`;
  const buffer = await buildZipBuffer(files, folder);
  return {
    buffer,
    filename: `${folder}.zip`,
    count: files.length,
  };
}

module.exports = {
  generate,
  generateFromPayrollPeriod,
  generateFromRota,
  rotaRangeForEmployee,
  listPeriods,
  listPayslips,
  getPayslip,
  updatePayslip,
  syncTaxPeriodsFromRota,
  listForEmployee,
  getForEmployee,
  deletePeriod,
  deletePayslip,
  deletePayslips,
  downloadPayslipPdf,
  downloadPayslipsZip,
};
