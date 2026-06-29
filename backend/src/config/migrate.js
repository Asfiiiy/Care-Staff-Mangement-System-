/**
 * Applies the database schema by executing schema.sql via mysql2.
 *
 * Usage:  npm run migrate
 *
 * Connects WITHOUT selecting a database (schema.sql creates it), with
 * multipleStatements enabled so the whole file runs in one shot.
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config();

async function migrate() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  if (!fs.existsSync(schemaPath)) {
    console.error(`Schema file not found: ${schemaPath}`);
    process.exit(1);
  }

  const sql = fs.readFileSync(schemaPath, 'utf8');

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS ?? process.env.DB_PASSWORD ?? '',
    multipleStatements: true,
  });

  try {
    console.log('Running migration: schema.sql ...');
    await connection.query(sql);
    console.log('Migration complete. Database and tables are ready.');
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
}

migrate();
