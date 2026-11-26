const pool = require('../../config/db');
const { sendMail } = require('../../utils/mailer');
const privateClientsService = require('../private-clients/private-clients.service');
const templateService = require('../invoice-template/invoice-template.service');
const { invoiceHtml, buildVisitDescription } = require('../invoices/invoice-render');
const {
  invoiceEmailHtml,
  invoiceEmailText,
  invoiceEmailSubject,
} = require('../invoices/invoice-email');
const { toYmd } = require('../private-visits/private-visits.service');
const {
  visitMatchesPrivateClientClause,
} = require('../private-clients/private-client-visit-match');

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const PC_COLS = `pc.private_client_id, pc.first_name, pc.last_name, pc.client_short_name,
  pc.our_ref, pc.address, pc.invoice_no AS client_invoice_no, pc.type_of_care, pc.our_rate,
  pc.bill_to, pc.email, pc.email_2, pc.email_3, pc.description AS client_description`;

function asInvoiceClient(pc) {
  const display =
    pc.client_short_name ||
    `${pc.first_name || ''} ${pc.last_name === '-' ? '' : pc.last_name || ''}`.trim() ||
    pc.private_client_id;
  return {
    client_id: pc.private_client_id,
    private_client_id: pc.private_client_id,
    client_name: display,
    client_short_name: pc.client_short_name,
    first_name: pc.first_name,
    last_name: pc.last_name,
    our_ref: pc.our_ref,
    type_of_care: pc.type_of_care,
    our_rate: pc.our_rate,
    bill_to: pc.bill_to,
    email: pc.email,
    email_2: pc.email_2 || null,
    email_3: pc.email_3 || null,
    address: pc.address,
    invoice_no: pc.client_invoice_no || pc.invoice_no,
    description: pc.client_description || pc.description || null,
    display_name: display,
  };
}

