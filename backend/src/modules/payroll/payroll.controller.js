const payrollService = require('./payroll.service');
const authService = require('../auth/auth.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function generate(req, res) {
  try {
    const result = await payrollService.generate(req.body);
    return success(res, result, `${result.payslips_created} payslip(s) generated`, 201);
  } catch (err) {
    logger.error('Generate payroll failed:', err.message);
    return error(res, err.message || 'Failed to generate payroll', err.statusCode || 500);
  }
}

async function listPeriods(req, res) {
  try {
    const result = await payrollService.listPeriods();
    return success(res, result, 'Pay periods retrieved');
  } catch (err) {
    logger.error('List periods failed:', err.message);
    return error(res, err.message || 'Failed to list pay periods', err.statusCode || 500);
  }
}

async function listPayslips(req, res) {
  try {
    const result = await payrollService.listPayslips({ periodId: req.query.periodId });
    return success(res, result, 'Payslips retrieved');
  } catch (err) {
    logger.error('List payslips failed:', err.message);
    return error(res, err.message || 'Failed to list payslips', err.statusCode || 500);
  }
}

async function getPayslip(req, res) {
  try {
    const slip = await payrollService.getPayslip(req.params.id);
    if (!slip) return error(res, 'Payslip not found', 404);
    return success(res, slip, 'Payslip retrieved');
  } catch (err) {
    logger.error('Get payslip failed:', err.message);
    return error(res, err.message || 'Failed to get payslip', err.statusCode || 500);
  }
}

// The logged-in carer's own payslips (no payroll permission required).
async function mine(req, res) {
  try {
    const me = await authService.me(req.user.id);
    if (!me.linked_employee_id) {
      return success(res, { rows: [], linked: false }, 'This login is not linked to a carer record');
    }
    const rows = await payrollService.listForEmployee(me.linked_employee_id);
    return success(res, { rows, linked: true, carer_name: me.carer_name }, 'My payslips retrieved');
  } catch (err) {
    logger.error('My payslips failed:', err.message);
    return error(res, err.message || 'Failed to retrieve your payslips', err.statusCode || 500);
  }
}

// A single payslip belonging to the logged-in carer.
async function mineOne(req, res) {
  try {
    const me = await authService.me(req.user.id);
    if (!me.linked_employee_id) return error(res, 'Not linked to a carer record', 403);
    const slip = await payrollService.getForEmployee(me.linked_employee_id, req.params.id);
    if (!slip) return error(res, 'Payslip not found', 404);
    return success(res, slip, 'Payslip retrieved');
  } catch (err) {
    logger.error('Get my payslip failed:', err.message);
    return error(res, err.message || 'Failed to get payslip', err.statusCode || 500);
  }
}

async function updatePayslip(req, res) {
  try {
    const slip = await payrollService.updatePayslip(req.params.id, req.body);
    return success(res, slip, 'Payslip updated');
  } catch (err) {
    logger.error('Update payslip failed:', err.message);
    return error(res, err.message || 'Failed to update payslip', err.statusCode || 500);
  }
}

async function deletePeriod(req, res) {
  try {
    const ok = await payrollService.deletePeriod(req.params.id);
    if (!ok) return error(res, 'Pay period not found', 404);
    return success(res, null, 'Pay period deleted');
  } catch (err) {
    logger.error('Delete period failed:', err.message);
    return error(res, err.message || 'Failed to delete pay period', err.statusCode || 500);
  }
}

module.exports = {
  generate,
  listPeriods,
  listPayslips,
  getPayslip,
  updatePayslip,
  mine,
  mineOne,
  deletePeriod,
};
