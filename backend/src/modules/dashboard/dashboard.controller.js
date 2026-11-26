const dashboardService = require('./dashboard.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function stats(req, res) {
  try {
    const result = await dashboardService.getStats();
    return success(res, result, 'Dashboard stats retrieved successfully');
  } catch (err) {
    logger.error('Dashboard stats failed:', err.message);
    return error(res, err.message || 'Failed to retrieve dashboard stats', err.statusCode || 500);
  }
}

module.exports = { stats };
