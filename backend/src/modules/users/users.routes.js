const express = require('express');
const controller = require('./users.controller');
const authenticate = require('../../middleware/auth');
const permission = require('../../middleware/permission');

const router = express.Router();

router.use(authenticate);

router.get('/', permission('users', 'read'), controller.list);
router.post('/', permission('users', 'create'), controller.create);
router.put('/:id', permission('users', 'update'), controller.update);
router.delete('/:id', permission('users', 'delete'), controller.remove);

module.exports = router;
