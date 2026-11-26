const pool = require('../../config/db');

async function getStats() {
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;

  const [[employees]] = await pool.query(
    `SELECT COUNT(*) AS count FROM employees WHERE is_active = 1`
  );

  const [[presentToday]] = await pool.query(
    `SELECT COUNT(*) AS count
       FROM attendance_records
      WHERE date = ? AND status = 'P'`,
    [today]
  );

  const [[payrollMtd]] = await pool.query(
    `SELECT COALESCE(SUM(gross_pay), 0) AS total
       FROM payslips
      WHERE period_end >= ? AND period_end <= LAST_DAY(?)`,
    [monthStart, today]
  );

  const [[openInvoices]] = await pool.query(
    `SELECT COUNT(*) AS count
       FROM client_invoices
      WHERE status = 'draft'`
  );

  return {
    employees: Number(employees.count) || 0,
    present_today: Number(presentToday.count) || 0,
    payroll_mtd: Number(payrollMtd.total) || 0,
    open_invoices: Number(openInvoices.count) || 0,
  };
}

module.exports = { getStats };
