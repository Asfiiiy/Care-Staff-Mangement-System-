const express = require('express');
const { body } = require('express-validator');
const controller = require('./clients.controller');
const authenticate = require('../../middleware/auth');
const permission = require('../../middleware/permission');

const router = express.Router();

router.use(authenticate);

const writeValidators = [
  body('client_first_name').optional({ values: 'falsy' }).isString().trim(),
  body('client_last_name').optional({ values: 'falsy' }).isString().trim(),
  body('client_short_name').optional({ values: 'falsy' }).isString().trim(),
  body('first_name').optional({ values: 'falsy' }).isString().trim(),
  body('our_rate').optional({ values: 'null' }).isNumeric(),
  body('email').optional({ values: 'falsy' }).isString().trim(),
  body('email_2').optional({ values: 'falsy' }).isString().trim(),
];

router.get('/', permission('clients', 'read'), controller.list);
router.post('/bulk-delete', permission('clients', 'delete'), controller.bulkRemove);
router.post('/', permission('clients', 'create'), writeValidators, controller.create);
router.get('/:id', permission('clients', 'read'), controller.getOne);
router.put('/:id', permission('clients', 'update'), writeValidators, controller.update);
router.delete('/:id', permission('clients', 'delete'), controller.remove);

module.exports = router;
