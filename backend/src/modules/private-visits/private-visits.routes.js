const express = require('express');
const controller = require('./private-visits.controller');
const authenticate = require('../../middleware/auth');
const permission = require('../../middleware/permission');

const router = express.Router();

router.use(authenticate);

router.get('/', permission('visits', 'read'), controller.list);
router.post('/bulk-delete', permission('visits', 'delete'), controller.bulkRemove);
router.get('/:id', permission('visits', 'read'), controller.getOne);
router.put('/:id', permission('visits', 'update'), controller.update);
router.delete('/:id', permission('visits', 'delete'), controller.remove);

module.exports = router;
