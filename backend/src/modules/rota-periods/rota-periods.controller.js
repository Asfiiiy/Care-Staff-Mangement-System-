const service = require('./rota-periods.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function list(req, res) {
  try {
    const rows = await service.findAll();
    return success(res, rows, 'Rota periods retrieved');
  } catch (err) {
    logger.error('List rota periods failed:', err.message);
    return error(res, err.message || 'Failed to list rota periods', err.statusCode || 500);
  }
}

async function current(req, res) {
  try {
    const row = await service.findCurrent();
    return success(res, row, row ? 'Current rota period' : 'No current period');
  } catch (err) {
    logger.error('Current rota period failed:', err.message);
    return error(res, err.message || 'Failed to get current period', err.statusCode || 500);
  }
}

async function create(req, res) {
  try {
    const { period_no, name, start_date, end_date } = req.body;
    if (!period_no || !name || !start_date || !end_date) {
      return error(res, 'period_no, name, start_date and end_date are required', 400);
    }
    const row = await service.create({ period_no, name, start_date, end_date });
    return success(res, row, 'Rota period created', 201);
  } catch (err) {
    logger.error('Create rota period failed:', err.message);
    return error(res, err.message || 'Failed to create rota period', err.statusCode || 500);
  }
}

async function update(req, res) {
  try {
    const row = await service.update(req.params.id, req.body);
    if (!row) return error(res, 'Rota period not found', 404);
    return success(res, row, 'Rota period updated');
  } catch (err) {
    logger.error('Update rota period failed:', err.message);
    return error(res, err.message || 'Failed to update rota period', err.statusCode || 500);
  }
}

async function remove(req, res) {
  try {
    const ok = await service.remove(req.params.id);
    if (!ok) return error(res, 'Rota period not found', 404);
    return success(res, null, 'Rota period deleted');
  } catch (err) {
    logger.error('Delete rota period failed:', err.message);
    return error(res, err.message || 'Failed to delete rota period', err.statusCode || 500);
  }
}

module.exports = { list, current, create, update, remove };
