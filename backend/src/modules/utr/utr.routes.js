const express = require('express');
const controller = require('./utr.controller');
const authenticate = require('../../middleware/auth');
const permission = require('../../middleware/permission');

const router = express.Router();

router.use(authenticate);

router.get('/', permission('payroll', 'read'), controller.list);
router.get('/employees', permission('payroll', 'read'), controller.eligible);
router.get('/periods', permission('payroll', 'read'), controller.periods);
router.post('/preview', permission('payroll', 'create'), controller.preview);
router.post('/', permission('payroll', 'create'), controller.create);
router.get('/:id/pdf', permission('payroll', 'read'), controller.downloadPdf);
router.get('/:id/html', permission('payroll', 'read'), controller.htmlView);
router.get('/:id', permission('payroll', 'read'), controller.getOne);
router.put('/:id', permission('payroll', 'update'), controller.update);
router.delete('/:id', permission('payroll', 'delete'), controller.remove);

module.exports = router;
