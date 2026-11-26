const pool = require('../../config/db');

function num(v, fallback = 0) {
  if (v == null || v === '') return fallback;
  const n = Number(String(v).replace(/[£$,]/g, '').trim());
  return Number.isFinite(n) ? n : fallback;
}

function trimOrNull(v) {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function isoDate(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, '0');
    const d = String(value.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return null;
}

function fmtUk(value) {
  const s = isoDate(value);
  if (!s) return '';
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
}

function periodLabelFromRota(period) {
  if (!period) return '';
  const dates = `${fmtUk(period.start_date)} TO ${fmtUk(period.end_date)}`;
  const no = period.period_no != null ? `Period ${period.period_no}` : 'Period';
  return `${no} - ${dates}`;
}

async function findRotaPeriod(id) {
  if (!id) return null;
  const [[row]] = await pool.query(
    `SELECT id, period_no, name, start_date, end_date
       FROM rota_periods WHERE id = ? LIMIT 1`,
    [id]
  );
  return row || null;
}

async function listRotaPeriods() {
  const [rows] = await pool.query(
    `SELECT id, period_no, name, start_date, end_date
       FROM rota_periods
      ORDER BY period_no DESC, start_date DESC`
  );
  return rows.map((p) => ({
    ...p,
    period_label: periodLabelFromRota(p),
    advice_date: isoDate(p.end_date),
  }));
}

function extractPostcode(address) {
  if (!address) return '';
  const s = String(address).trim();
  const m = s.match(/\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i);
  if (m) return m[1].toUpperCase().replace(/\s+/, ' ');
  // fallback: last comma segment
  const parts = s.split(',').map((p) => p.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : s.slice(0, 20);
}

function calcTotals(lines, travelRate) {
  const normalized = (lines || []).map((l, i) => {
    const hours = round2(num(l.hours));
    const rate = round2(num(l.rate));
    return {
      sort_order: i,
      client_number: trimOrNull(l.client_number) || '',
      address_postcode: trimOrNull(l.address_postcode) || '',
      hours,
      rate,
      amount: round2(hours * rate),
    };
  });
  const travelHours = round2(normalized.reduce((s, l) => s + l.hours, 0));
  const tRate = round2(num(travelRate, 0.2));
  const travelAmount = round2(travelHours * tRate);
  const linesSubtotal = round2(normalized.reduce((s, l) => s + l.amount, 0));
  return {
    lines: normalized,
    travel_rate: tRate,
    travel_hours: travelHours,
    travel_amount: travelAmount,
    lines_subtotal: linesSubtotal,
    total_amount: round2(linesSubtotal + travelAmount),
  };
}

async function nextAdviceNo(connection) {
  const year = new Date().getFullYear();
  const prefix = `UTR-${year}-`;
  const [rows] = await connection.query(
    `SELECT advice_no FROM utr_advices
      WHERE advice_no LIKE ?
      ORDER BY advice_no DESC LIMIT 1 FOR UPDATE`,
    [`${prefix}%`]
  );
  let next = 1;
  if (rows.length) {
    const seq = parseInt(String(rows[0].advice_no).slice(prefix.length), 10);
    if (!Number.isNaN(seq)) next = seq + 1;
  }
  return `${prefix}${String(next).padStart(4, '0')}`;
}

async function listEligibleEmployees() {
  const [rows] = await pool.query(
    `SELECT employee_id, employee_no, first_name, last_name, utr,
            hourly_rate, travel_rate, address
       FROM employees
      WHERE is_active = 1 AND utr_enabled = 1
      ORDER BY first_name ASC, last_name ASC`
  );
  return rows;
}

async function findAll({ search, employeeId, page = 1, pageSize = 50 } = {}) {
  const where = ['1=1'];
  const params = [];
  if (search) {
    where.push(
      `(advice_no LIKE ? OR employee_name LIKE ? OR employee_id LIKE ? OR utr_number LIKE ?)`
    );
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (employeeId) {
    where.push('employee_id = ?');
    params.push(employeeId);
  }
  const limit = Math.min(Math.max(Number(pageSize) || 50, 1), 200);
  const currentPage = Math.max(Number(page) || 1, 1);
  const offset = (currentPage - 1) * limit;
  const sql = `WHERE ${where.join(' AND ')}`;

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM utr_advices ${sql}`,
    params
  );
  const [rows] = await pool.query(
    `SELECT * FROM utr_advices ${sql}
      ORDER BY advice_date DESC, id DESC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return {
    rows,
    total,
    page: currentPage,
    pageSize: limit,
    totalPages: Math.max(Math.ceil(total / limit), 1),
  };
}

async function findById(id) {
  const [[row]] = await pool.query(
    `SELECT * FROM utr_advices WHERE id = ? LIMIT 1`,
    [id]
  );
  if (!row) return null;
  const [lines] = await pool.query(
    `SELECT * FROM utr_advice_lines WHERE advice_id = ? ORDER BY sort_order ASC, id ASC`,
    [id]
  );
  return { ...row, lines };
}

/**
 * Aggregate care visits for a UTR-enabled employee into remittance lines.
 */
async function previewFromVisits({ employeeId, rotaPeriodId, periodStart, periodEnd }) {
  let start = isoDate(periodStart);
  let end = isoDate(periodEnd);
  let rotaPeriod = null;
  if (rotaPeriodId) {
    rotaPeriod = await findRotaPeriod(rotaPeriodId);
    if (!rotaPeriod) {
      const err = new Error('Rota period not found');
      err.statusCode = 404;
      throw err;
    }
    start = isoDate(rotaPeriod.start_date);
    end = isoDate(rotaPeriod.end_date);
  }
  if (!employeeId || !start || !end) {
    const err = new Error('Select a UTR employee and a rota period');
    err.statusCode = 400;
    throw err;
  }
  const [[emp]] = await pool.query(
    `SELECT employee_id, employee_no, first_name, last_name, utr,
            hourly_rate, travel_rate
       FROM employees
      WHERE employee_id = ? AND is_active = 1 AND utr_enabled = 1
      LIMIT 1`,
    [employeeId]
  );
  if (!emp) {
    const err = new Error('Employee is not enabled for UTR');
    err.statusCode = 400;
    throw err;
  }

  const [visitRows] = await pool.query(
    `SELECT v.client_id,
            MAX(COALESCE(NULLIF(c.client_short_name, ''), NULLIF(c.our_ref, ''), v.client_name, v.client_id)) AS client_number,
            MAX(COALESCE(c.address, '')) AS client_address,
            MAX(COALESCE(NULLIF(c.our_rate, 0), ?)) AS rate,
            SUM(COALESCE(v.hours, 0)) AS hours
       FROM care_visits v
       LEFT JOIN clients c ON c.client_id = v.client_id
      WHERE v.is_active = 1
        AND v.employee_id = ?
        AND v.visit_date BETWEEN ? AND ?
      GROUP BY v.client_id
      HAVING SUM(COALESCE(v.hours, 0)) > 0
      ORDER BY client_number ASC`,
    [num(emp.hourly_rate, 0), employeeId, start, end]
  );

  const lines = visitRows.map((r) => ({
    client_number: r.client_number || '',
    address_postcode: extractPostcode(r.client_address),
    hours: round2(r.hours),
    rate: round2(r.rate),
  }));
  const travelRate = num(emp.travel_rate, 0.2) || 0.2;
  const totals = calcTotals(lines, travelRate);
  const name = `${emp.first_name || ''} ${emp.last_name || ''}`.trim();

  return {
    employee_id: emp.employee_id,
    employee_name: name,
    utr_number: emp.utr || '',
    hourly_rate: num(emp.hourly_rate),
    travel_rate: travelRate,
    rota_period_id: rotaPeriod ? rotaPeriod.id : null,
    period_label: periodLabelFromRota(rotaPeriod),
    advice_date: end,
    period_start: start,
    period_end: end,
    ...totals,
  };
}

async function create(data, userId) {
  const employeeId = trimOrNull(data.employee_id);
  if (!employeeId) {
    const err = new Error('Employee is required');
    err.statusCode = 400;
    throw err;
  }
  const [[emp]] = await pool.query(
    `SELECT employee_id, first_name, last_name, utr, hourly_rate, travel_rate, utr_enabled
       FROM employees WHERE employee_id = ? AND is_active = 1 LIMIT 1`,
    [employeeId]
  );
  if (!emp || !emp.utr_enabled) {
    const err = new Error('Employee is not enabled for UTR');
    err.statusCode = 400;
    throw err;
  }

  const travelRate = data.travel_rate != null ? num(data.travel_rate, 0.2) : num(emp.travel_rate, 0.2) || 0.2;
  const totals = calcTotals(data.lines || [], travelRate);
  const employeeName =
    trimOrNull(data.employee_name) ||
    `${emp.first_name || ''} ${emp.last_name || ''}`.trim();
  const utrNumber = trimOrNull(data.utr_number) || emp.utr || null;

  const rotaPeriodId = data.rota_period_id ? Number(data.rota_period_id) : null;
  const rotaPeriod = rotaPeriodId ? await findRotaPeriod(rotaPeriodId) : null;
  if (rotaPeriodId && !rotaPeriod) {
    const err = new Error('Rota period not found');
    err.statusCode = 404;
    throw err;
  }
  if (!rotaPeriod) {
    const err = new Error('Select a rota period');
    err.statusCode = 400;
    throw err;
  }
  const periodStart = isoDate(rotaPeriod?.start_date) || isoDate(data.period_start);
  const periodEnd = isoDate(rotaPeriod?.end_date) || isoDate(data.period_end);
  const periodLabel =
    periodLabelFromRota(rotaPeriod) ||
    trimOrNull(data.period_label) ||
    (periodStart && periodEnd ? `${fmtUk(periodStart)} TO ${fmtUk(periodEnd)}` : null);
  const adviceDate =
    isoDate(data.advice_date) || periodEnd || new Date().toISOString().slice(0, 10);

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const adviceNo = await nextAdviceNo(connection);
    const [ins] = await connection.query(
      `INSERT INTO utr_advices
         (advice_no, employee_id, employee_name, utr_number, period_label,
          period_start, period_end, advice_date, travel_rate, travel_hours,
          travel_amount, lines_subtotal, total_amount, note, status, created_by,
          rota_period_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'saved', ?, ?)`,
      [
        adviceNo,
        employeeId,
        employeeName,
        utrNumber,
        periodLabel,
        periodStart,
        periodEnd,
        adviceDate,
        totals.travel_rate,
        totals.travel_hours,
        totals.travel_amount,
        totals.lines_subtotal,
        totals.total_amount,
        trimOrNull(data.note),
        userId || null,
        rotaPeriod ? rotaPeriod.id : null,
      ]
    );
    const adviceId = ins.insertId;
    for (const line of totals.lines) {
      await connection.query(
        `INSERT INTO utr_advice_lines
           (advice_id, sort_order, client_number, address_postcode, hours, rate, amount)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          adviceId,
          line.sort_order,
          line.client_number,
          line.address_postcode,
          line.hours,
          line.rate,
          line.amount,
        ]
      );
    }
    await connection.commit();
    return findById(adviceId);
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

async function update(id, data) {
  const existing = await findById(id);
  if (!existing) {
    const err = new Error('UTR advice not found');
    err.statusCode = 404;
    throw err;
  }

  const travelRate =
    data.travel_rate != null ? num(data.travel_rate, existing.travel_rate) : num(existing.travel_rate);
  const lines = data.lines != null ? data.lines : existing.lines;
  const totals = calcTotals(lines, travelRate);

  await pool.query(
    `UPDATE utr_advices
        SET employee_name = ?,
            utr_number = ?,
            period_label = ?,
            period_start = ?,
            period_end = ?,
            advice_date = ?,
            travel_rate = ?,
            travel_hours = ?,
            travel_amount = ?,
            lines_subtotal = ?,
            total_amount = ?,
            note = ?
      WHERE id = ?`,
    [
      trimOrNull(data.employee_name) || existing.employee_name,
      data.utr_number !== undefined ? trimOrNull(data.utr_number) : existing.utr_number,
      data.period_label !== undefined ? trimOrNull(data.period_label) : existing.period_label,
      data.period_start !== undefined ? trimOrNull(data.period_start) : existing.period_start,
      data.period_end !== undefined ? trimOrNull(data.period_end) : existing.period_end,
      data.advice_date !== undefined ? trimOrNull(data.advice_date) : existing.advice_date,
      totals.travel_rate,
      totals.travel_hours,
      totals.travel_amount,
      totals.lines_subtotal,
      totals.total_amount,
      data.note !== undefined ? trimOrNull(data.note) : existing.note,
      id,
    ]
  );

  if (data.lines != null) {
    await pool.query(`DELETE FROM utr_advice_lines WHERE advice_id = ?`, [id]);
    for (const line of totals.lines) {
      await pool.query(
        `INSERT INTO utr_advice_lines
           (advice_id, sort_order, client_number, address_postcode, hours, rate, amount)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          line.sort_order,
          line.client_number,
          line.address_postcode,
          line.hours,
          line.rate,
          line.amount,
        ]
      );
    }
  }

  return findById(id);
}

async function remove(id) {
  const [res] = await pool.query(`DELETE FROM utr_advices WHERE id = ?`, [id]);
  return res.affectedRows > 0;
}

async function downloadPdf(id) {
  const advice = await findById(id);
  if (!advice) {
    const err = new Error('UTR advice not found');
    err.statusCode = 404;
    throw err;
  }
  const { utrHtml } = require('./utr-html');
  const { htmlToPdfBuffer } = require('../../utils/pdf');
  const buffer = await htmlToPdfBuffer(utrHtml(advice));
  const filename = `${String(advice.advice_no || `utr_${id}`).replace(/[^\w.\-]+/g, '_')}.pdf`;
  return { buffer, filename, advice };
}

module.exports = {
  calcTotals,
  listEligibleEmployees,
  listRotaPeriods,
  findAll,
  findById,
  previewFromVisits,
  create,
  update,
  remove,
  downloadPdf,
};
