const templateService = require('./invoice-template.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function get(req, res) {
  try {
    const row = await templateService.getSettings();
    return success(res, row, 'Invoice template settings retrieved');
  } catch (err) {
    logger.error('Get invoice template failed:', err.message);
    return error(res, err.message || 'Failed to get invoice template', err.statusCode || 500);
  }
}

async function update(req, res) {
  try {
    const row = await templateService.updateSettings(req.body);
    return success(res, row, 'Invoice template settings saved');
  } catch (err) {
    logger.error('Update invoice template failed:', err.message);
    return error(res, err.message || 'Failed to update invoice template', err.statusCode || 500);
  }
}

module.exports = { get, update };
