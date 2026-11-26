/**
 * Align private_care_visits with private_clients for invoicing.
 * Sheet "Client ID" often belongs to another client; prefer client forename/surname.
 */

function trimOrNull(v) {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function normName(v) {
  return String(v ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function namesMatchClient(client, firstName, lastName) {
  if (!client) return false;
  const vf = normName(firstName);
  const vl = normName(lastName);
  if (!vf) return false;

  const cf = normName(client.first_name);
  const cl = normName(client.last_name === '-' ? '' : client.last_name);
  if (!cf) return false;

  if (vf === cf && (cl === '' || vl === cl || vl === '')) return true;

  const visitFull = normName([firstName, lastName].filter(Boolean).join(' '));
  const clientFull = normName(
    [client.first_name, client.last_name === '-' ? '' : client.last_name]
      .filter(Boolean)
      .join(' ')
  );
  if (visitFull && clientFull && visitFull === clientFull) return true;

  const short = normName(client.client_short_name);
  if (short && (visitFull === short || vf === short)) return true;

  return false;
}

/**
 * SQL + params: visit rows whose stored client name matches this private client.
 * Used when summing hours for P Invoices (does not rely on sheet Client ID).
 */
function visitMatchesPrivateClientClause(client, tableAlias = '') {
  const p = tableAlias ? `${tableAlias}.` : '';
  const first = trimOrNull(client.first_name);
  const last = trimOrNull(client.last_name);
  if (!first) {
    return { sql: '0 = 1', params: [] };
  }

  const full = [first, last && last !== '-' ? last : null].filter(Boolean).join(' ');
  const parts = [
    `(LOWER(TRIM(IFNULL(${p}client_first_name, ''))) = LOWER(?) AND (
        ? IS NULL OR ? = '-' OR TRIM(IFNULL(${p}client_last_name, '')) = ''
        OR LOWER(TRIM(IFNULL(${p}client_last_name, ''))) = LOWER(?)
     ))`,
    `LOWER(TRIM(CONCAT(IFNULL(${p}client_first_name, ''), ' ', IFNULL(${p}client_last_name, '')))) = LOWER(?)`,
  ];
  const params = [first, last, last, last || '', full];

  return { sql: `(${parts.join(' OR ')})`, params };
}

/**
 * Resolve private_clients row: name first; sheet Client ID only if it agrees with the name.
 */
async function resolvePrivateClient(connection, { sheetClientId, firstName, lastName }) {
  const first = trimOrNull(firstName);
  const last = trimOrNull(lastName);
  const cid = trimOrNull(sheetClientId);

  if (first) {
    const [[byName]] = await connection.query(
      `SELECT private_client_id, first_name, last_name, client_short_name, our_ref, invoice_no
         FROM private_clients
        WHERE is_active = 1
          AND LOWER(TRIM(first_name)) = LOWER(?)
          AND (
            last_name = '-' OR last_name IS NULL OR last_name = ''
            OR LOWER(TRIM(last_name)) = LOWER(?)
          )
        LIMIT 1`,
      [first, last || '']
    );
    if (byName) return byName.private_client_id;

    const full = [first, last].filter(Boolean).join(' ');
    const [[byFull]] = await connection.query(
      `SELECT private_client_id FROM private_clients
        WHERE is_active = 1
          AND LOWER(TRIM(CONCAT(first_name, ' ', IF(last_name = '-' OR last_name IS NULL, '', last_name)))) = LOWER(?)
        LIMIT 1`,
      [full]
    );
    if (byFull) return byFull.private_client_id;
  }

  if (cid) {
    const [[byId]] = await connection.query(
      `SELECT private_client_id, first_name, last_name, client_short_name
         FROM private_clients
        WHERE is_active = 1 AND (
          private_client_id = ? OR invoice_no = ? OR our_ref = ?
        ) LIMIT 1`,
      [cid, cid, cid]
    );
    if (byId) {
      // Accept ID match only when sheet has no name, or name matches this client.
      if (!first || namesMatchClient(byId, first, last)) {
        return byId.private_client_id;
      }
    }
  }

  return null;
}

/**
 * Re-link every active P C Rota row using name-first resolution.
 */
async function relinkAllPrivateVisits(connection) {
  const [rows] = await connection.query(
    `SELECT id, sheet_client_id, client_first_name, client_last_name, private_client_id
       FROM private_care_visits
      WHERE is_active = 1`
  );
  let updated = 0;
  let cleared = 0;
  for (const row of rows) {
    const nextId = await resolvePrivateClient(connection, {
      sheetClientId: row.sheet_client_id,
      firstName: row.client_first_name,
      lastName: row.client_last_name,
    });
    const prev = row.private_client_id || null;
    const next = nextId || null;
    if (prev !== next) {
      await connection.query(
        `UPDATE private_care_visits SET private_client_id = ? WHERE id = ?`,
        [next, row.id]
      );
      updated += 1;
      if (!next) cleared += 1;
    }
  }
  return { total: rows.length, updated, cleared };
}

module.exports = {
  trimOrNull,
  normName,
  namesMatchClient,
  visitMatchesPrivateClientClause,
  resolvePrivateClient,
  relinkAllPrivateVisits,
};
