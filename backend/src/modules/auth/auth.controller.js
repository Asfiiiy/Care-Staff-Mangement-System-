const { validationResult } = require('express-validator');
const authService = require('./auth.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function login(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return error(res, 'Validation failed', 422, errors.array());
    }

    const { email, password } = req.body;
    const result = await authService.login(email, password);
    return success(res, result, 'Logged in successfully');
  } catch (err) {
    logger.error('Login failed:', err.message);
    return error(res, err.message || 'Login failed', err.statusCode || 500);
  }
}

async function refresh(req, res) {
  try {
    const { refreshToken } = req.body;
    const result = await authService.refresh(refreshToken);
    return success(res, result, 'Token refreshed successfully');
  } catch (err) {
    logger.error('Token refresh failed:', err.message);
    return error(res, err.message || 'Token refresh failed', err.statusCode || 500);
  }
}

async function logout(req, res) {
  try {
    const { refreshToken } = req.body;
    await authService.logout(refreshToken);
    return success(res, null, 'Logged out successfully');
  } catch (err) {
    logger.error('Logout failed:', err.message);
    return error(res, err.message || 'Logout failed', err.statusCode || 500);
  }
}

async function me(req, res) {
  try {
    const result = await authService.me(req.user.id);
    return success(res, result, 'Current user retrieved');
  } catch (err) {
    logger.error('Fetch current user failed:', err.message);
    return error(res, err.message || 'Failed to fetch current user', err.statusCode || 500);
  }
}

module.exports = { login, refresh, logout, me };
