require('dotenv').config();
const app = require('./app');
const pool = require('./config/db');
const logger = require('./utils/logger');

const PORT = process.env.PORT || 5000;

async function start() {
  try {
    await pool.query('SELECT 1');
    logger.info('Database connection established');
  } catch (err) {
    logger.error('Failed to connect to the database:', err.message);
    logger.warn('Server is starting without a verified DB connection');
  }

  app.listen(PORT, () => {
    logger.info(`CarePulse API running on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
  });
}

start();
