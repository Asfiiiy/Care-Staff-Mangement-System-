const privateVisitsService = require('./private-visits.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function list(req, res) {
  try {
    const result = await privateVisitsService.findAll({
      search: req.query.search,
      from: req.query.from,
      to: req.query.to,
      privateClientId: req.query.privateClientId,
      page: req.query.page,
      pageSize: req.query.pageSize,
    });
    return success(res, result, 'P C Rota visits retrieved successfully');
  } catch (err) {
    logger.error('List private visits failed:', err.message);
    return error(res, err.message || 'Failed to retrieve P C Rota', err.statusCode || 500);
  }
}

async function getOne(req, res) {
  try {
    const row = await privateVisitsService.findById(req.params.id);
    if (!row || !row.is_active) return error(res, 'Visit not found', 404);
    return success(res, row, 'Visit retrieved successfully');
  } catch (err) {
    logger.error('Get private visit failed:', err.message);
    return error(res, err.message || 'Failed to retrieve visit', err.statusCode || 500);
  }
}

async function update(req, res) {
  try {
    const row = await privateVisitsService.update(req.params.id, req.body);
    if (!row) return error(res, 'Visit not found', 404);
    return success(res, row, 'Visit updated successfully');
  } catch (err) {
    logger.error('Update private visit failed:', err.message);
    return error(res, err.message || 'Failed to update visit', err.statusCode || 500);
  }
}

async function remove(req, res) {
  try {
    const ok = await privateVisitsService.remove(req.params.id);
    if (!ok) return error(res, 'Visit not found', 404);
    return success(res, { id: req.params.id }, 'Visit deactivated');
  } catch (err) {
    logger.error('Delete private visit failed:', err.message);
    return error(res, err.message || 'Failed to delete visit', err.statusCode || 500);
  }
}

async function bulkRemove(req, res) {
  try {
    const ids = req.body?.ids;
    if (Array.isArray(ids) && ids.length) {
      const deleted = await privateVisitsService.removeMany(ids);
      return success(res, { deleted }, `${deleted} visit(s) deactivated`);
    }
    // Delete all matching current filters (or all active if no filters).
    const deleted = await privateVisitsService.removeByFilter({
      search: req.body?.search,
      from: req.body?.from,
      to: req.body?.to,
      privateClientId: req.body?.privateClientId,
    });
    return success(res, { deleted }, `${deleted} visit(s) deactivated`);
  } catch (err) {
    logger.error('Bulk delete private visits failed:', err.message);
    return error(res, err.message || 'Failed to delete visits', err.statusCode || 500);
  }
}

module.exports = { list, getOne, update, remove, bulkRemove };
