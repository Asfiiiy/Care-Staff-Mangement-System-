/** Staff logins allowed to use /payroll/mine* (own payslips only). */
const STAFF_PAYROLL_ALLOWED_EMAILS = ['hassan0114'];

function canAccessStaffPayroll(user) {
  if (!user) return false;
  const email = String(user.email || '').trim().toLowerCase();
  return STAFF_PAYROLL_ALLOWED_EMAILS.includes(email);
}

module.exports = { STAFF_PAYROLL_ALLOWED_EMAILS, canAccessStaffPayroll };
