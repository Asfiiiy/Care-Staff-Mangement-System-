const express = require('express');
const { body } = require('express-validator');
const controller = require('./auth.controller');
const authenticate = require('../../middleware/auth');

const router = express.Router();

router.post(
  '/login',
  [
    body('email').isEmail().withMessage('A valid email is required'),
    body('password').isString().notEmpty().withMessage('Password is required'),
  ],
  controller.login
);

router.post(
  '/refresh',
  [body('refreshToken').isString().notEmpty().withMessage('refreshToken is required')],
  controller.refresh
);

router.post('/logout', controller.logout);

router.get('/me', authenticate, controller.me);

module.exports = router;
