const express = require('express');
const { body } = require('express-validator');
const controller = require('./employees.controller');
const authenticate = require('../../middleware/auth');
const permission = require('../../middleware/permission');

const router = express.Router();

router.use(authenticate);

const writeValidators = [
  body('first_name').isString().trim().notEmpty().withMessage('first_name is required'),
  body('employee_id').optional({ values: 'falsy' }).isString().trim(),
  body('user_name').optional({ values: 'falsy' }).isString().trim(),
  body('email').optional({ values: 'falsy' }).isString().trim(),
  body('hourly_rate').optional({ values: 'null' }).isNumeric().withMessage('hourly_rate must be numeric'),
  body('password').optional({ values: 'falsy' }).isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
];

router.get('/', permission('employees', 'read'), controller.list);

router.post(
  '/bulk-delete',
  permission('employees', 'delete'),
  controller.bulkRemove
);

router.post(
  '/',
  permission('employees', 'create'),
  writeValidators,
  controller.create
);

router.get('/:id', permission('employees', 'read'), controller.getOne);

router.put(
  '/:id',
  permission('employees', 'update'),
  [
    body('first_name').optional().isString().trim().notEmpty().withMessage('first_name cannot be empty'),
    body('user_name').optional({ values: 'falsy' }).isString().trim(),
    body('email').optional({ values: 'falsy' }).isString().trim(),
    body('hourly_rate').optional({ values: 'null' }).isNumeric().withMessage('hourly_rate must be numeric'),
    body('password').optional({ values: 'falsy' }).isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  ],
  controller.update
);

router.patch(
  '/:id/attendance',
  permission('employees', 'update'),
  controller.setAttendance
);

router.patch(
  '/:id/utr',
  permission('employees', 'update'),
  controller.setUtr
);

router.delete('/:id', permission('employees', 'delete'), controller.remove);

module.exports = router;
