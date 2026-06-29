const express = require('express');
const controller = require('./attendance.controller');
const authenticate = require('../../middleware/auth');
const permission = require('../../middleware/permission');

const router = express.Router();

router.use(authenticate);

// Carer self-service: their own attendance. Any authenticated user; the
// controller scopes the result to their linked carer record.
router.get('/mine', controller.mine);

router.get('/rota-range', permission('attendance', 'read'), controller.rotaRange);
router.get('/', permission('attendance', 'read'), controller.grid);
router.post('/generate', permission('attendance', 'create'), controller.generate);
router.put('/cell', permission('attendance', 'update'), controller.setCell);

module.exports = router;
