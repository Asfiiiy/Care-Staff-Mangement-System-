const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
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
const rotaPeriodsRoutes = require('./modules/rota-periods/rota-periods.routes');
const clientsRoutes = require('./modules/clients/clients.routes');
const privateClientsRoutes = require('./modules/private-clients/private-clients.routes');
const privateVisitsRoutes = require('./modules/private-visits/private-visits.routes');
const privateInvoicesRoutes = require('./modules/private-invoices/private-invoices.routes');
const payrollPeriodRoutes = require('./modules/payroll-period/payroll-period.routes');
const utrRoutes = require('./modules/utr/utr.routes');
const invoicesRoutes = require('./modules/invoices/invoices.routes');
const invoiceTemplateRoutes = require('./modules/invoice-template/invoice-template.routes');
const dashboardRoutes = require('./modules/dashboard/dashboard.routes');
const demoRoutes = require('./modules/demo/demo.routes');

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

const uploadsDir = path.join(__dirname, '../uploads');
app.use('/uploads', express.static(uploadsDir));

app.use((req, res, next) => {
  logger.info(`${req.method} ${req.originalUrl}`);
  next();
});

app.get('/health', (req, res) => success(res, { status: 'ok' }, 'Service is healthy'));

const API_PREFIX = '/api/v1';

// Public invoice logo for emails (Gmail cannot load huge data: URIs).
app.get(`${API_PREFIX}/public/invoice-logo.png`, (req, res) => {
  const logo = path.join(__dirname, 'assets/invoice-logo.png');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.type('png');
  res.sendFile(logo, (err) => {
    if (err && !res.headersSent) {
      res.status(404).json({ success: false, message: 'Logo not found' });
    }
  });
});

app.use(`${API_PREFIX}/uploads`, express.static(uploadsDir));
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
app.use(`${API_PREFIX}/rota-periods`, rotaPeriodsRoutes);
app.use(`${API_PREFIX}/clients`, clientsRoutes);
app.use(`${API_PREFIX}/private-clients`, privateClientsRoutes);
app.use(`${API_PREFIX}/private-visits`, privateVisitsRoutes);
app.use(`${API_PREFIX}/private-invoices`, privateInvoicesRoutes);
app.use(`${API_PREFIX}/payroll-period`, payrollPeriodRoutes);
app.use(`${API_PREFIX}/utr`, utrRoutes);
app.use(`${API_PREFIX}/invoices`, invoicesRoutes);
app.use(`${API_PREFIX}/invoice-template`, invoiceTemplateRoutes);
app.use(`${API_PREFIX}/dashboard`, dashboardRoutes);
app.use(`${API_PREFIX}/demo`, demoRoutes);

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
