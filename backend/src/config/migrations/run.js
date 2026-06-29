/**
 * Generic migration runner.
 *
 * Usage:
 *   cd backend && node src/config/migrations/run.js <file.sql>
 *
 * The filename is resolved relative to this migrations directory (an absolute
 * path is also accepted). Executes the SQL file against the configured DB.
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config();

async function run() {
  const fileArg = process.argv[2];
  if (!fileArg) {
    console.error('Usage: node src/config/migrations/run.js <file.sql>');
    process.exit(1);
  }

  const filePath = path.isAbsolute(fileArg)
    ? fileArg
    : path.join(__dirname, fileArg);

  if (!fs.existsSync(filePath)) {
    console.error(`Migration file not found: ${filePath}`);
    process.exit(1);
  }

  const sql = fs.readFileSync(filePath, 'utf8');

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS ?? process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'carepulse',
    multipleStatements: true,
  });

  try {
    console.log(`Running migration: ${path.basename(filePath)} ...`);
    await connection.query(sql);
    console.log('Migration complete.');
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
}

run();
