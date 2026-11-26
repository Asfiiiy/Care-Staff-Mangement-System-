const pool = require('../../config/db');
const { unlinkMismatchedVisits } = require('./client-visit-match');

const COLUMNS = `id, client_id, client_name, client_short_name, first_name, last_name,
                 our_ref, type_of_care, our_rate, bill_to, email, email_2,
                 address, phone, notes, is_active, created_at, updated_at`;

function normKey(s) {
  return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

const IMPORT_FIELD_ALIASES = {
  client_id: ['client id', 'client_id'],
  client_first_name: ['client first name', 'client_first_name', 'first name', 'first_name'],
  client_last_name: [
    'client second name',
    'client last name',
    'client_last_name',
    'second name',
    'last name',
    'last_name',
  ],
  client_short_name: ['client short name', 'client_short_name', 'short name'],
  client_name: ['client name', 'client_name', 'name'],
  our_ref: ['our ref', 'our_ref'],
  type_of_care: ['type of care', 'type_of_care'],
  our_rate: ['our rate', 'our_rate', 'rate'],
  bill_to: ['bill to', 'bill_to'],
  email: ['email'],
  email_2: ['email 2', 'email_2', 'email2'],
};

function pickMapped(mapped, field) {
  if (mapped[field] != null && String(mapped[field]).trim() !== '') return mapped[field];
  const aliases = IMPORT_FIELD_ALIASES[field] || [field.replace(/_/g, ' ')];
  for (const [key, val] of Object.entries(mapped || {})) {
    const nk = normKey(key);
    if (aliases.some((a) => nk === a) && val != null && String(val).trim() !== '') return val;
  }
  return null;
}

function parseClientName(name) {
  const s = String(name || '').trim();
  if (!s) return { first: 'Unknown', last: '-', full: '' };
  const parts = s.split(/\s+/);
  if (parts.length === 1) return { first: parts[0], last: '-', full: s };
  return { first: parts[0], last: parts.slice(1).join(' '), full: s };
}

/** Parse rates like 20.95, £20.95/hour */
function parseRate(v) {
  if (v == null || v === '') return null;
  let s = String(v).trim();
  s = s
    .replace(/[£$€]/g, '')
    .replace(/\/hour/gi, '')
    .replace(/per\s*hour/gi, '')
    .replace(/\bhr\b/gi, '')
    .trim();
  const direct = Number(s);
  if (!Number.isNaN(direct)) return Math.round(direct * 100) / 100;
  const m = s.match(/[\d]+(?:\.\d+)?/);
  if (m) {
    const n = Number(m[0]);
    return Number.isNaN(n) ? null : Math.round(n * 100) / 100;
  }
  return null;
}

function trimOrNull(v) {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function displayName(row) {
  if (row.client_short_name) return row.client_short_name;
  if (row.client_name) return row.client_name;
  const full = `${row.first_name || ''} ${row.last_name || ''}`.trim();
  return full || row.client_id || '—';
}

function buildClientName({ client_short_name, first_name, last_name, client_name }) {
  const short = trimOrNull(client_short_name);
  if (short) return short;
  const legacy = trimOrNull(client_name);
  if (legacy) return legacy;
  const first = trimOrNull(first_name) || 'Unknown';
  const last = trimOrNull(last_name);
  if (last && last !== '-') return `${first} ${last}`.trim();
  return first;
}

function normalizePayload(data) {
  let first = trimOrNull(data.client_first_name) || trimOrNull(data.first_name);
  let last = trimOrNull(data.client_last_name) || trimOrNull(data.last_name);
  const short = trimOrNull(data.client_short_name);
  const legacyName = trimOrNull(data.client_name);

  if (!first && legacyName) {
    const parsed = parseClientName(legacyName);
    first = parsed.first;
    last = last || parsed.last;
  }
  first = first || 'Unknown';
  last = last || '-';

  const clientName = buildClientName({
    client_short_name: short,
    first_name: first,
    last_name: last,
    client_name: legacyName,
  });

  const rateRaw = data.our_rate;
  const ourRate =
    rateRaw != null && rateRaw !== ''
      ? parseRate(rateRaw) ?? (Number.isNaN(Number(rateRaw)) ? null : Number(rateRaw))
      : null;

  return {
    client_id: data.client_id?.trim() || null,
    client_name: clientName,
    client_short_name: short,
    first_name: first,
    last_name: last,
    our_ref: trimOrNull(data.our_ref),
    type_of_care: trimOrNull(data.type_of_care),
    our_rate: ourRate,
    bill_to: trimOrNull(data.bill_to),
    email: trimOrNull(data.email),
    email_2: trimOrNull(data.email_2),
    address: trimOrNull(data.address),
    phone: trimOrNull(data.phone),
    notes: trimOrNull(data.notes),
    is_active: data.is_active !== false && data.is_active !== 0 ? 1 : 0,
  };
}

async function generateClientId(connection) {
  const year = new Date().getFullYear();
  const prefix = `CLI-${year}-`;
  const [rows] = await connection.query(
    `SELECT client_id FROM clients
      WHERE client_id LIKE ?
      ORDER BY client_id DESC LIMIT 1 FOR UPDATE`,
    [`${prefix}%`]
  );
  let next = 1;
  if (rows.length) {
    const lastSeq = parseInt(rows[0].client_id.slice(prefix.length), 10);
    if (!Number.isNaN(lastSeq)) next = lastSeq + 1;
  }
  return `${prefix}${String(next).padStart(4, '0')}`;
}

async function findAll({ search } = {}) {
  const where = ['is_active = 1'];
  const params = [];
  if (search) {
    where.push(
      `(client_id LIKE ? OR client_name LIKE ? OR client_short_name LIKE ?
        OR first_name LIKE ? OR last_name LIKE ?
        OR our_ref LIKE ? OR email LIKE ? OR email_2 LIKE ? OR bill_to LIKE ?)`
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like, like, like, like, like);
  }
  const [rows] = await pool.query(
    `SELECT ${COLUMNS} FROM clients WHERE ${where.join(' AND ')}
     ORDER BY client_short_name ASC, first_name ASC, last_name ASC`,
    params
  );
  return rows.map((r) => ({ ...r, display_name: displayName(r) }));
}

async function findByClientId(clientId) {
  const [[row]] = await pool.query(
    `SELECT ${COLUMNS} FROM clients WHERE client_id = ? LIMIT 1`,
    [clientId]
  );
  if (!row) return null;
  return { ...row, display_name: displayName(row) };
}

async function create(data) {
  const f = normalizePayload(data);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const clientId = f.client_id || (await generateClientId(connection));
    if (f.client_id) {
      const [[exists]] = await connection.query(
        `SELECT client_id FROM clients WHERE client_id = ? LIMIT 1`,
        [clientId]
      );
      if (exists) {
        const err = new Error('A client with this Client ID already exists');
        err.statusCode = 409;
        throw err;
      }
    }
    await connection.query(
      `INSERT INTO clients
         (client_id, client_name, client_short_name, first_name, last_name,
          our_ref, type_of_care, our_rate, bill_to, email, email_2,
          address, phone, notes, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        clientId, f.client_name, f.client_short_name, f.first_name, f.last_name,
        f.our_ref, f.type_of_care, f.our_rate, f.bill_to, f.email, f.email_2,
        f.address, f.phone, f.notes, f.is_active,
      ]
    );
    await connection.commit();
    return findByClientId(clientId);
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

async function update(clientId, data) {
  const existing = await findByClientId(clientId);
  if (!existing) return null;
  const f = normalizePayload({ ...existing, ...data, client_id: clientId });
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query(
      `UPDATE clients SET
         client_name = ?, client_short_name = ?, first_name = ?, last_name = ?,
         our_ref = ?, type_of_care = ?, our_rate = ?, bill_to = ?,
         email = ?, email_2 = ?, address = ?, phone = ?, notes = ?
       WHERE client_id = ?`,
      [
        f.client_name, f.client_short_name, f.first_name, f.last_name,
        f.our_ref, f.type_of_care, f.our_rate, f.bill_to,
        f.email, f.email_2, f.address, f.phone, f.notes, clientId,
      ]
    );
    await unlinkMismatchedVisits(connection, { ...f, client_id: clientId });
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
  return findByClientId(clientId);
}

async function remove(clientId) {
  const [[row]] = await pool.query(
    `SELECT client_id FROM clients WHERE client_id = ? LIMIT 1`,
    [clientId]
  );
  if (!row) return null;
  await pool.query(`UPDATE clients SET is_active = 0 WHERE client_id = ?`, [clientId]);
  return findByClientId(clientId);
}

async function bulkRemove(ids) {
  if (!Array.isArray(ids) || !ids.length) return 0;
  const [res] = await pool.query(
    `UPDATE clients SET is_active = 0 WHERE client_id IN (?)`,
    [ids]
  );
  return res.affectedRows;
}

/** Upsert from import row (by client_id). */
async function upsertFromImport(connection, mapped) {
  const clientId = trimOrNull(pickMapped(mapped, 'client_id'));
  if (!clientId) {
    const err = new Error('Client ID is required');
    err.statusCode = 400;
    throw err;
  }

  const f = normalizePayload({
    client_id: clientId,
    client_first_name: pickMapped(mapped, 'client_first_name'),
    client_last_name: pickMapped(mapped, 'client_last_name'),
    client_short_name: pickMapped(mapped, 'client_short_name'),
    client_name: pickMapped(mapped, 'client_name'),
    our_ref: pickMapped(mapped, 'our_ref'),
    type_of_care: pickMapped(mapped, 'type_of_care'),
    our_rate: pickMapped(mapped, 'our_rate'),
    bill_to: pickMapped(mapped, 'bill_to'),
    email: pickMapped(mapped, 'email'),
    email_2: pickMapped(mapped, 'email_2'),
  });

  if (!f.client_short_name && f.first_name === 'Unknown' && f.last_name === '-') {
    const err = new Error('Client First Name, Client Second Name, or Client Short Name is required');
    err.statusCode = 400;
    throw err;
  }

  const [[exists]] = await connection.query(
    `SELECT client_id FROM clients WHERE client_id = ? LIMIT 1`,
    [clientId]
  );
  if (exists) {
    await connection.query(
      `UPDATE clients SET
         client_name = ?, client_short_name = ?, first_name = ?, last_name = ?,
         our_ref = ?, type_of_care = ?, our_rate = ?, bill_to = ?,
         email = ?, email_2 = ?, is_active = 1
       WHERE client_id = ?`,
      [
        f.client_name, f.client_short_name, f.first_name, f.last_name,
        f.our_ref, f.type_of_care, f.our_rate, f.bill_to,
        f.email, f.email_2, clientId,
      ]
    );
  } else {
    await connection.query(
      `INSERT INTO clients
         (client_id, client_name, client_short_name, first_name, last_name,
          our_ref, type_of_care, our_rate, bill_to, email, email_2, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        clientId, f.client_name, f.client_short_name, f.first_name, f.last_name,
        f.our_ref, f.type_of_care, f.our_rate, f.bill_to, f.email, f.email_2,
      ]
    );
  }
  await unlinkMismatchedVisits(connection, { ...f, client_id: clientId });
  return clientId;
}

module.exports = {
  findAll,
  findByClientId,
  create,
  update,
  remove,
  bulkRemove,
  upsertFromImport,
  generateClientId,
  displayName,
};
