/**
 * Keep care_visits aligned with clients: invoices bill by client_id, but only
 * when the visit's stored client name matches the client record (prevents
 * cross-billing after a client record is renamed or mis-linked on import).
 */

function trimLower(v) {
  return String(v ?? '')
    .trim()
    .toLowerCase();
}

function clientNameAliases(client) {
  const names = new Set();
  for (const v of [client.client_name, client.client_short_name]) {
    const s = String(v ?? '').trim();
    if (s) names.add(trimLower(s));
  }
  const first = String(client.first_name ?? '').trim();
  const last = String(client.last_name ?? '').trim();
  if (first && first !== 'Unknown' && last && last !== '-') {
    names.add(trimLower(`${first} ${last}`));
  }
  return [...names];
}

/** SQL fragment + params: visits that belong to this client (id + name). */
function visitMatchesClientClause(client, tableAlias = '') {
  const p = tableAlias ? `${tableAlias}.` : '';
  const clientId = client.client_id;
  const first = String(client.first_name ?? '').trim();
  const last = String(client.last_name ?? '').trim();
  const aliases = clientNameAliases(client);

  const parts = [`${p}client_id = ?`];
  const params = [clientId];

  const nameChecks = [];
  if (first && first !== 'Unknown' && last && last !== '-') {
    nameChecks.push(
      `(LOWER(TRIM(IFNULL(${p}client_first_name, ''))) = LOWER(?) AND LOWER(TRIM(IFNULL(${p}client_last_name, ''))) = LOWER(?))`
    );
    params.push(first, last);
  }
  if (aliases.length) {
    const placeholders = aliases.map(() => 'LOWER(?)').join(', ');
    nameChecks.push(`LOWER(TRIM(IFNULL(${p}client_name, ''))) IN (${placeholders})`);
    params.push(...aliases);
  }

  if (nameChecks.length) {
    parts.push(`(${nameChecks.join(' OR ')})`);
  }

  return { sql: parts.join(' AND '), params };
}

function buildMismatchedWhere(client, tableAlias = '') {
  const p = tableAlias ? `${tableAlias}.` : '';
  const clientId = client.client_id;
  const first = String(client.first_name ?? '').trim();
  const last = String(client.last_name ?? '').trim();
  const aliases = clientNameAliases(client);

  const matchParts = [];
  const params = [clientId];

  if (first && first !== 'Unknown' && last && last !== '-') {
    matchParts.push(
      `(LOWER(TRIM(IFNULL(${p}client_first_name, ''))) = LOWER(?) AND LOWER(TRIM(IFNULL(${p}client_last_name, ''))) = LOWER(?))`
    );
    params.push(first, last);
  }
  if (aliases.length) {
    const placeholders = aliases.map(() => 'LOWER(?)').join(', ');
    matchParts.push(`LOWER(TRIM(IFNULL(${p}client_name, ''))) IN (${placeholders})`);
    params.push(...aliases);
  }

  if (!matchParts.length) {
    return { sql: '0 = 1', params: [] };
  }

  return {
    sql: `${p}client_id = ? AND NOT (${matchParts.join(' OR ')})`,
    params,
  };
}

async function unlinkMismatchedVisits(connection, client) {
  if (!client?.client_id) return 0;
  const { sql, params } = buildMismatchedWhere(client);
  const [res] = await connection.query(
    `UPDATE care_visits SET client_id = NULL WHERE ${sql}`,
    params
  );
  return res.affectedRows ?? 0;
}

module.exports = {
  visitMatchesClientClause,
  unlinkMismatchedVisits,
};
