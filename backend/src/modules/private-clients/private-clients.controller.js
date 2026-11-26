const { validationResult } = require('express-validator');
const privateClientsService = require('./private-clients.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function list(req, res) {
  try {
    const rows = await privateClientsService.findAll({ search: req.query.search });
    return success(res, rows, 'Private clients retrieved successfully');
  } catch (err) {
    logger.error('List private clients failed:', err.message);
    return error(res, err.message || 'Failed to retrieve private clients', err.statusCode || 500);
  }
}

async function getOne(req, res) {
  try {
    const client = await privateClientsService.findById(req.params.id);
    if (!client) return error(res, 'Private client not found', 404);
    return success(res, client, 'Private client retrieved successfully');
  } catch (err) {
    logger.error('Get private client failed:', err.message);
    return error(res, err.message || 'Failed to retrieve private client', err.statusCode || 500);
  }
}

async function create(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return error(res, 'Validation failed', 422, errors.array());
    const client = await privateClientsService.create(req.body);
    return success(res, client, 'Private client created successfully', 201);
  } catch (err) {
    logger.error('Create private client failed:', err.message);
    return error(res, err.message || 'Failed to create private client', err.statusCode || 500);
  }
}

async function update(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return error(res, 'Validation failed', 422, errors.array());
    const client = await privateClientsService.update(req.params.id, req.body);
    if (!client) return error(res, 'Private client not found', 404);
    return success(res, client, 'Private client updated successfully');
  } catch (err) {
    logger.error('Update private client failed:', err.message);
    return error(res, err.message || 'Failed to update private client', err.statusCode || 500);
  }
}

async function remove(req, res) {
  try {
    const client = await privateClientsService.remove(req.params.id);
    if (!client) return error(res, 'Private client not found', 404);
    return success(res, client, 'Private client deactivated successfully');
  } catch (err) {
    logger.error('Delete private client failed:', err.message);
    return error(res, err.message || 'Failed to delete private client', err.statusCode || 500);
  }
}

module.exports = { list, getOne, create, update, remove };
