const express = require('express');
const controller = require('./payroll-period.controller');
const authenticate = require('../../middleware/auth');
const permission = require('../../middleware/permission');

const router = express.Router();

router.use(authenticate);

router.get('/', permission('payroll', 'read'), controller.list);
router.get('/imports', permission('payroll', 'read'), controller.listImports);
router.post('/bulk-delete', permission('payroll', 'delete'), controller.bulkRemove);
router.post('/', permission('payroll', 'create'), controller.create);
router.get('/:id', permission('payroll', 'read'), controller.getOne);
router.put('/:id', permission('payroll', 'update'), controller.update);
router.delete('/:id', permission('payroll', 'delete'), controller.remove);

module.exports = router;
