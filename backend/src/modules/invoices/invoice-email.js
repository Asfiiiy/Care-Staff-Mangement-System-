/**
 * Simple client invoice email (Lets Care All style):
 * Dear Name, + attachment note + green/blue signature.
 */

const GREEN = '#70AD47';
const BLUE = '#2B74D9';

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Best greeting name: Bill To, then first+last, then short/display name. */
function greetingName(client = {}) {
  const billTo = String(client.bill_to || '').trim();
  if (billTo) {
    // Use first person if "Name1, Name2"
    const first = billTo.split(',')[0].trim();
    if (first) return first;
  }
  const full = `${client.first_name || ''} ${
    client.last_name === '-' ? '' : client.last_name || ''
  }`.trim();
  if (full) return full;
  return (
    client.display_name ||
    client.client_short_name ||
    client.client_name ||
    'Client'
  );
}

function invoiceEmailHtml({ client, template = {} } = {}) {
  const name = greetingName(client);
  const phone = template.phone || '+44 (0) 20 3802 4114';
  const websiteRaw = String(template.website || 'https://www.letscareall.org.uk').trim();
  const websiteHref = websiteRaw.startsWith('http') ? websiteRaw : `https://${websiteRaw}`;
  const websiteLabel = websiteRaw
    .replace(/^https?:\/\//i, '')
    .replace(/\/$/, '') || 'www.letscareall.org.uk';
  const company = template.company_name || 'Lets Care All';
  const registration =
    template.registration_text ||
    'Lets Care All is a limited company registered in England and Wales with registered number: 10468582. Registered office: Fairlawn First Floor Office, High Street, Southall, England, UB1 3HB.';
  const phoneHref = `tel:${phone.replace(/[^\d+]/g, '')}`;

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:16px;background:#ffffff;color:#000000;font-family:Calibri,Arial,Helvetica,sans-serif;font-size:14px;line-height:1.45">
  <p style="margin:0 0 14px 0"><strong>Dear ${esc(name)},</strong></p>
  <p style="margin:0 0 12px 0">Please find attached the invoice for the Care Services.</p>
  <p style="margin:0 0 18px 0">If you need any further information, please do let me know.</p>
  <p style="margin:0 0 4px 0"><strong style="color:${GREEN}">Kind regards,</strong></p>
  <p style="margin:0 0 16px 0;line-height:1.6">
    <strong style="color:${GREEN}">Accounts</strong>
    <span style="color:#000000"> | </span>
    <a href="${esc(websiteHref)}" style="color:${BLUE};text-decoration:underline">${esc(company)}</a>
    <span style="color:#000000"> | </span>
    <a href="${esc(phoneHref)}" style="color:${BLUE};text-decoration:underline">${esc(phone)}</a>
    <span style="color:#000000"> | </span>
    <a href="${esc(websiteHref)}" style="color:${BLUE};text-decoration:underline">${esc(websiteLabel)}</a>
  </p>
  <p style="margin:0;font-size:11px;line-height:1.4;color:#000000">${esc(registration)}</p>
</body>
</html>`;
}

function invoiceEmailText({ client, template = {} } = {}) {
  const name = greetingName(client);
  const phone = template.phone || '+44 (0) 20 3802 4114';
  const website = String(template.website || 'www.letscareall.org.uk')
    .replace(/^https?:\/\//i, '')
    .replace(/\/$/, '');
  const company = template.company_name || 'Lets Care All';
  const registration =
    template.registration_text ||
    'Lets Care All is a limited company registered in England and Wales with registered number: 10468582. Registered office: Fairlawn First Floor Office, High Street, Southall, England, UB1 3HB.';

  return [
    `Dear ${name},`,
    '',
    'Please find attached the invoice for the Care Services.',
    '',
    'If you need any further information, please do let me know.',
    '',
    'Kind regards,',
    `Accounts | ${company} | ${phone} | ${website}`,
    '',
    registration,
  ].join('\n');
}

function invoiceEmailSubject(invoiceNo) {
  return `Invoice No: ${String(invoiceNo || '').trim()}`;
}

module.exports = {
  greetingName,
  invoiceEmailHtml,
  invoiceEmailText,
  invoiceEmailSubject,
};
