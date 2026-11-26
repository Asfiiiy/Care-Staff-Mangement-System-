const attendanceService = require('./attendance.service');
const authService = require('../auth/auth.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function grid(req, res) {
  try {
    const result = await attendanceService.grid({
      employeeIds: req.query.employeeIds,
      from: req.query.from,
      to: req.query.to,
      rotaPeriodId: req.query.rotaPeriodId,
    });
    return success(res, result, 'Attendance retrieved');
  } catch (err) {
    logger.error('Attendance grid failed:', err.message);
    return error(res, err.message || 'Failed to retrieve attendance', err.statusCode || 500);
  }
}

async function generate(req, res) {
  try {
    const result = await attendanceService.generate({
      employeeIds: req.body.employeeIds,
      from: req.body.from,
      to: req.body.to,
      rotaPeriodId: req.body.rotaPeriodId,
    });
    return success(res, result, 'Attendance generated from visits');
  } catch (err) {
    logger.error('Attendance generate failed:', err.message);
    return error(res, err.message || 'Failed to generate attendance', err.statusCode || 500);
  }
}

async function rotaRange(req, res) {
  try {
    const result = await attendanceService.rotaRange({
      employeeIds: req.query.employeeIds,
      rotaPeriodId: req.query.rotaPeriodId,
    });
    return success(res, result, 'Rota range retrieved');
  } catch (err) {
    logger.error('Attendance rota range failed:', err.message);
    return error(res, err.message || 'Failed to retrieve rota range', err.statusCode || 500);
  }
}

async function setCell(req, res) {
  try {
    const result = await attendanceService.setCell(req.body);
    return success(res, result, 'Attendance updated');
  } catch (err) {
    logger.error('Attendance set cell failed:', err.message);
    return error(res, err.message || 'Failed to update attendance', err.statusCode || 500);
  }
}

// The logged-in carer's own attendance (no special permission required).
async function mine(req, res) {
  try {
    const me = await authService.me(req.user.id);
    if (!me.linked_employee_id) {
      return success(
        res,
        { records: [], linked: false },
        'This login is not linked to a carer record'
      );
    }
    const result = await attendanceService.listForEmployee({
      employeeId: me.linked_employee_id,
      from: req.query.from,
      to: req.query.to,
    });
    return success(
      res,
      { ...result, linked: true, carer_name: me.carer_name },
      'My attendance retrieved'
    );
  } catch (err) {
    logger.error('My attendance failed:', err.message);
    return error(res, err.message || 'Failed to retrieve your attendance', err.statusCode || 500);
  }
}

module.exports = { grid, generate, setCell, mine, rotaRange };
