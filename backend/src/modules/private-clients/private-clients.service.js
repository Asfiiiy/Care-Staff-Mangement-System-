const pool = require('../../config/db');

const COLUMNS = `id, private_client_id, first_name, last_name, client_short_name,
                 our_ref, address, invoice_no, type_of_care, our_rate, bill_to, email, email_2, email_3,
                 description, is_active, created_at, updated_at`;

function normKey(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const IMPORT_FIELD_ALIASES = {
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
  our_ref: ['our ref', 'our_ref'],
  address: ['address'],
  invoice_no: ['invoice no', 'invoice_no', 'invoice number', 'invoice #'],
  type_of_care: ['type of care', 'type_of_care'],
  our_rate: ['our rate', 'our_rate', 'rate'],
  bill_to: ['bill to', 'bill_to'],
  email: ['email'],
  email_2: ['email 2', 'email_2', 'email2', 'second email', 'alt email'],
  email_3: [
    'email 3',
    'email_3',
    'email3',
    'third email',
    'company email',
    'office email',
  ],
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
  const full = `${row.first_name || ''} ${row.last_name || ''}`.trim();
  return full || row.private_client_id || '—';
}

function normalizePayload(data, { includeDescription = true } = {}) {
  const first =
    trimOrNull(data.client_first_name) || trimOrNull(data.first_name) || 'Unknown';
  let last = trimOrNull(data.client_last_name) || trimOrNull(data.last_name);
  last = last || '-';

  const rateRaw = data.our_rate;
  const ourRate =
    rateRaw != null && rateRaw !== ''
      ? parseRate(rateRaw) ?? (Number.isNaN(Number(rateRaw)) ? null : Number(rateRaw))
      : null;

  const out = {
    private_client_id: trimOrNull(data.private_client_id),
    first_name: first,
    last_name: last,
    client_short_name: trimOrNull(data.client_short_name),
    our_ref: trimOrNull(data.our_ref),
    address: trimOrNull(data.address),
    invoice_no: trimOrNull(data.invoice_no),
    type_of_care: trimOrNull(data.type_of_care),
    our_rate: ourRate,
    bill_to: trimOrNull(data.bill_to),
    email: trimOrNull(data.email),
    email_2: trimOrNull(data.email_2),
    email_3: trimOrNull(data.email_3),
    is_active: data.is_active !== false && data.is_active !== 0 ? 1 : 0,
  };

  if (includeDescription) {
    out.description = trimOrNull(data.description);
  }

  return out;
}

async function generatePrivateClientId(connection) {
  const year = new Date().getFullYear();
  const prefix = `PCL-${year}-`;
  const [rows] = await connection.query(
    `SELECT private_client_id FROM private_clients
      WHERE private_client_id LIKE ?
      ORDER BY private_client_id DESC LIMIT 1 FOR UPDATE`,
    [`${prefix}%`]
  );
  let next = 1;
  if (rows.length) {
    const lastSeq = parseInt(rows[0].private_client_id.slice(prefix.length), 10);
    if (!Number.isNaN(lastSeq)) next = lastSeq + 1;
  }
  return `${prefix}${String(next).padStart(4, '0')}`;
}

async function findAll({ search } = {}) {
  const where = ['is_active = 1'];
  const params = [];
  if (search) {
    where.push(
      `(private_client_id LIKE ? OR client_short_name LIKE ?
        OR first_name LIKE ? OR last_name LIKE ?
        OR our_ref LIKE ? OR invoice_no LIKE ? OR email LIKE ? OR email_2 LIKE ? OR email_3 LIKE ?
        OR bill_to LIKE ? OR address LIKE ? OR description LIKE ?)`
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like, like, like, like, like, like, like, like);
  }
  const [rows] = await pool.query(
    `SELECT ${COLUMNS} FROM private_clients WHERE ${where.join(' AND ')}
     ORDER BY client_short_name ASC, first_name ASC, last_name ASC`,
    params
  );
  return rows.map((r) => ({ ...r, display_name: displayName(r) }));
}

async function findById(privateClientId) {
  const [[row]] = await pool.query(
    `SELECT ${COLUMNS} FROM private_clients WHERE private_client_id = ? LIMIT 1`,
    [privateClientId]
  );
  if (!row) return null;
  return { ...row, display_name: displayName(row) };
}

async function create(data) {
  const f = normalizePayload(data);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const id = f.private_client_id || (await generatePrivateClientId(connection));
    if (f.private_client_id) {
      const [[exists]] = await connection.query(
        `SELECT private_client_id FROM private_clients WHERE private_client_id = ? LIMIT 1`,
        [id]
      );
      if (exists) {
        const err = new Error('A private client with this ID already exists');
        err.statusCode = 409;
        throw err;
      }
    }
    await connection.query(
      `INSERT INTO private_clients
         (private_client_id, first_name, last_name, client_short_name,
          our_ref, address, invoice_no, type_of_care, our_rate, bill_to, email, email_2, email_3,
          description, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        f.first_name,
        f.last_name,
        f.client_short_name,
        f.our_ref,
        f.address,
        f.invoice_no,
        f.type_of_care,
        f.our_rate,
        f.bill_to,
        f.email,
        f.email_2,
        f.email_3,
        f.description,
        f.is_active,
      ]
    );
    await connection.commit();
    return findById(id);
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

async function update(privateClientId, data) {
  const existing = await findById(privateClientId);
  if (!existing) return null;

  const requestedId = trimOrNull(data.private_client_id) || privateClientId;
  const f = normalizePayload({
    ...existing,
    ...data,
    private_client_id: requestedId,
  });

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    if (requestedId !== privateClientId) {
      const [[clash]] = await connection.query(
        `SELECT private_client_id FROM private_clients
          WHERE private_client_id = ? LIMIT 1`,
        [requestedId]
      );
      if (clash) {
        const err = new Error('A private client with this ID already exists');
        err.statusCode = 409;
        throw err;
      }
      // FK children use ON UPDATE CASCADE for private_client_id.
      await connection.query(
        `UPDATE private_clients SET private_client_id = ? WHERE private_client_id = ?`,
        [requestedId, privateClientId]
      );
    }

    await connection.query(
      `UPDATE private_clients SET
         first_name = ?, last_name = ?, client_short_name = ?,
         our_ref = ?, address = ?, invoice_no = ?, type_of_care = ?,
         our_rate = ?, bill_to = ?, email = ?, email_2 = ?, email_3 = ?, description = ?
       WHERE private_client_id = ?`,
      [
        f.first_name,
        f.last_name,
        f.client_short_name,
        f.our_ref,
        f.address,
        f.invoice_no,
        f.type_of_care,
        f.our_rate,
        f.bill_to,
        f.email,
        f.email_2,
        f.email_3,
        f.description,
        requestedId,
      ]
    );

    await connection.commit();
    return findById(requestedId);
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

async function remove(privateClientId) {
  const [[row]] = await pool.query(
    `SELECT private_client_id FROM private_clients WHERE private_client_id = ? LIMIT 1`,
    [privateClientId]
  );
  if (!row) return null;
  await pool.query(`UPDATE private_clients SET is_active = 0 WHERE private_client_id = ?`, [
    privateClientId,
  ]);
  return findById(privateClientId);
}

/**
 * Upsert from import. Description is intentionally ignored (set later in UI).
 * Match key: invoice_no when present, else create a new row.
 */
async function upsertFromImport(connection, mapped) {
  const f = normalizePayload(
    {
      client_first_name: pickMapped(mapped, 'client_first_name'),
      client_last_name: pickMapped(mapped, 'client_last_name'),
      client_short_name: pickMapped(mapped, 'client_short_name'),
      our_ref: pickMapped(mapped, 'our_ref'),
      address: pickMapped(mapped, 'address'),
      invoice_no: pickMapped(mapped, 'invoice_no'),
      type_of_care: pickMapped(mapped, 'type_of_care'),
      our_rate: pickMapped(mapped, 'our_rate'),
      bill_to: pickMapped(mapped, 'bill_to'),
      email: pickMapped(mapped, 'email'),
      email_2: pickMapped(mapped, 'email_2'),
      email_3: pickMapped(mapped, 'email_3'),
    },
    { includeDescription: false }
  );

  if (!f.client_short_name && f.first_name === 'Unknown' && f.last_name === '-') {
    const err = new Error(
      'Client First Name, Client Second Name, or Client Short Name is required'
    );
    err.statusCode = 400;
    throw err;
  }

  let existingId = null;
  if (f.invoice_no) {
    const [[byInvoice]] = await connection.query(
      `SELECT private_client_id FROM private_clients
        WHERE invoice_no = ? AND is_active = 1 LIMIT 1`,
      [f.invoice_no]
    );
    if (byInvoice) existingId = byInvoice.private_client_id;
  }

  if (existingId) {
    await connection.query(
      `UPDATE private_clients SET
         first_name = ?, last_name = ?, client_short_name = ?,
         our_ref = ?, address = ?, invoice_no = ?, type_of_care = ?,
         our_rate = ?, bill_to = ?, email = ?, email_2 = ?, email_3 = ?, is_active = 1
       WHERE private_client_id = ?`,
      [
        f.first_name,
        f.last_name,
        f.client_short_name,
        f.our_ref,
        f.address,
        f.invoice_no,
        f.type_of_care,
        f.our_rate,
        f.bill_to,
        f.email,
        f.email_2,
        f.email_3,
        existingId,
      ]
    );
    return existingId;
  }

  const id = await generatePrivateClientId(connection);
  await connection.query(
    `INSERT INTO private_clients
       (private_client_id, first_name, last_name, client_short_name,
        our_ref, address, invoice_no, type_of_care, our_rate, bill_to, email, email_2, email_3, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      id,
      f.first_name,
      f.last_name,
      f.client_short_name,
      f.our_ref,
      f.address,
      f.invoice_no,
      f.type_of_care,
      f.our_rate,
      f.bill_to,
      f.email,
      f.email_2,
      f.email_3,
    ]
  );
  return id;
}

module.exports = {
  findAll,
  findById,
  create,
  update,
  remove,
  upsertFromImport,
  displayName,
};
