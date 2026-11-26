const { validationResult } = require('express-validator');
const employeesService = require('./employees.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function list(req, res) {
  try {
    const { search, department, is_active, attendance } = req.query;
    const employees = await employeesService.findAll({
      search,
      department,
      is_active,
      attendance,
      utr: req.query.utr,
    });
    return success(res, employees, 'Employees retrieved successfully');
  } catch (err) {
    logger.error('List employees failed:', err.message);
    return error(res, err.message || 'Failed to retrieve employees', err.statusCode || 500);
  }
}

async function getOne(req, res) {
  try {
    const employee = await employeesService.findByEmployeeId(req.params.id);
    if (!employee) {
      return error(res, 'Employee not found', 404);
    }
    return success(res, employee, 'Employee retrieved successfully');
  } catch (err) {
    logger.error('Get employee failed:', err.message);
    return error(res, err.message || 'Failed to retrieve employee', err.statusCode || 500);
  }
}

async function create(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return error(res, 'Validation failed', 422, errors.array());
    }

    const employee = await employeesService.create(req.body);
    return success(res, employee, 'Employee created successfully', 201);
  } catch (err) {
    logger.error('Create employee failed:', err.message);
    return error(res, err.message || 'Failed to create employee', err.statusCode || 500);
  }
}

async function update(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return error(res, 'Validation failed', 422, errors.array());
    }

    const employee = await employeesService.update(req.params.id, req.body);
    if (!employee) {
      return error(res, 'Employee not found', 404);
    }
    return success(res, employee, 'Employee updated successfully');
  } catch (err) {
    logger.error('Update employee failed:', err.message);
    return error(res, err.message || 'Failed to update employee', err.statusCode || 500);
  }
}

async function remove(req, res) {
  try {
    const employee = await employeesService.softDelete(req.params.id);
    if (!employee) {
      return error(res, 'Employee not found', 404);
    }
    return success(res, employee, 'Employee deactivated successfully');
  } catch (err) {
    logger.error('Delete employee failed:', err.message);
    return error(res, err.message || 'Failed to delete employee', err.statusCode || 500);
  }
}

async function setAttendance(req, res) {
  try {
    const enabled = req.body?.enabled === true || req.body?.enabled === 1 || req.body?.enabled === '1';
    const employee = await employeesService.setAttendanceEnabled(req.params.id, enabled);
    if (!employee) return error(res, 'Employee not found', 404);
    return success(
      res,
      employee,
      enabled ? 'Added to attendance' : 'Removed from attendance'
    );
  } catch (err) {
    logger.error('Set attendance flag failed:', err.message);
    return error(res, err.message || 'Failed to update attendance flag', err.statusCode || 500);
  }
}

async function setUtr(req, res) {
  try {
    const enabled = req.body?.enabled === true || req.body?.enabled === 1 || req.body?.enabled === '1';
    const employee = await employeesService.setUtrEnabled(req.params.id, enabled);
    if (!employee) return error(res, 'Employee not found', 404);
    return success(res, employee, enabled ? 'Added to UTR' : 'Removed from UTR');
  } catch (err) {
    logger.error('Set UTR flag failed:', err.message);
    return error(res, err.message || 'Failed to update UTR flag', err.statusCode || 500);
  }
}

async function bulkRemove(req, res) {
  try {
    const ids = req.body?.ids;
    if (!Array.isArray(ids) || ids.length === 0) {
      return error(res, 'ids must be a non-empty array of employee_id values', 400);
    }
    const deleted = await employeesService.bulkRemove(ids);
    return success(res, { deleted }, `${deleted} employee(s) deleted`);
  } catch (err) {
    logger.error('Bulk delete employees failed:', err.message);
    return error(res, err.message || 'Failed to delete employees', err.statusCode || 500);
  }
}

module.exports = { list, getOne, create, update, setAttendance, setUtr, remove, bulkRemove };
