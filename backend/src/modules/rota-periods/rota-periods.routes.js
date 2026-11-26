const express = require('express');
const controller = require('./rota-periods.controller');
const authenticate = require('../../middleware/auth');
const permission = require('../../middleware/permission');

const router = express.Router();

router.use(authenticate);

router.get('/current', permission('visits', 'read'), controller.current);
router.get('/', permission('visits', 'read'), controller.list);
router.post('/', permission('visits', 'update'), controller.create);
router.put('/:id', permission('visits', 'update'), controller.update);
router.delete('/:id', permission('visits', 'delete'), controller.remove);

module.exports = router;
