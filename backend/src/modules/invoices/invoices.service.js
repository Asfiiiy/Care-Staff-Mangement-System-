const pool = require('../../config/db');
const { toYmd } = require('../visits/visit-diff');
const { sendMail } = require('../../utils/mailer');
const clientsService = require('../clients/clients.service');
const { visitMatchesClientClause } = require('../clients/client-visit-match');
const templateService = require('../invoice-template/invoice-template.service');
const { invoiceHtml, buildVisitDescription, looksLikeRawTimes } = require('./invoice-render');
const {
  invoiceEmailHtml,
  invoiceEmailText,
  invoiceEmailSubject,
} = require('./invoice-email');

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const CLIENT_COLS = `c.client_id, c.client_name, c.client_short_name, c.first_name, c.last_name,
  c.our_ref, c.type_of_care, c.our_rate, c.bill_to, c.email, c.email_2`;

function scopeParams(periodStart, periodEnd, rotaPeriodId, client) {
  const match = visitMatchesClientClause(client);
  const params = [...match.params];
  if (periodStart && periodEnd) {
    return {
      filter: 'AND visit_date >= ? AND visit_date <= ?',
      matchSql: match.sql,
      params: [periodStart, periodEnd, ...params],
    };
  }
  if (rotaPeriodId) {
    return {
      filter: 'AND rota_period_id = ?',
      matchSql: match.sql,
      params: [rotaPeriodId, ...params],
    };
  }
  return null;
}

async function fetchVisitsForInvoice(client, { rotaPeriodId, periodStart, periodEnd } = {}) {
  const scope = scopeParams(periodStart, periodEnd, rotaPeriodId, client);
  if (!scope) return [];

  const [rows] = await pool.query(
    `SELECT visit_date, time_slot, start_time, end_time, minutes, hours, week_label
       FROM care_visits
      WHERE is_active = 1 ${scope.filter}
        AND ${scope.matchSql}
      ORDER BY visit_date ASC, start_time ASC`,
    scope.params
  );
  return rows;
}

async function sumVisitHours(client, { rotaPeriodId, periodStart, periodEnd } = {}) {
  const scope = scopeParams(periodStart, periodEnd, rotaPeriodId, client);
  if (!scope) return { total_hours: 0, visit_count: 0 };

  const [[agg]] = await pool.query(
    `SELECT COALESCE(SUM(hours), 0) AS total_hours, COUNT(*) AS visit_count
       FROM care_visits
      WHERE is_active = 1 ${scope.filter}
        AND ${scope.matchSql}`,
    scope.params
  );
  return agg;
}

async function list() {
  const [rows] = await pool.query(
    `SELECT i.*, c.client_name, c.client_short_name, c.email, c.email_2
       FROM client_invoices i
       JOIN clients c ON c.client_id = i.client_id
      ORDER BY i.created_at DESC`
  );
  return rows;
}

async function getById(id) {
  const [[row]] = await pool.query(
    `SELECT i.*, ${CLIENT_COLS}
       FROM client_invoices i
       JOIN clients c ON c.client_id = i.client_id
      WHERE i.id = ? LIMIT 1`,
    [id]
  );
  if (!row) return null;

  const client = {
    client_id: row.client_id,
    client_name: row.client_name,
    client_short_name: row.client_short_name,
    first_name: row.first_name,
    last_name: row.last_name,
    our_ref: row.our_ref,
    type_of_care: row.type_of_care,
    our_rate: row.our_rate,
    bill_to: row.bill_to,
    email: row.email,
    email_2: row.email_2,
    display_name: clientsService.displayName(row),
  };

  const visits =
    row.period_start && row.period_end
      ? await fetchVisitsForInvoice(client, {
          periodStart: toYmd(row.period_start),
          periodEnd: toYmd(row.period_end),
        })
      : row.rota_period_id
        ? await fetchVisitsForInvoice(client, { rotaPeriodId: row.rota_period_id })
        : [];

  const template = await templateService.getSettings();

  const builtDesc = visits.length
    ? buildVisitDescription(visits, row.total_hours, row.period_start, row.period_end)
    : '';
  const useBuilt =
    builtDesc &&
    (!row.description || looksLikeRawTimes(row.description));

  return {
    ...row,
    client,
    visits,
    template,
    description: useBuilt ? builtDesc : row.description || builtDesc,
  };
}

