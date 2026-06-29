const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
require('dotenv').config();

const logger = require('./utils/logger');
const { success } = require('./utils/response');

const authRoutes = require('./modules/auth/auth.routes');
const rolesRoutes = require('./modules/roles/roles.routes');
const employeesRoutes = require('./modules/employees/employees.routes');
const importRoutes = require('./modules/import/import.routes');
const visitsRoutes = require('./modules/visits/visits.routes');
const attendanceRoutes = require('./modules/attendance/attendance.routes');
const payrollRoutes = require('./modules/payroll/payroll.routes');
const usersRoutes = require('./modules/users/users.routes');

const app = express();

app.use(helmet());
const corsOrigin = process.env.CLIENT_URL || process.env.CORS_ORIGIN;
app.use(
  cors({
    origin:
      corsOrigin && corsOrigin !== '*'
        ? corsOrigin.split(',').map((o) => o.trim())
        : '*',
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
  logger.info(`${req.method} ${req.originalUrl}`);
  next();
});

app.get('/health', (req, res) => success(res, { status: 'ok' }, 'Service is healthy'));

const API_PREFIX = '/api/v1';
// Public auth routes (no auth middleware). Auth is enforced inside the
// roles/employees/import route files via the authenticate + permission middleware.
app.use(`${API_PREFIX}/auth`, authRoutes);
app.use(`${API_PREFIX}/roles`, rolesRoutes);
app.use(`${API_PREFIX}/employees`, employeesRoutes);
app.use(`${API_PREFIX}/import`, importRoutes);
app.use(`${API_PREFIX}/visits`, visitsRoutes);
app.use(`${API_PREFIX}/attendance`, attendanceRoutes);
app.use(`${API_PREFIX}/payroll`, payrollRoutes);
app.use(`${API_PREFIX}/users`, usersRoutes);

// 404 handler (must come before the error handler).
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// Global error handler.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  logger.error('Unhandled error:', err.message);
  res.status(500).json({ success: false, message: err.message });
});

module.exports = app;
