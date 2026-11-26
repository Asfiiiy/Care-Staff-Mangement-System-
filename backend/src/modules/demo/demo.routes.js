'use strict';

const express = require('express');
const controller = require('./demo.controller');

const router = express.Router();

// Public
router.post('/register', controller.register);
router.get('/check', controller.check);

// ZevIQ webhooks (secret header)
router.put('/approve-by-email', controller.approveByEmail);
router.put('/reject-by-email', controller.rejectByEmail);

module.exports = router;
