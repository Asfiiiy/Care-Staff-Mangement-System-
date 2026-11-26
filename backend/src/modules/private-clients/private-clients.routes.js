const express = require('express');
const { body } = require('express-validator');
const controller = require('./private-clients.controller');
const authenticate = require('../../middleware/auth');
const permission = require('../../middleware/permission');

const router = express.Router();

router.use(authenticate);

const writeValidators = [
  body('private_client_id').optional({ values: 'falsy' }).isString().trim().isLength({ min: 1, max: 50 }),
  body('client_first_name').optional({ values: 'falsy' }).isString().trim(),
  body('client_last_name').optional({ values: 'falsy' }).isString().trim(),
  body('first_name').optional({ values: 'falsy' }).isString().trim(),
  body('last_name').optional({ values: 'falsy' }).isString().trim(),
  body('client_short_name').optional({ values: 'falsy' }).isString().trim(),
  body('our_ref').optional({ values: 'falsy' }).isString().trim(),
  body('address').optional({ values: 'falsy' }).isString().trim(),
  body('invoice_no').optional({ values: 'falsy' }).isString().trim(),
  body('type_of_care').optional({ values: 'falsy' }).isString().trim(),
  body('our_rate').optional({ values: 'null' }).isNumeric(),
  body('bill_to').optional({ values: 'falsy' }).isString().trim(),
  body('email').optional({ values: 'falsy' }).isString().trim(),
  body('description').optional({ values: 'falsy' }).isString().trim(),
];

router.get('/', permission('clients', 'read'), controller.list);
router.post('/', permission('clients', 'create'), writeValidators, controller.create);
router.get('/:id', permission('clients', 'read'), controller.getOne);
router.put('/:id', permission('clients', 'update'), writeValidators, controller.update);
router.delete('/:id', permission('clients', 'delete'), controller.remove);

module.exports = router;
