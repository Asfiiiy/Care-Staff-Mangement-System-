const express = require('express');
const controller = require('./invoice-template.controller');
const authenticate = require('../../middleware/auth');
const permission = require('../../middleware/permission');

const router = express.Router();

router.use(authenticate);
router.get('/', permission('invoices', 'read'), controller.get);
router.put('/', permission('invoices', 'update'), controller.update);

module.exports = router;
