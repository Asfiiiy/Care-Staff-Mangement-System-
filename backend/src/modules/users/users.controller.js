const usersService = require('./users.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function list(req, res) {
  try {
    const result = await usersService.findAll({ search: req.query.search });
    return success(res, result, 'Users retrieved');
  } catch (err) {
    logger.error('List users failed:', err.message);
    return error(res, err.message || 'Failed to list users', err.statusCode || 500);
  }
}

async function create(req, res) {
  try {
    const result = await usersService.create(req.body);
    return success(res, result, 'User created', 201);
  } catch (err) {
    logger.error('Create user failed:', err.message);
    return error(res, err.message || 'Failed to create user', err.statusCode || 500);
  }
}

async function update(req, res) {
  try {
    const result = await usersService.update(req.params.id, req.body);
    if (!result) return error(res, 'User not found', 404);
    return success(res, result, 'User updated');
  } catch (err) {
    logger.error('Update user failed:', err.message);
    return error(res, err.message || 'Failed to update user', err.statusCode || 500);
  }
}

async function remove(req, res) {
  try {
    // Prevent an admin from deleting their own account while logged in.
    if (Number(req.params.id) === Number(req.user.id)) {
      return error(res, 'You cannot delete your own account', 400);
    }
    const ok = await usersService.remove(req.params.id);
    if (!ok) return error(res, 'User not found', 404);
    return success(res, null, 'User deleted');
  } catch (err) {
    logger.error('Delete user failed:', err.message);
    return error(res, err.message || 'Failed to delete user', err.statusCode || 500);
  }
}

module.exports = { list, create, update, remove };
