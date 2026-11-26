const express = require('express');
const controller = require('./payroll.controller');
const authenticate = require('../../middleware/auth');
const permission = require('../../middleware/permission');

const router = express.Router();

router.use(authenticate);

// Carer self-service: their own payslips. Any authenticated user; the
// controller scopes results to their linked carer record.
router.get('/mine', controller.mine);
router.get('/mine/:id/pdf', controller.minePdf);
router.get('/mine/:id', controller.mineOne);

router.get('/periods', permission('payroll', 'read'), controller.listPeriods);
router.post('/generate', permission('payroll', 'create'), controller.generate);
router.get('/payslips', permission('payroll', 'read'), controller.listPayslips);
router.post(
  '/payslips/download-zip',
  permission('payroll', 'read'),
  controller.downloadPayslipsZip
);
router.post(
  '/payslips/bulk-delete',
  permission('payroll', 'delete'),
  controller.deletePayslips
);
router.get(
  '/payslips/:id/pdf',
  permission('payroll', 'read'),
  controller.downloadPayslipPdf
);
router.get('/payslips/:id', permission('payroll', 'read'), controller.getPayslip);
router.patch('/payslips/:id', permission('payroll', 'update'), controller.updatePayslip);
router.delete('/payslips/:id', permission('payroll', 'delete'), controller.deletePayslip);
router.delete('/periods/:id', permission('payroll', 'delete'), controller.deletePeriod);

module.exports = router;
