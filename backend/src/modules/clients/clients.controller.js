const { validationResult } = require('express-validator');
const clientsService = require('./clients.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function list(req, res) {
  try {
    const rows = await clientsService.findAll({ search: req.query.search });
    return success(res, rows, 'Clients retrieved successfully');
  } catch (err) {
    logger.error('List clients failed:', err.message);
    return error(res, err.message || 'Failed to retrieve clients', err.statusCode || 500);
  }
}

async function getOne(req, res) {
  try {
    const client = await clientsService.findByClientId(req.params.id);
    if (!client) return error(res, 'Client not found', 404);
    return success(res, client, 'Client retrieved successfully');
  } catch (err) {
    logger.error('Get client failed:', err.message);
    return error(res, err.message || 'Failed to retrieve client', err.statusCode || 500);
  }
}

async function create(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return error(res, 'Validation failed', 422, errors.array());
    const client = await clientsService.create(req.body);
    return success(res, client, 'Client created successfully', 201);
  } catch (err) {
    logger.error('Create client failed:', err.message);
    return error(res, err.message || 'Failed to create client', err.statusCode || 500);
  }
}

async function update(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return error(res, 'Validation failed', 422, errors.array());
    const client = await clientsService.update(req.params.id, req.body);
    if (!client) return error(res, 'Client not found', 404);
    return success(res, client, 'Client updated successfully');
  } catch (err) {
    logger.error('Update client failed:', err.message);
    return error(res, err.message || 'Failed to update client', err.statusCode || 500);
  }
}

async function remove(req, res) {
  try {
    const client = await clientsService.remove(req.params.id);
    if (!client) return error(res, 'Client not found', 404);
    return success(res, client, 'Client deactivated successfully');
  } catch (err) {
    logger.error('Delete client failed:', err.message);
    return error(res, err.message || 'Failed to delete client', err.statusCode || 500);
  }
}

async function bulkRemove(req, res) {
  try {
    const ids = req.body?.ids;
    if (!Array.isArray(ids) || !ids.length) {
      return error(res, 'ids must be a non-empty array', 400);
    }
    const deleted = await clientsService.bulkRemove(ids);
    return success(res, { deleted }, `${deleted} client(s) deactivated`);
  } catch (err) {
    logger.error('Bulk delete clients failed:', err.message);
    return error(res, err.message || 'Failed to delete clients', err.statusCode || 500);
  }
}

module.exports = { list, getOne, create, update, remove, bulkRemove };
