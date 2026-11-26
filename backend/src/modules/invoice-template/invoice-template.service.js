const pool = require('../../config/db');

const DEFAULTS = {
  id: 1,
  company_name: 'Lets Care All',
  address: 'First Floor Office No1, Fairlawn, High Street, Southall UB1 3HB',
  phone: '+44 (0) 20 3802 4114',
  email: 'info@letscareall.org.uk',
  website: 'https://letscareall.org.uk/',
  registration_text:
    'Lets Care All is a limited company registered in England and Wales with registered number: 10468582.',
  bank_name: 'Santander',
  account_name: 'Lets Care All Ltd.',
  account_number: '08450708',
  sort_code: '09-01-29',
  payment_method: 'Bank Transfer',
  due_date_text: 'Friday this Week',
  payment_ref_text: 'Your Invoice Number',
  invoice_prefix: 'LCAPC',
  next_invoice_number: 129278,
};

async function getSettings() {
  const [[row]] = await pool.query(`SELECT * FROM invoice_template_settings WHERE id = 1 LIMIT 1`);
  return row ? { ...DEFAULTS, ...row } : { ...DEFAULTS };
}

async function updateSettings(data) {
  const fields = [
    'company_name',
    'address',
    'phone',
    'email',
    'website',
    'registration_text',
    'bank_name',
    'account_name',
    'account_number',
    'sort_code',
    'payment_method',
    'due_date_text',
    'payment_ref_text',
    'invoice_prefix',
    'next_invoice_number',
  ];
  const sets = [];
  const vals = [];
  for (const f of fields) {
    if (data[f] !== undefined) {
      sets.push(`${f} = ?`);
      vals.push(data[f]);
    }
  }
  if (!sets.length) return getSettings();
  await pool.query(`UPDATE invoice_template_settings SET ${sets.join(', ')} WHERE id = 1`, vals);
  return getSettings();
}

/** Reserve and return the next invoice number (e.g. LCAPC129278). */
async function nextInvoiceNo(connection) {
  const [[settings]] = await connection.query(
    `SELECT invoice_prefix, next_invoice_number FROM invoice_template_settings WHERE id = 1 FOR UPDATE`
  );
  const prefix = settings?.invoice_prefix || DEFAULTS.invoice_prefix;
  let num = Number(settings?.next_invoice_number) || DEFAULTS.next_invoice_number;

  const [rows] = await connection.query(
    `SELECT invoice_no FROM client_invoices WHERE invoice_no LIKE ? ORDER BY invoice_no DESC LIMIT 1 FOR UPDATE`,
    [`${prefix}%`]
  );
  if (rows.length) {
    const tail = rows[0].invoice_no.slice(prefix.length);
    const lastNum = parseInt(tail, 10);
    if (!Number.isNaN(lastNum) && lastNum >= num) num = lastNum + 1;
  }

  const invoiceNo = `${prefix}${num}`;
  await connection.query(`UPDATE invoice_template_settings SET next_invoice_number = ? WHERE id = 1`, [
    num + 1,
  ]);
  return invoiceNo;
}

module.exports = { getSettings, updateSettings, nextInvoiceNo, DEFAULTS };
