/** Staff who may see the Payroll (my payslips) nav and /my-payslips routes. */
export const STAFF_PAYROLL_ALLOWED_EMAILS = ['hassan0114'];

export function canAccessStaffPayroll(user) {
  if (!user) return false;
  const email = String(user.email || '').trim().toLowerCase();
  return STAFF_PAYROLL_ALLOWED_EMAILS.includes(email);
}
