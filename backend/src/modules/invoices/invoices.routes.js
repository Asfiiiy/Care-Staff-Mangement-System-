const express = require('express');
const controller = require('./invoices.controller');
const authenticate = require('../../middleware/auth');
const permission = require('../../middleware/permission');

const router = express.Router();

router.use(authenticate);

router.get('/', permission('invoices', 'read'), controller.list);
router.post('/generate', permission('invoices', 'create'), controller.generate);
router.get('/:id', permission('invoices', 'read'), controller.getOne);
router.patch('/:id', permission('invoices', 'update'), controller.update);
router.post('/:id/send', permission('invoices', 'create'), controller.send);
router.delete('/:id', permission('invoices', 'delete'), controller.remove);

module.exports = router;
