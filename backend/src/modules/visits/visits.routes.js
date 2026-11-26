const express = require('express');
const controller = require('./visits.controller');
const authenticate = require('../../middleware/auth');
const permission = require('../../middleware/permission');

const router = express.Router();

router.use(authenticate);

// Carer self-service: their own visits + marking complete. Any authenticated
// user can reach these; the controller scopes results to the linked carer.
router.get('/mine', controller.mine);
router.get('/mine/periods', controller.myPeriods);
router.patch('/:id/status', controller.setStatus);

router.get('/', permission('visits', 'read'), controller.list);
router.get('/stats', permission('visits', 'read'), controller.stats);
router.get('/periods', permission('visits', 'read'), controller.periods);
router.post('/export/pdf', permission('visits', 'read'), controller.exportPdf);
router.post('/', permission('visits', 'create'), controller.create);
router.post('/bulk-delete', permission('visits', 'delete'), controller.bulkRemove);
router.put('/:id', permission('visits', 'update'), controller.update);
router.delete('/:id', permission('visits', 'delete'), controller.remove);

module.exports = router;
