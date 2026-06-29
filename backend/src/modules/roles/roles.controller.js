const { validationResult } = require('express-validator');
const rolesService = require('./roles.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function list(req, res) {
  try {
    const roles = await rolesService.findAll();
    return success(res, roles, 'Roles retrieved successfully');
  } catch (err) {
    logger.error('List roles failed:', err.message);
    return error(res, err.message || 'Failed to retrieve roles', err.statusCode || 500);
  }
}

async function getOne(req, res) {
  try {
    const role = await rolesService.findById(req.params.id);
    if (!role) {
      return error(res, 'Role not found', 404);
    }
    return success(res, role, 'Role retrieved successfully');
  } catch (err) {
    logger.error('Get role failed:', err.message);
    return error(res, err.message || 'Failed to retrieve role', err.statusCode || 500);
  }
}

async function create(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return error(res, 'Validation failed', 422, errors.array());
    }

    const role = await rolesService.create(req.body);
    return success(res, role, 'Role created successfully', 201);
  } catch (err) {
    logger.error('Create role failed:', err.message);
    return error(res, err.message || 'Failed to create role', err.statusCode || 500);
  }
}

async function update(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return error(res, 'Validation failed', 422, errors.array());
    }

    const role = await rolesService.update(req.params.id, req.body);
    if (!role) {
      return error(res, 'Role not found', 404);
    }
    return success(res, role, 'Role updated successfully');
  } catch (err) {
    logger.error('Update role failed:', err.message);
    return error(res, err.message || 'Failed to update role', err.statusCode || 500);
  }
}

async function remove(req, res) {
  try {
    const deleted = await rolesService.remove(req.params.id);
    if (!deleted) {
      return error(res, 'Role not found', 404);
    }
    return success(res, null, 'Role deleted successfully');
  } catch (err) {
    logger.error('Delete role failed:', err.message);
    return error(res, err.message || 'Failed to delete role', err.statusCode || 500);
  }
}

async function setPermissions(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return error(res, 'Validation failed', 422, errors.array());
    }

    const { permissions } = req.body;
    const role = await rolesService.upsertPermissions(req.params.id, permissions);
    if (!role) {
      return error(res, 'Role not found', 404);
    }
    return success(res, role, 'Permissions updated successfully');
  } catch (err) {
    logger.error('Update permissions failed:', err.message);
    return error(res, err.message || 'Failed to update permissions', err.statusCode || 500);
  }
}

module.exports = { list, getOne, create, update, remove, setPermissions };