async function generate({ client_id, period_start, period_end, rota_period_id }) {
  if (!client_id) {
    const err = new Error('client_id is required');
    err.statusCode = 400;
    throw err;
  }

  const periodStart = toYmd(period_start);
  const periodEnd = toYmd(period_end);
  if (!periodStart || !periodEnd) {
    const err = new Error('period_start and period_end are required');
    err.statusCode = 400;
    throw err;
  }
  if (periodStart > periodEnd) {
    const err = new Error('Start date must be on or before end date');
    err.statusCode = 400;
    throw err;
  }

  const client = await clientsService.findByClientId(client_id);
  if (!client) {
    const err = new Error('Client not found');
    err.statusCode = 404;
    throw err;
  }

  let periodName = `${periodStart} to ${periodEnd}`;
  let linkedRotaPeriodId = rota_period_id || null;

  if (rota_period_id) {
    const [[period]] = await pool.query(
      `SELECT id, name, start_date, end_date FROM rota_periods WHERE id = ? LIMIT 1`,
      [rota_period_id]
    );
    if (period) {
      periodName = period.name;
      linkedRotaPeriodId = period.id;
    }
  }

  const template = await templateService.getSettings();
  const rate = client.our_rate != null ? Number(client.our_rate) : 0;
  const scope = { periodStart, periodEnd };
  const visits = await fetchVisitsForInvoice(client, scope);
  const agg = await sumVisitHours(client, scope);

  const totalHours = r2(agg?.total_hours);
  if (!totalHours) {
    const err = new Error('No billable visit hours found for this client in the selected date range');
    err.statusCode = 400;
    throw err;
  }

  const amount = r2(totalHours * rate);
  const description = buildVisitDescription(visits, totalHours, periodStart, periodEnd);
  const invoiceDate = toYmd(new Date());
  const dueDateText = template.due_date_text || 'Friday this Week';

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query(
      `DELETE FROM client_invoices
        WHERE client_id = ? AND period_start = ? AND period_end = ?`,
      [client_id, periodStart, periodEnd]
    );
    const invoiceNo = await templateService.nextInvoiceNo(connection);
    const [res] = await connection.query(
      `INSERT INTO client_invoices
         (invoice_no, invoice_date, client_id, rota_period_id, period_name, period_start, period_end,
          description, due_date_text, total_hours, our_rate, amount, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')`,
      [
        invoiceNo,
        invoiceDate,
        client_id,
        linkedRotaPeriodId,
        periodName,
        periodStart,
        periodEnd,
        description,
        dueDateText,
        totalHours,
        rate,
        amount,
      ]
    );
    await connection.commit();
    return getById(res.insertId);
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

async function update(id, data) {
  const existing = await getById(id);
  if (!existing) return null;

  const totalHours =
    data.total_hours !== undefined ? r2(data.total_hours) : r2(existing.total_hours);
  const ourRate =
    data.our_rate !== undefined ? r2(data.our_rate) : r2(existing.our_rate);
  const amount =
    data.amount !== undefined ? r2(data.amount) : r2(totalHours * ourRate);

  const sets = ['total_hours = ?', 'our_rate = ?', 'amount = ?'];
  const vals = [totalHours, ourRate, amount];

  if (data.invoice_date !== undefined) {
    sets.push('invoice_date = ?');
    vals.push(data.invoice_date || null);
  }
  if (data.description !== undefined) {
    sets.push('description = ?');
    vals.push(data.description);
  }
  if (data.due_date_text !== undefined) {
    sets.push('due_date_text = ?');
    vals.push(data.due_date_text);
  }

  vals.push(id);
  await pool.query(`UPDATE client_invoices SET ${sets.join(', ')} WHERE id = ?`, vals);
  return getById(id);
}

async function send(id) {
  const invoice = await getById(id);
  if (!invoice) {
    const err = new Error('Invoice not found');
    err.statusCode = 404;
    throw err;
  }

  const client = invoice.client;
  const recipients = [client.email, client.email_2].filter(Boolean);
  if (!recipients.length) {
    const err = new Error('Client has no email address configured');
    err.statusCode = 400;
    throw err;
  }

  const template = invoice.template || (await templateService.getSettings());
  const html = invoiceEmailHtml({ client, template });
  const text = invoiceEmailText({ client, template });

  await sendMail({
    to: recipients.join(', '),
    subject: invoiceEmailSubject(invoice.invoice_no),
    html,
    text,
  });

  await pool.query(
    `UPDATE client_invoices SET status = 'sent', sent_at = NOW(), sent_to = ? WHERE id = ?`,
    [recipients.join(', '), id]
  );
  return getById(id);
}

async function remove(id) {
  const [res] = await pool.query(`DELETE FROM client_invoices WHERE id = ?`, [id]);
  return res.affectedRows > 0;
}

module.exports = { list, getById, generate, update, send, remove };
