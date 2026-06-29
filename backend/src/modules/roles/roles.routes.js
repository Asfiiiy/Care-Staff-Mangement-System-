const express = require('express');
const { body } = require('express-validator');
const controller = require('./roles.controller');
const authenticate = require('../../middleware/auth');
const permission = require('../../middleware/permission');

const router = express.Router();

router.use(authenticate);

router.get('/', permission('roles', 'read'), controller.list);

router.post(
  '/',
  permission('roles', 'create'),
  [body('name').isString().trim().notEmpty().withMessage('Role name is required')],
  controller.create
);

router.get('/:id', permission('roles', 'read'), controller.getOne);

router.put(
  '/:id',
  permission('roles', 'update'),
  [body('name').optional().isString().trim().notEmpty().withMessage('Role name cannot be empty')],
  controller.update
);

router.delete('/:id', permission('roles', 'delete'), controller.remove);

router.put(
  '/:id/permissions',
  permission('roles', 'update'),
  [
    body('permissions').isArray({ min: 1 }).withMessage('permissions must be a non-empty array'),
    body('permissions.*.module').isString().notEmpty().withMessage('Each permission needs a module'),
  ],
  controller.setPermissions
);

module.exports = router;
