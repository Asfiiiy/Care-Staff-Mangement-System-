/** Display name used for A–Z sorts (employees, clients, private clients). */
export function personSortName(p = {}) {
  const last = p.last_name === '-' ? '' : p.last_name || '';
  return (
    String(
      p.client_short_name ||
        p.display_name ||
        p.client_name ||
        `${p.first_name || ''} ${last}`.trim() ||
        p.employee_id ||
        p.client_id ||
        p.private_client_id ||
        ''
    ).trim()
  );
}

export function sortByName(list, getName = personSortName) {
  return [...(list || [])].sort((a, b) =>
    String(getName(a) || '').localeCompare(String(getName(b) || ''), undefined, {
      sensitivity: 'base',
    })
  );
}
