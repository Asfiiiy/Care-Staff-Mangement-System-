const fs = require('fs');
const path = require('path');

const INV = {
  blue: '#2e3192',
  green: '#8dc63f',
  teal: '#00b5d8',
  amountBlue: '#0072ce',
  pink: '#e91e8c',
  footerGreen: '#7cb342',
};

let logoDataUri = '';
try {
  const logoPath = path.join(__dirname, '../../assets/invoice-logo.png');
  const buf = fs.readFileSync(logoPath);
  logoDataUri = `data:image/png;base64,${buf.toString('base64')}`;
} catch {
  logoDataUri = '';
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDateGb(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  const day = String(d.getDate()).padStart(2, '0');
  const mon = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${mon}/${d.getFullYear()}`;
}

function fmtPeriod(start, end) {
  return `${fmtDateGb(start)} to ${fmtDateGb(end)}`;
}

function money(n) {
  return `£${Number(n || 0).toFixed(2)}`;
}

function fmtTime(t) {
  if (!t) return '';
  const s = String(t);
  const m = s.match(/(\d{1,2}):(\d{2})/);
  if (!m) return s.slice(0, 5);
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}

function minutesLabel(mins) {
  const m = Number(mins) || 0;
  if (!m) return '';
  if (m < 60) return `${m} minutes`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!r) return `${h} hour${h === 1 ? '' : 's'}`;
  return `${h} hour${h === 1 ? '' : 's'} ${r} minutes`;
}

function hoursToText(h) {
  const totalMins = Math.round((Number(h) || 0) * 60);
  const hh = Math.floor(totalMins / 60);
  const mm = totalMins % 60;
  return `${String(hh).padStart(2, '0')} hour${hh === 1 ? '' : 's'}${mm ? ` ${String(mm).padStart(2, '0')} minutes` : ''}`;
}

const SLOT_ORDER = ['Morning', 'Lunch', 'Afternoon', 'Evening', 'Night'];

function weekdayName(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { weekday: 'long' });
}

/** Classify visit into Morning / Lunch / Afternoon / Evening from time_slot or start_time. */
function inferSlot(v) {
  const slot = String(v.time_slot || '').trim();
  if (slot) return slot;
  const start = v.start_time;
  if (!start) return null;
  const h = parseInt(String(start).split(':')[0], 10);
  if (Number.isNaN(h)) return null;
  if (h < 11) return 'Morning';
  if (h < 14) return 'Lunch';
  if (h < 17) return 'Afternoon';
  return 'Evening';
}

function modeMinutes(values) {
  if (!values.length) return 0;
  const freq = new Map();
  for (const n of values) freq.set(n, (freq.get(n) || 0) + 1);
  let best = values[0];
  let bestCount = 0;
  for (const [n, c] of freq) {
    if (c >= bestCount) {
      best = n;
      bestCount = c;
    }
  }
  return best;
}

function looksLikeRawTimes(desc) {
  return /\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}/.test(String(desc || ''));
}

function visitDayKey(value) {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return s.slice(0, 10) || null;
  return visitDayKey(d);
}

function visitMinutes(v) {
  const fromCol = Number(v.minutes);
  if (Number.isFinite(fromCol) && fromCol > 0) return Math.round(fromCol);
  const fromHours = Math.round((Number(v.hours) || 0) * 60);
  return fromHours > 0 ? fromHours : 0;
}

/**
 * Build invoice line description like the official template:
 * "Wednesday – Tuesday - Morning, 45 minutes – Evening, 30 minutes.
 *  Daily 01 hour 15 minutes and weekly 08 hours 45 minutes."
 *
 * Slot lengths and Daily use P C Rota / care visit Minutes (per visit day),
 * not weekly hours blindly divided by 7.
 */
function buildVisitDescription(visits, totalHours, periodStart, periodEnd) {
  if (!visits?.length) return '';

  const slotMinutes = new Map();
  const minutesByDay = new Map();

  for (const v of visits) {
    const mins = visitMinutes(v);
    if (!mins) continue;

    const slot = inferSlot(v);
    if (slot) {
      if (!slotMinutes.has(slot)) slotMinutes.set(slot, []);
      slotMinutes.get(slot).push(mins);
    }

    const day = visitDayKey(v.visit_date);
    if (day) {
      minutesByDay.set(day, (minutesByDay.get(day) || 0) + mins);
    }
  }

  const slotParts = [];
  for (const slot of SLOT_ORDER) {
    if (!slotMinutes.has(slot)) continue;
    slotParts.push(`${slot}, ${minutesLabel(modeMinutes(slotMinutes.get(slot)))}`);
  }
  for (const [slot, arr] of slotMinutes) {
    if (SLOT_ORDER.includes(slot)) continue;
    slotParts.push(`${slot}, ${minutesLabel(modeMinutes(arr))}`);
  }

  const firstDay = weekdayName(periodStart);
  const lastDay = weekdayName(periodEnd);
  let dayPart = '';
  if (firstDay && lastDay && firstDay !== lastDay) {
    dayPart = `${firstDay} – ${lastDay}`;
  } else {
    dayPart = firstDay || lastDay || '';
  }

  // Average care minutes on days that actually have visits (from Minutes column).
  const dayTotals = [...minutesByDay.values()];
  const dailyHours = dayTotals.length
    ? dayTotals.reduce((a, b) => a + b, 0) / dayTotals.length / 60
    : Number(totalHours || 0) / 7;

  const weeklyHours =
    dayTotals.length > 0
      ? dayTotals.reduce((a, b) => a + b, 0) / 60
      : Number(totalHours || 0);

  const slotsText = slotParts.join(' – ');
  const main = dayPart && slotsText ? `${dayPart} - ${slotsText}` : dayPart || slotsText;

  return `${main}. Daily ${hoursToText(dailyHours)} and weekly ${hoursToText(weeklyHours)}.`;
}

function clientDisplayName(client) {
  if (client.client_short_name) return client.client_short_name;
  if (client.client_name) return client.client_name;
  const full = `${client.first_name || ''} ${client.last_name || ''}`.trim();
  return full || client.client_id || '—';
}

function formatRate(n) {
  return `£${Number(n || 0).toFixed(2)}/hour`;
}

function invoiceHtml({ template, client, invoice, visits = [], logoSrc } = {}) {
  const t = template || {};
  const description =
    invoice.description || buildVisitDescription(visits, invoice.total_hours, invoice.period_start, invoice.period_end);
  const rate = formatRate(invoice.our_rate ?? client.our_rate);
  const amount = money(invoice.amount);
  const dueText = invoice.due_date_text || t.due_date_text || 'Friday this Week';
  const invDate = fmtDateGb(invoice.invoice_date || invoice.created_at);
  const registration =
    t.registration_text ||
    'Lets Care All is a limited company registered in England and Wales with registered number: 10468582.';

  const cell =
    'padding:8px 10px;border:1px solid #333;font-size:11px;vertical-align:top;line-height:1.55;background:#fff';
  const line =
    'padding:6px 8px;border:1px solid #333;font-size:11px;vertical-align:top;line-height:1.45;background:#fff';
  // Prefer explicit logoSrc (public URL / cid) for email; fall back to embedded data URI for PDF.
  const imgSrc = logoSrc || logoDataUri;
  const logoImg = imgSrc
    ? `<img src="${imgSrc}" alt="Lets Care All" width="72" height="72" style="width:72px;height:72px;object-fit:contain;border:0;display:block" />`
    : '';

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Invoice ${esc(invoice.invoice_no)}</title></head>
<body style="margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff">
<div style="max-width:820px;margin:0 auto;border:2px solid #7dd3e8;padding:20px">

  <table style="width:100%;border-collapse:collapse;margin-bottom:16px">
    <tr>
      <td style="width:100px;vertical-align:middle">${logoImg}</td>
      <td style="text-align:center;vertical-align:middle">
        <div style="font-size:26px;font-weight:bold;letter-spacing:1px">
          <span style="color:${INV.blue}">LETS </span>
          <span style="color:${INV.green}">CARE </span>
          <span style="color:${INV.blue}">ALL</span>
        </div>
      </td>
      <td style="width:140px;text-align:right;vertical-align:middle;font-size:32px;font-weight:bold;color:${INV.pink}">INVOICE</td>
    </tr>
  </table>

  <table style="width:100%;border-collapse:collapse;margin-bottom:0;border:1px solid #333;background:#fff">
    <tr>
      <td style="${cell};width:50%;border-right:1px solid #333">
        <div><strong>Invoice No:</strong> ${esc(invoice.invoice_no)}</div>
        <div style="margin-top:6px"><strong>Date:</strong> ${esc(invDate)}</div>
        <div style="margin-top:6px"><strong>Our Ref:</strong> ${esc(client.our_ref || '—')}</div>
        <div style="margin-top:6px"><strong>Period:</strong> ${esc(fmtPeriod(invoice.period_start, invoice.period_end))}</div>
      </td>
      <td style="${cell}">
        <div><strong>Bill To:</strong> ${esc(client.bill_to || '—')}</div>
        <div style="margin-top:6px"><strong>Email:</strong> ${esc(client.email || '—')}</div>
      </td>
    </tr>
    <tr>
      <td style="${cell}" colspan="2">
        <strong>Client ID:</strong> ${esc(client.client_id || '—')}
        &nbsp;&nbsp;&nbsp;&nbsp;
        <strong>Client Name:</strong> ${esc(clientDisplayName(client))}
        &nbsp;&nbsp;&nbsp;&nbsp;
        <strong>Type of Care</strong> ${esc(client.type_of_care || '—')}
      </td>
    </tr>
  </table>

  <div style="height:12px"></div>

  <table style="width:100%;border-collapse:collapse;border:1px solid #333;margin-bottom:0;background:#fff">
    <thead>
      <tr>
        <th style="padding:6px;border:1px solid #333;background:${INV.green};color:#fff;font-size:11px;width:40px">No</th>
        <th style="padding:6px;border:1px solid #333;background:${INV.green};color:#fff;font-size:11px">Description</th>
        <th style="padding:6px;border:1px solid #333;background:${INV.teal};color:#fff;font-size:11px;width:110px">Our Rate</th>
        <th style="padding:6px;border:1px solid #333;background:${INV.amountBlue};color:#fff;font-size:11px;width:110px">Total Amount</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td style="${line};text-align:center">1</td>
        <td style="${line}">${esc(description)}</td>
        <td style="${line};text-align:center;white-space:nowrap">${rate}</td>
        <td style="${line};text-align:right;font-weight:600">${amount}</td>
      </tr>
      <tr>
        <td style="${line}" colspan="2"></td>
        <td style="${line};text-align:right;font-weight:bold;white-space:nowrap">Total Net Amount Due</td>
        <td style="${line};text-align:right;font-weight:bold">${amount}</td>
      </tr>
    </tbody>
  </table>

  <div style="margin-top:20px;font-size:11px;line-height:1.55">
    <p style="margin:0 0 4px"><strong>Due Date:</strong> ${esc(dueText)}</p>
    <p style="margin:0 0 2px;font-weight:bold">Payment Method:</p>
    <p style="margin:0"><strong>Bank:</strong> ${esc(t.bank_name || 'Santander')}</p>
    <p style="margin:0"><strong>Account Name:</strong> ${esc(t.account_name || 'Lets Care All Ltd.')}</p>
    <p style="margin:0"><strong>Bank Account No:</strong> ${esc(t.account_number || '08450708')}</p>
    <p style="margin:0"><strong>Sort Code:</strong> ${esc(t.sort_code || '09-01-29')}</p>
    <p style="margin:0"><strong>Payments Ref No:</strong> ${esc(t.payment_ref_text || 'Your Invoice Number')}</p>
  </div>

  <div style="margin-top:24px">
    <div style="border:1px solid #7dd3e8;padding:10px 12px;font-size:10px">
      <table style="width:100%;border-collapse:collapse">
        <tr>
          <td style="vertical-align:top;padding:2px 10px 2px 0;width:33%;border-right:1px solid #7dd3e8">
            <strong style="color:${INV.footerGreen}">Phone:</strong>
            <span style="color:${INV.blue}">${esc(t.phone || '+44 (0) 20 3802 4114')}</span>
          </td>
          <td style="vertical-align:top;padding:2px 10px;width:33%;border-right:1px solid #7dd3e8">
            <strong style="color:${INV.footerGreen}">Email:</strong>
            <a href="mailto:${esc(t.email || 'info@letscareall.org.uk')}" style="color:${INV.blue}">${esc(t.email || 'info@letscareall.org.uk')}</a>
          </td>
          <td style="vertical-align:top;padding:2px 0 2px 10px;width:34%">
            <strong style="color:${INV.footerGreen}">Address:</strong>
            <span style="color:${INV.footerGreen}">${esc(t.address || 'First Floor Office No1, Fairlawn, High Street, Southall UB1 3HB')}</span>
          </td>
        </tr>
      </table>
    </div>
    <div style="border:1px solid #7dd3e8;border-top:none;padding:8px 12px;text-align:center;font-size:9px;color:${INV.footerGreen}">
      ${esc(registration)}
    </div>
  </div>
</div>
</body></html>`;
}

module.exports = {
  invoiceHtml,
  buildVisitDescription,
  looksLikeRawTimes,
  clientDisplayName,
  fmtDateGb,
  fmtPeriod,
  money,
  esc,
  INV,
  LOGO_PATH: path.join(__dirname, '../../assets/invoice-logo.png'),
};
