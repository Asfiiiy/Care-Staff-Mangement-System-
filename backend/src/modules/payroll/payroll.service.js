const pool = require('../../config/db');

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
 * Generate payslips for a pay period by aggregating care_visits hours.
 *  - For all carers in a date range, OR
 *  - For a single carer (employee_id). When generating for one carer and no
 *    dates are given, we use that carer's own rota span. Generating for one
 *    carer only replaces that carer's payslip (others are untouched).
 */
async function generate({ name, start_date, end_date, period_no, employee_id }) {
  // For a single carer, fall back to their rota's own date span.
  if (employee_id && (!start_date || !end_date)) {
    const range = await rotaRangeForEmployee(employee_id);
    start_date = start_date || range.from;
    end_date = end_date || range.to;
    if (!start_date || !end_date) {
      const err = new Error('This carer has no rota visits to generate from');
      err.statusCode = 400;
      throw err;
    }
  }
  if (!start_date || !end_date) {
    const err = new Error('start_date and end_date are required');
    err.statusCode = 400;
    throw err;
  }

  const company = await getCompany();
  const defHourly = Number(company.default_hourly_rate) || 14.8;
  const defTravel = Number(company.default_travel_rate) || 0.2;
  const periodName =
    name || `Period ${start_date} to ${end_date}`;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Upsert the pay period (unique on start+end).
    await connection.query(
      `INSERT INTO pay_periods (name, period_no, start_date, end_date, status)
       VALUES (?, ?, ?, ?, 'processed')
       ON DUPLICATE KEY UPDATE name = VALUES(name),
         period_no = VALUES(period_no), status = 'processed'`,
      [periodName, period_no || null, start_date, end_date]
    );
    const [[period]] = await connection.query(
      `SELECT * FROM pay_periods WHERE start_date = ? AND end_date = ? LIMIT 1`,
      [start_date, end_date]
    );

    // Replace prior payslips: just this carer's when scoped, else all.
    if (employee_id) {
      await connection.query(
        `DELETE FROM payslips WHERE period_id = ? AND employee_id = ?`,
        [period.id, employee_id]
      );
    } else {
      await connection.query(`DELETE FROM payslips WHERE period_id = ?`, [period.id]);
    }

    // Aggregate hours per carer within the date range (optionally one carer).
    // Carers are paid only for visits they actually COMPLETED.
    const [groups] = await connection.query(
      `SELECT v.employee_id,
              MAX(v.carer_name) AS carer_name,
              SUM(v.hours) AS total_hours,
              COUNT(*) AS visit_count,
              e.first_name, e.last_name, e.hourly_rate, e.travel_rate
         FROM care_visits v
         JOIN employees e ON e.employee_id = v.employee_id
        WHERE v.visit_date BETWEEN ? AND ?
          AND v.employee_id IS NOT NULL
          AND v.status = 'completed'
          ${employee_id ? 'AND v.employee_id = ?' : ''}
        GROUP BY v.employee_id, e.first_name, e.last_name, e.hourly_rate, e.travel_rate
        ORDER BY e.first_name, e.last_name`,
      employee_id ? [start_date, end_date, employee_id] : [start_date, end_date]
    );

    let created = 0;
    for (const g of groups) {
      const hours = r2(g.total_hours);
      const hourlyRate = g.hourly_rate != null ? Number(g.hourly_rate) : defHourly;
      const travelRate = g.travel_rate != null ? Number(g.travel_rate) : defTravel;
      const gross = r2(hours * hourlyRate);
      const travel = r2(hours * travelRate);
      const totalPayments = r2(gross + travel);
      const name =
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
          payslipNo, period.id, g.employee_id, name, start_date, end_date,
          hours, hourlyRate, gross, travelRate, travel, totalPayments,
          totalPayments, g.visit_count,
        ]
      );
      created += 1;
    }

    await connection.commit();
    return { period, payslips_created: created };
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
  return { ...slip, employee: employee || null, company, period, ytd };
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

module.exports = {
  generate,
  rotaRangeForEmployee,
  listPeriods,
  listPayslips,
  getPayslip,
  updatePayslip,
  listForEmployee,
  getForEmployee,
  deletePeriod,
};
