const payrollPeriodService = require('./payroll-period.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function list(req, res) {
  try {
    const result = await payrollPeriodService.findAll({
      search: req.query.search,
      importId: req.query.importId,
      page: req.query.page,
      pageSize: req.query.pageSize,
    });
    return success(res, result, 'Payroll Period rows retrieved successfully');
  } catch (err) {
    logger.error('List payroll period failed:', err.message);
    return error(res, err.message || 'Failed to retrieve Payroll Period', err.statusCode || 500);
  }
}

async function listImports(req, res) {
  try {
    const rows = await payrollPeriodService.listImports();
    return success(res, rows, 'Payroll Period imports retrieved successfully');
  } catch (err) {
    logger.error('List payroll period imports failed:', err.message);
    return error(res, err.message || 'Failed to retrieve imports', err.statusCode || 500);
  }
}

async function getOne(req, res) {
  try {
    const row = await payrollPeriodService.findById(req.params.id);
    if (!row || !row.is_active) return error(res, 'Row not found', 404);
    return success(res, row, 'Payroll Period row retrieved successfully');
  } catch (err) {
    logger.error('Get payroll period row failed:', err.message);
    return error(res, err.message || 'Failed to retrieve row', err.statusCode || 500);
  }
}

async function create(req, res) {
  try {
    const row = await payrollPeriodService.create(req.body || {});
    return success(res, row, 'Payroll Period row created', 201);
  } catch (err) {
    logger.error('Create payroll period row failed:', err.message);
    return error(res, err.message || 'Failed to create row', err.statusCode || 500);
  }
}

async function update(req, res) {
  try {
    const row = await payrollPeriodService.update(req.params.id, req.body || {});
    return success(res, row, 'Payroll Period row updated');
  } catch (err) {
    logger.error('Update payroll period row failed:', err.message);
    return error(res, err.message || 'Failed to update row', err.statusCode || 500);
  }
}

async function remove(req, res) {
  try {
    const ok = await payrollPeriodService.remove(req.params.id);
    if (!ok) return error(res, 'Row not found', 404);
    return success(res, { id: req.params.id }, 'Row deleted');
  } catch (err) {
    logger.error('Delete payroll period row failed:', err.message);
    return error(res, err.message || 'Failed to delete row', err.statusCode || 500);
  }
}

async function bulkRemove(req, res) {
  try {
    const { ids, importId } = req.body || {};
    let deleted = 0;
    if (importId) {
      deleted = await payrollPeriodService.removeByImport(importId);
    } else if (Array.isArray(ids) && ids.length) {
      deleted = await payrollPeriodService.removeMany(ids.map(Number).filter(Boolean));
    } else {
      return error(res, 'Provide ids or importId', 400);
    }
    return success(res, { deleted }, 'Rows deleted');
  } catch (err) {
    logger.error('Bulk delete payroll period failed:', err.message);
    return error(res, err.message || 'Failed to delete rows', err.statusCode || 500);
  }
}

module.exports = { list, listImports, getOne, create, update, remove, bulkRemove };
