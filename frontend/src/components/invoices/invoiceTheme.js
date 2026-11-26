/** Lets Care All invoice brand colours (from official template). */
export const INV = {
  blue: '#2e3192',
  green: '#8dc63f',
  teal: '#00b5d8',
  amountBlue: '#0072ce',
  pink: '#e91e8c',
  border: '#333333',
  footerGreen: '#7cb342',
};

export function fmtDateGb(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  const day = String(d.getDate()).padStart(2, '0');
  const mon = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${mon}/${d.getFullYear()}`;
}

export function fmtPeriod(start, end) {
  return `${fmtDateGb(start)} to ${fmtDateGb(end)}`;
}

export function money(n) {
  return `£${Number(n || 0).toFixed(2)}`;
}

export function formatRate(n) {
  return `£${Number(n || 0).toFixed(2)}/hour`;
}

export const DEFAULT_REGISTRATION =
  'Lets Care All is a limited company registered in England and Wales with registered number: 10468582.';

export function clientName(client) {
  if (!client) return '—';
  return client.client_short_name || client.client_name || client.display_name || '—';
}