function uniqueRecipients(...emails) {
  const seen = new Set();
  const out = [];
  for (const raw of emails) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

async function fetchVisits(client, periodStart, periodEnd) {
  const { sql: nameSql, params: nameParams } = visitMatchesPrivateClientClause(client);
  const [rows] = await pool.query(
    `SELECT visit_date, start_time, end_time, minutes, hours,
            planned_start_time, planned_end_time,
            actual_start_time, actual_end_time,
            CASE
              WHEN minutes IS NOT NULL AND minutes > 0 THEN ROUND(minutes / 60, 4)
              WHEN hours IS NOT NULL AND hours > 0 THEN hours
              ELSE 0
            END AS billable_hours
       FROM private_care_visits
      WHERE is_active = 1
        AND cancelled = 0
        AND visit_date >= ? AND visit_date <= ?
        AND ${nameSql}
        AND actual_start_time IS NOT NULL
        AND actual_end_time IS NOT NULL
        AND NOT (actual_start_time = '00:00:00' AND actual_end_time = '00:00:00')
      ORDER BY visit_date ASC, start_time ASC`,
    [periodStart, periodEnd, ...nameParams]
  );
  return rows.map((r) => ({
    ...r,
    // Prefer Minutes for display/billing when Hour column was blank/0 on the sheet.
    hours: Number(r.billable_hours) || Number(r.hours) || 0,
    time_slot: null,
    // Bill from actual times only (never fall back to planned).
    start_time: r.actual_start_time || r.start_time,
    end_time: r.actual_end_time || r.end_time,
  }));
}

async function sumHours(client, periodStart, periodEnd) {
  const { sql: nameSql, params: nameParams } = visitMatchesPrivateClientClause(client);
  const [[agg]] = await pool.query(
    `SELECT COALESCE(SUM(
              CASE
                WHEN minutes IS NOT NULL AND minutes > 0 THEN minutes / 60
                WHEN hours IS NOT NULL AND hours > 0 THEN hours
                ELSE 0
              END
            ), 0) AS total_hours,
            COUNT(*) AS visit_count
       FROM private_care_visits
      WHERE is_active = 1
        AND cancelled = 0
        AND visit_date >= ? AND visit_date <= ?
        AND ${nameSql}
        AND actual_start_time IS NOT NULL
        AND actual_end_time IS NOT NULL
        AND NOT (actual_start_time = '00:00:00' AND actual_end_time = '00:00:00')`,
    [periodStart, periodEnd, ...nameParams]
  );
  return agg;
}

async function list() {
  const [rows] = await pool.query(
    `SELECT i.*, pc.client_short_name, pc.first_name, pc.last_name, pc.email,
            pc.bill_to
       FROM private_invoices i
       JOIN private_clients pc ON pc.private_client_id = i.private_client_id
      ORDER BY i.created_at DESC`
  );
  return rows.map((r) => ({
    ...r,
    client_name:
      r.client_short_name ||
      `${r.first_name || ''} ${r.last_name === '-' ? '' : r.last_name || ''}`.trim(),
  }));
}

async function getById(id) {
  const [[row]] = await pool.query(
    `SELECT i.*, ${PC_COLS}
       FROM private_invoices i
       JOIN private_clients pc ON pc.private_client_id = i.private_client_id
      WHERE i.id = ? LIMIT 1`,
    [id]
  );
  if (!row) return null;

  const client = asInvoiceClient(row);
  const visits =
    row.period_start && row.period_end
      ? await fetchVisits(client, toYmd(row.period_start), toYmd(row.period_end))
      : [];

  const template = await templateService.getSettings();

  // Always use this invoice's own description. Client description is only a
  // default when generating new invoices — never override a saved invoice.
  const description = (row.description || '').trim() || '';

  return {
    ...row,
    client,
    visits,
    template,
    description,
  };
}

/**
 * Description: private_clients.description if set, else visit-derived default.
 */
function resolveDescription(client, visits, totalHours, periodStart, periodEnd) {
  const fromClient = (client.description || '').trim();
  if (fromClient) return fromClient;
  return buildVisitDescription(visits, totalHours, periodStart, periodEnd);
}

/**
 * Each private client has their own invoice sequence on private_clients.invoice_no
 * (e.g. LCAPC421113 → next P invoice LCAPC421114). The client Invoice No is then
 * updated to the issued number so the following invoice continues the sequence.
 * Falls back to the global template sequence when the client has no usable Invoice No.
 */
async function nextPrivateInvoiceNo(connection, privateClient) {
  const stored = String(privateClient.invoice_no || '').trim();
  const match = stored.match(/^(.*?)(\d+)$/);
  if (!match) {
    return templateService.nextInvoiceNo(connection);
  }

  const prefix = match[1];
  const padLen = match[2].length;
  let num = parseInt(match[2], 10);
  if (Number.isNaN(num)) {
    return templateService.nextInvoiceNo(connection);
  }

  await connection.query(
    `SELECT private_client_id FROM private_clients WHERE private_client_id = ? FOR UPDATE`,
    [privateClient.private_client_id]
  );

  const [allIssued] = await connection.query(
    `SELECT invoice_no FROM private_invoices WHERE private_client_id = ?`,
    [privateClient.private_client_id]
  );
  for (const row of allIssued) {
    const m = String(row.invoice_no || '').match(/^(.*?)(\d+)$/);
    if (!m || m[1] !== prefix) continue;
    const n = parseInt(m[2], 10);
    if (!Number.isNaN(n) && n > num) num = n;
  }

  const nextNum = num + 1;
  const invoiceNo = `${prefix}${String(nextNum).padStart(padLen, '0')}`;

  await connection.query(
    `UPDATE private_clients SET invoice_no = ? WHERE private_client_id = ?`,
    [invoiceNo, privateClient.private_client_id]
  );

  return invoiceNo;
}

async function generate({ private_client_id, period_start, period_end }) {
  if (!private_client_id) {
    const err = new Error('private_client_id is required');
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

  const pc = await privateClientsService.findById(private_client_id);
  if (!pc) {
    const err = new Error('Private client not found');
    err.statusCode = 404;
    throw err;
  }

  const client = asInvoiceClient({ ...pc, client_description: pc.description });
  const template = await templateService.getSettings();
  const rate = client.our_rate != null ? Number(client.our_rate) : 0;
  const visits = await fetchVisits(client, periodStart, periodEnd);
  const agg = await sumHours(client, periodStart, periodEnd);
  const totalHours = r2(agg?.total_hours);

  if (!totalHours) {
    const err = new Error(
      'No billable P C Rota hours found for this private client in the selected date range'
    );
    err.statusCode = 400;
    throw err;
  }

  const amount = r2(totalHours * rate);
  const description = resolveDescription(client, visits, totalHours, periodStart, periodEnd);
  const invoiceDate = toYmd(new Date());
  const dueDateText = template.due_date_text || 'Friday this Week';
  const periodName = `${periodStart} to ${periodEnd}`;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [[existingInv]] = await connection.query(
      `SELECT id, invoice_no FROM private_invoices
        WHERE private_client_id = ? AND period_start = ? AND period_end = ?
        LIMIT 1 FOR UPDATE`,
      [private_client_id, periodStart, periodEnd]
    );

    let invoiceNo;
    if (existingInv?.invoice_no) {
      // Re-generate for same period: keep the same invoice number.
      invoiceNo = existingInv.invoice_no;
      await connection.query(`DELETE FROM private_invoices WHERE id = ?`, [existingInv.id]);
    } else {
      invoiceNo = await nextPrivateInvoiceNo(connection, pc);
    }

    const [res] = await connection.query(
      `INSERT INTO private_invoices
         (invoice_no, invoice_date, private_client_id, period_name, period_start, period_end,
          description, due_date_text, total_hours, our_rate, amount, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')`,
      [
        invoiceNo,
        invoiceDate,
        private_client_id,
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

/**
 * Generate P Invoices for every active private client that has billable
 * PC Invoice Data hours in the selected date range.
 */
async function generateAll({ period_start, period_end }) {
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

  const clients = await privateClientsService.findAll();
  const list = Array.isArray(clients) ? clients : clients?.rows || [];
  const created = [];
  const skipped = [];
  const failed = [];

  for (const pc of list) {
    const id = pc.private_client_id;
    const name =
      pc.client_short_name ||
      `${pc.first_name || ''} ${pc.last_name === '-' ? '' : pc.last_name || ''}`.trim() ||
      id;
    try {
      const invoice = await generate({
        private_client_id: id,
        period_start: periodStart,
        period_end: periodEnd,
      });
      created.push({
        private_client_id: id,
        name,
        invoice_id: invoice?.id,
        invoice_no: invoice?.invoice_no,
        amount: invoice?.amount,
        total_hours: invoice?.total_hours,
      });
    } catch (err) {
      if (err.statusCode === 400 && /No billable/i.test(err.message || '')) {
        skipped.push({ private_client_id: id, name, reason: 'No billable hours' });
      } else {
        failed.push({ private_client_id: id, name, reason: err.message || 'Failed' });
      }
    }
  }

  if (!created.length && !failed.length) {
    const err = new Error(
      'No billable P C Rota hours found for any private client in the selected date range'
    );
    err.statusCode = 400;
    throw err;
  }

  return {
    period_start: periodStart,
    period_end: periodEnd,
    created_count: created.length,
    skipped_count: skipped.length,
    failed_count: failed.length,
    created,
    skipped,
    failed,
  };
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

  if (data.invoice_no !== undefined) {
    const invoiceNo = String(data.invoice_no || '').trim();
    if (!invoiceNo) {
      const err = new Error('Invoice No cannot be empty');
      err.statusCode = 400;
      throw err;
    }
    const [[dupe]] = await pool.query(
      `SELECT id FROM private_invoices WHERE invoice_no = ? AND id <> ? LIMIT 1`,
      [invoiceNo, id]
    );
    if (dupe) {
      const err = new Error(`Invoice No "${invoiceNo}" is already used by another invoice`);
      err.statusCode = 409;
      throw err;
    }
    sets.push('invoice_no = ?');
    vals.push(invoiceNo);
  }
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
  await pool.query(`UPDATE private_invoices SET ${sets.join(', ')} WHERE id = ?`, vals);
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
  const recipients = uniqueRecipients(client.email, client.email_2, client.email_3);
  if (!recipients.length) {
    const err = new Error('Private client has no email address configured');
    err.statusCode = 400;
    throw err;
  }

  const template = invoice.template || (await templateService.getSettings());
  const html = invoiceEmailHtml({ client, template });
  const text = invoiceEmailText({ client, template });

  const pdf = await downloadInvoicePdf(id);
  const attachments = [
    {
      filename: pdf.filename,
      content: pdf.buffer,
      contentType: 'application/pdf',
    },
  ];

  await sendMail({
    to: recipients.join(', '),
    subject: invoiceEmailSubject(invoice.invoice_no),
    html,
    text,
    attachments,
  });

  await pool.query(
    `UPDATE private_invoices
        SET status = 'sent',
            sent_at = NOW(),
            sent_to = ?,
            email_sent_count = COALESCE(email_sent_count, 0) + 1
      WHERE id = ?`,
    [recipients.join(', '), id]
  );
  return getById(id);
}

async function remove(id) {
  const [res] = await pool.query(`DELETE FROM private_invoices WHERE id = ?`, [id]);
  return res.affectedRows > 0;
}

/**
 * Recalculate hours/amount on draft private invoices using name-matched visits.
 */
async function recalculateDrafts() {
  const [rows] = await pool.query(
    `SELECT i.id, i.private_client_id, i.period_start, i.period_end, i.our_rate, i.status,
            pc.first_name, pc.last_name, pc.client_short_name, pc.description AS client_description
       FROM private_invoices i
       JOIN private_clients pc ON pc.private_client_id = i.private_client_id
      WHERE i.status = 'draft'`
  );
  let updated = 0;
  for (const row of rows) {
    const client = asInvoiceClient(row);
    const start = toYmd(row.period_start);
    const end = toYmd(row.period_end);
    if (!start || !end) continue;
    const agg = await sumHours(client, start, end);
    const totalHours = r2(agg?.total_hours);
    const rate = row.our_rate != null ? Number(row.our_rate) : 0;
    const amount = r2(totalHours * rate);
    // Do not overwrite description — each invoice keeps its own edited text.
    await pool.query(
      `UPDATE private_invoices
          SET total_hours = ?, amount = ?
        WHERE id = ?`,
      [totalHours, amount, row.id]
    );
    updated += 1;
  }
  return { drafts: rows.length, updated };
}

async function downloadInvoicePdf(id) {
  const invoice = await getById(id);
  if (!invoice) {
    const err = new Error('Invoice not found');
    err.statusCode = 404;
    throw err;
  }
  const html = invoiceHtml({
    template: invoice.template,
    client: invoice.client,
    invoice,
    visits: invoice.visits || [],
  });
  const { htmlToPdfBuffer } = require('../../utils/pdf');
  const buffer = await htmlToPdfBuffer(html);
  const invoiceNo = String(invoice.invoice_no || `invoice-${id}`).trim();
  const clientName = String(
    invoice.client?.client_short_name ||
      invoice.client?.display_name ||
      invoice.private_client_id ||
      ''
  )
    .replace(/[^\w.\- ,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    buffer,
    filename: clientName
      ? `Invoice No ${invoiceNo} ${clientName}.pdf`
      : `Invoice No ${invoiceNo}.pdf`,
  };
}

async function downloadInvoicesZip(ids = []) {
  const list = [...new Set((ids || []).map(Number).filter(Boolean))];
  if (!list.length) {
    const err = new Error('Select at least one invoice');
    err.statusCode = 400;
    throw err;
  }

  const { htmlToPdfBuffer } = require('../../utils/pdf');
  const { buildZipBuffer } = require('../../utils/zip');
  const files = [];

  for (const id of list) {
    const invoice = await getById(id);
    if (!invoice) continue;
    const html = invoiceHtml({
      template: invoice.template,
      client: invoice.client,
      invoice,
      visits: invoice.visits || [],
    });
    const pdf = await htmlToPdfBuffer(html);
    const invoiceNo = String(invoice.invoice_no || `invoice-${id}`).trim();
    const clientName = String(
      invoice.client?.client_short_name ||
        invoice.client?.display_name ||
        invoice.private_client_id ||
        ''
    )
      .replace(/[^\w.\- ,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    files.push({
      name: clientName
        ? `Invoice No ${invoiceNo} ${clientName}.pdf`
        : `Invoice No ${invoiceNo}.pdf`,
      content: pdf,
    });
  }

  if (!files.length) {
    const err = new Error('No invoices found for the selected ids');
    err.statusCode = 404;
    throw err;
  }

  const folder = `private_invoices_pdf_${new Date().toISOString().slice(0, 10)}`;
  const buffer = await buildZipBuffer(files, folder);
  return { buffer, filename: `${folder}.zip`, count: files.length };
}

module.exports = {
  list,
  getById,
  generate,
  generateAll,
  update,
  send,
  remove,
  recalculateDrafts,
  downloadInvoicePdf,
  downloadInvoicesZip,
};
