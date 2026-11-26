/** Normalise any date value to YYYY-MM-DD (MySQL DATE objects use UTC midnight). */
function toYmd(v) {
  if (v == null || v === '') return '';
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const y = v.getUTCFullYear();
    const m = String(v.getUTCMonth() + 1).padStart(2, '0');
    const d = String(v.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return s.slice(0, 10);
}

/** Build a stable key to match the same visit across rota re-imports. */
function visitMatchKey(v) {
  const start = v.start_time == null ? '' : String(v.start_time).slice(0, 8);
  return [
    String(v.employee_id || '').trim(),
    toYmd(v.visit_date),
    String(v.client_first_name || '').trim().toLowerCase(),
    String(v.client_last_name || '').trim().toLowerCase(),
    start,
  ].join('|');
}

const DIFF_FIELDS = [
  'carer_first_name',
  'carer_last_name',
  'client_first_name',
  'client_last_name',
  'address',
  'postal_code',
  'visit_date',
  'start_time',
  'end_time',
  'minutes',
  'hours',
  'week_label',
];

function normField(field, value) {
  if (value == null || value === '') return '';
  if (field === 'visit_date') return toYmd(value);
  if (field === 'start_time' || field === 'end_time') return String(value).slice(0, 8);
  if (field === 'minutes' || field === 'hours') {
    const n = Number(value);
    return Number.isNaN(n) ? '' : String(Math.round(n * 100) / 100);
  }
  return String(value).trim();
}

/** Compare two visit snapshots; returns list of changed field names. */
function diffVisitFields(oldRow, newRow) {
  const changed = [];
  for (const f of DIFF_FIELDS) {
    if (normField(f, oldRow[f]) !== normField(f, newRow[f])) {
      changed.push(f);
    }
  }
  return changed;
}

module.exports = { visitMatchKey, diffVisitFields, DIFF_FIELDS, toYmd };
