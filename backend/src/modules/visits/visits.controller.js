const visitsService = require('./visits.service');
const authService = require('../auth/auth.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

function isAdminUser(me) {
  return me?.role?.is_system === true || me?.role?.name === 'Admin';
}

async function list(req, res) {
  try {
    const result = await visitsService.list(req.query);
    return success(res, result, 'Visits retrieved successfully');
  } catch (err) {
    logger.error('List visits failed:', err.message);
    return error(res, err.message || 'Failed to retrieve visits', err.statusCode || 500);
  }
}

async function stats(req, res) {
  try {
    const result = await visitsService.stats(req.query);
    return success(res, result, 'Visit stats retrieved successfully');
  } catch (err) {
    logger.error('Visit stats failed:', err.message);
    return error(res, err.message || 'Failed to retrieve visit stats', err.statusCode || 500);
  }
}

async function periods(req, res) {
  try {
    const result = await visitsService.listPeriods();
    return success(res, result, 'Visit periods retrieved successfully');
  } catch (err) {
    logger.error('Visit periods failed:', err.message);
    return error(res, err.message || 'Failed to retrieve visit periods', err.statusCode || 500);
  }
}

// The logged-in carer's own visits (no special permission required).
// Always scoped to the current admin-assigned period (never previous periods).
async function mine(req, res) {
  try {
    const me = await authService.me(req.user.id);
    if (!me.linked_employee_id) {
      return success(
        res,
        { rows: [], linked: false, total: 0, page: 1, pageSize: 50, totalPages: 1, totalHours: 0 },
        'This login is not linked to a carer record'
      );
    }
    const current = await visitsService.resolveCurrentPeriodForCarer(me.linked_employee_id);
    if (!current?.id) {
      return success(
        res,
        {
          rows: [],
          linked: true,
          carer_name: me.carer_name,
          total: 0,
          page: 1,
          pageSize: Number(req.query.pageSize) || 50,
          totalPages: 1,
          totalHours: 0,
          period: null,
        },
        'No current period assigned'
      );
    }
    const result = await visitsService.listForCarer({
      employeeId: me.linked_employee_id,
      date: req.query.date,
      from: req.query.from,
      to: req.query.to,
      rotaPeriodId: current.id,
      page: req.query.page,
      pageSize: req.query.pageSize,
    });
    return success(
      res,
      { ...result, linked: true, carer_name: me.carer_name, period: current },
      'My visits retrieved'
    );
  } catch (err) {
    logger.error('My visits failed:', err.message);
    return error(res, err.message || 'Failed to retrieve your visits', err.statusCode || 500);
  }
}

async function myPeriods(req, res) {
  try {
    const me = await authService.me(req.user.id);
    if (!me.linked_employee_id) {
      return success(res, { periods: [], current: null }, 'No linked carer');
    }
    const current = await visitsService.resolveCurrentPeriodForCarer(me.linked_employee_id);
    // Employees only see the current assigned period — never previous ones.
    return success(
      res,
      { periods: current ? [current] : [], current },
      'My rota periods retrieved'
    );
  } catch (err) {
    logger.error('My visit periods failed:', err.message);
    return error(res, err.message || 'Failed to retrieve periods', err.statusCode || 500);
  }
}

// Update a visit status. Carers can complete their own; admins can do anything.
async function setStatus(req, res) {
  try {
    const { status } = req.body;
    const visit = await visitsService.getById(req.params.id);
    if (!visit) return error(res, 'Visit not found', 404);

    const me = await authService.me(req.user.id);
    const admin = isAdminUser(me);

    if (!admin) {
      // Carer may only update their own visit, and only mark it completed.
      if (visit.employee_id !== me.linked_employee_id) {
        return error(res, 'You can only update your own visits', 403);
      }
      if (status !== 'completed') {
        return error(res, 'You can only mark a visit as completed', 403);
      }
    }

    const updated = await visitsService.setStatus(req.params.id, status, req.user.id);
    return success(res, updated, 'Visit status updated');
  } catch (err) {
    logger.error('Set visit status failed:', err.message);
    return error(res, err.message || 'Failed to update visit', err.statusCode || 500);
  }
}

// Manually assign / create a visit (admin / visits.create).
async function create(req, res) {
  try {
    const result = await visitsService.create(req.body);
    return success(res, result, 'Visit assigned', 201);
  } catch (err) {
    logger.error('Create visit failed:', err.message);
    return error(res, err.message || 'Failed to assign visit', err.statusCode || 500);
  }
}

// Edit a visit's schedule (admin / visits.update).
async function update(req, res) {
  try {
    const result = await visitsService.update(req.params.id, req.body);
    return success(res, result, 'Visit updated');
  } catch (err) {
    logger.error('Update visit failed:', err.message);
    return error(res, err.message || 'Failed to update visit', err.statusCode || 500);
  }
}

// Delete one visit (admin / visits.delete).
async function remove(req, res) {
  try {
    const ok = await visitsService.remove(req.params.id);
    if (!ok) return error(res, 'Visit not found', 404);
    return success(res, null, 'Visit deleted');
  } catch (err) {
    logger.error('Delete visit failed:', err.message);
    return error(res, err.message || 'Failed to delete visit', err.statusCode || 500);
  }
}

// Bulk delete visits matching filters (admin / visits.delete).
async function bulkRemove(req, res) {
  try {
    const deleted = await visitsService.removeMany(req.body || {});
    return success(res, { deleted }, `${deleted} visit(s) deleted`);
  } catch (err) {
    logger.error('Bulk delete visits failed:', err.message);
    return error(res, err.message || 'Failed to delete visits', err.statusCode || 500);
  }
}

/** PDF export for selected period (+ optional employee filter).
 *  Multiple staff → ZIP of one PDF per employee.
 */
async function exportPdf(req, res) {
  try {
    const { sendPdf } = require('../../utils/pdf');
    const { sendZip } = require('../../utils/zip');
    const body = req.body || {};
    const query = req.query || {};
    const rotaPeriodId = body.rotaPeriodId ?? body.rota_period_id ?? query.rotaPeriodId;
    let employeeIds =
      body.employeeIds ?? body.employee_ids ?? query.employeeIds ?? query.employeeId;
    if (typeof employeeIds === 'string') {
      employeeIds = employeeIds
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    const result = await visitsService.exportPdf({ rotaPeriodId, employeeIds });
    if (result.contentType === 'application/zip') {
      return sendZip(res, result.buffer, result.filename);
    }
    return sendPdf(res, result.buffer, result.filename);
  } catch (err) {
    logger.error('Rota PDF export failed:', err.message);
    return error(res, err.message || 'Failed to export rota PDF', err.statusCode || 500);
  }
}

module.exports = {
  list,
  stats,
  periods,
  mine,
  myPeriods,
  setStatus,
  create,
  update,
  remove,
  bulkRemove,
  exportPdf,
};
