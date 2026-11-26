const pool = require('../../config/db');

async function findAll() {
  const [rows] = await pool.query(
    `SELECT id, period_no, name, start_date, end_date, created_at, updated_at
       FROM rota_periods
      ORDER BY period_no ASC`
  );
  return rows;
}

async function findById(id) {
  const [[row]] = await pool.query(
    `SELECT id, period_no, name, start_date, end_date
       FROM rota_periods WHERE id = ? LIMIT 1`,
    [id]
  );
  return row || null;
}

async function findByPeriodNo(periodNo) {
  const [[row]] = await pool.query(
    `SELECT id, period_no, name, start_date, end_date
       FROM rota_periods WHERE period_no = ? LIMIT 1`,
    [periodNo]
  );
  return row || null;
}

/** Period whose date range contains today, if any. */
async function findCurrent() {
  const [[row]] = await pool.query(
    `SELECT id, period_no, name, start_date, end_date
       FROM rota_periods
      WHERE start_date <= CURDATE() AND end_date >= CURDATE()
      ORDER BY period_no ASC
      LIMIT 1`
  );
  return row || null;
}

async function create({ period_no, name, start_date, end_date }) {
  const [res] = await pool.query(
    `INSERT INTO rota_periods (period_no, name, start_date, end_date)
     VALUES (?, ?, ?, ?)`,
    [period_no, name, start_date, end_date]
  );
  return findById(res.insertId);
}

async function update(id, { period_no, name, start_date, end_date }) {
  const existing = await findById(id);
  if (!existing) return null;
  await pool.query(
    `UPDATE rota_periods
        SET period_no = ?, name = ?, start_date = ?, end_date = ?
      WHERE id = ?`,
    [
      period_no ?? existing.period_no,
      name ?? existing.name,
      start_date ?? existing.start_date,
      end_date ?? existing.end_date,
      id,
    ]
  );
  return findById(id);
}

async function remove(id) {
  const [[used]] = await pool.query(
    `SELECT COUNT(*) AS cnt FROM care_visits WHERE rota_period_id = ?`,
    [id]
  );
  if (used.cnt > 0) {
    const err = new Error('Cannot delete a period that has visit records');
    err.statusCode = 409;
    throw err;
  }
  const [res] = await pool.query(`DELETE FROM rota_periods WHERE id = ?`, [id]);
  return res.affectedRows > 0;
}

module.exports = {
  findAll,
  findById,
  findByPeriodNo,
  findCurrent,
  create,
  update,
  remove,
};
