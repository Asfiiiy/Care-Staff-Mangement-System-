const path = require('path');
const fs = require('fs');

/** UTR Remittance Advice palette (screen + PDF). */
const TITLE_GREEN = '#00B050';
const HEADER_BLUE = '#4472C4';
const ROW_BG = '#D9E1F2';
const CARE_GREEN = '#00B050';
const LETS_ALL_BLUE = '#0070C0';

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function money(n) {
  return `£${Number(n || 0).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function hoursFmt(n) {
  return Number(n || 0).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function logoDataUri() {
  try {
    const logoPath = path.join(__dirname, '../../assets/invoice-logo.png');
    const buf = fs.readFileSync(logoPath);
    return `data:image/png;base64,${buf.toString('base64')}`;
  } catch {
    return '';
  }
}

/**
 * Remittance Advice HTML matching the Lets Care All UTR template.
 */
function utrHtml(advice) {
  const lines = advice.lines || [];
  const logo = logoDataUri();
  const periodText =
    advice.period_label ||
    (advice.period_start && advice.period_end
      ? `${fmtDate(advice.period_start)} TO ${fmtDate(advice.period_end)}`
      : '');

  const lineRows = lines
    .map(
      (l, i) => `<tr class="data">
      <td style="text-align:center">${i + 1}</td>
      <td>${esc(l.client_number)}</td>
      <td>${esc(l.address_postcode)}</td>
      <td style="text-align:right">${hoursFmt(l.hours)}</td>
      <td style="text-align:right">${money(l.rate)}</td>
      <td style="text-align:right">${money(l.amount)}</td>
    </tr>`
    )
    .join('');

  const travelRate = Number(advice.travel_rate || 0);
  const travelLabel = `Travel Cost @ ${travelRate.toFixed(2)}/Hour`;

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${esc(advice.advice_no || 'Remittance Advice')}</title>
<style>
  @page { margin: 16mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; background: #fff; font-size: 12px; }
  .wrap { max-width: 820px; margin: 0 auto; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
  .logo { width: 88px; height: 88px; object-fit: contain; }
  .company { text-align: right; color: #000; line-height: 1.35; font-size: 12px; }
  .company strong { font-size: 14px; }
  .company .care { color: ${CARE_GREEN}; }
  .company .lets-all { color: ${LETS_ALL_BLUE}; }
  .title { text-align: center; margin: 18px 0 6px; font-size: 28px; font-weight: 800; color: ${TITLE_GREEN}; }
  .period { text-align: center; color: ${TITLE_GREEN}; font-weight: 700; font-size: 13px; margin: 0 0 4px; }
  .date { text-align: right; margin: 0 0 14px; font-size: 12px; }
  .tobar { display: flex; border: 2px solid #111; margin-bottom: 14px; }
  .tobar .label {
    background: ${HEADER_BLUE}; color: #fff; font-weight: 700; padding: 8px 14px;
    display: flex; align-items: center; min-width: 52px; justify-content: center;
  }
  .tobar .value { padding: 8px 12px; flex: 1; font-weight: 700; display: flex; align-items: center; }
  .tobar .utr-label { border-left: 2px solid #111; }
  table.grid { width: 100%; border-collapse: collapse; }
  table.grid th {
    background: ${HEADER_BLUE}; color: #fff; padding: 8px 6px; border: 1px solid ${HEADER_BLUE};
    font-size: 11px; font-weight: 700;
  }
  table.grid td {
    border: 1px solid #94a3b8; padding: 7px 6px; vertical-align: middle;
  }
  tr.data td, tr.travel td { background: ${ROW_BG}; }
  tr.total td {
    background: ${HEADER_BLUE}; color: #fff; font-weight: 700; border-color: ${HEADER_BLUE};
  }
  .note { margin-top: 18px; font-weight: 700; }
  .note-body { margin-top: 4px; min-height: 40px; white-space: pre-wrap; }
</style></head>
<body>
<div class="wrap">
  <div class="header">
    <div>${logo ? `<img class="logo" src="${logo}" alt="Lets Care All" />` : ''}</div>
    <div class="company">
      <strong><span class="lets-all">Lets</span> <span class="care">Care</span> <span class="lets-all">All</span></strong><br/>
      Fairlawn First Floor Office<br/>
      High Street Southall<br/>
      UB1 3HB United Kingdom<br/>
      info@letscareall.org.uk<br/>
      www.letscareall.org.uk
    </div>
  </div>

  <div class="title">Remittance Advice</div>
  ${periodText ? `<div class="period">${esc(periodText)}</div>` : ''}
  <div class="date">Date: ${esc(fmtDate(advice.advice_date))}</div>

  <div class="tobar">
    <div class="label">To</div>
    <div class="value">${esc(advice.employee_name)}</div>
    <div class="label utr-label">UTR</div>
    <div class="value" style="flex:0.7">${esc(advice.utr_number || '')}</div>
  </div>

  <table class="grid">
    <thead>
      <tr>
        <th style="width:8%">S. No</th>
        <th style="width:16%">Client Number</th>
        <th style="width:22%">Address (Post Code)</th>
        <th style="width:18%">No of Hours Worked</th>
        <th style="width:16%">Our Rate</th>
        <th style="width:20%">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${lineRows}
      <tr class="travel">
        <td colspan="3" style="font-weight:700">${esc(travelLabel)}</td>
        <td style="text-align:right">${hoursFmt(advice.travel_hours)}</td>
        <td style="text-align:right">${money(advice.travel_rate)}</td>
        <td style="text-align:right">${money(advice.travel_amount)}</td>
      </tr>
      <tr class="total">
        <td colspan="5" style="text-align:center">Total</td>
        <td style="text-align:right">${money(advice.total_amount)}</td>
      </tr>
    </tbody>
  </table>

  <div class="note">Note:</div>
  <div class="note-body">${esc(advice.note || '')}</div>
</div>
</body></html>`;
}

module.exports = { utrHtml, TITLE_GREEN, HEADER_BLUE, ROW_BG };
