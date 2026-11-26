/** Reference payslip royal blue */
const BLUE = '#0000FF';

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function num(n) {
  return Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const day = String(d.getDate()).padStart(2, '0');
  const mon = d.toLocaleDateString('en-GB', { month: 'short' });
  return `${day}-${mon}-${d.getFullYear()}`;
}

/**
 * Standalone printable HTML for a payslip (matches on-screen reference layout).
 * Section borders + blue headers only — no internal row grid lines.
 */
function payslipHtml(slip) {
  const emp = slip.employee || {};
  const company = slip.company || {};
  const period = slip.period || {};
  const ytd = slip.ytd || {};
  const fullName =
    slip.employee_name ||
    `${emp.first_name || ''} ${emp.last_name || ''}`.trim() ||
    '—';
  const addressLines = String(emp.address || slip.address || '')
    .split(/,|\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const hours = Number(slip.total_hours) || 0;
  const hourlyPay = Number(slip.total_hourly_pay || slip.gross_pay) || 0;
  const rate =
    Number(slip.hourly_rate) ||
    (hours > 0 ? Math.round((hourlyPay / hours) * 100) / 100 : 0);
  // Fold Total Additions into Travel Cost (no separate Total Additions row).
  const travelCost =
    Math.round(
      ((Number(slip.travel_cost) || 0) + (Number(slip.total_additions) || 0)) * 100
    ) / 100;
  const totalDeductions =
    Number(slip.income_tax || 0) + Number(slip.national_insurance || 0);

  const title = esc(slip.payslip_no || 'Payslip');
  const SB = `2px solid ${BLUE}`;

  const basicRow =
    Number(slip.basic_pay) > 0
      ? `<tr>
          <td>Basic Pay</td>
          <td></td><td></td>
          <td class="r">${num(slip.basic_pay)}</td>
        </tr>`
      : '';

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${title}</title>
<style>
  @media print { body { margin: 0; } }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #000; margin: 12px; background: #fff; }
  table { border-collapse: collapse; width: 100%; }
  .wrap { max-width: 920px; margin: 0 auto; border: ${SB}; background: #fff; }
  th {
    background: ${BLUE}; color: #fff; padding: 6px 8px; font-size: 12px; font-weight: 700;
    text-align: center; border-right: 1px solid ${BLUE};
  }
  th:last-child { border-right: none; }
  td { border: none; padding: 4px 8px; font-size: 12px; vertical-align: top; color: #000; }
  td.r { text-align: right; }
  td.b { font-weight: 700; }
  .id td {
    text-align: center; font-weight: 700; padding: 8px;
    border-right: 1px solid ${BLUE}; border-bottom: ${SB};
  }
  .id td:last-child { border-right: none; }
  .band { display: flex; border-bottom: ${SB}; min-height: 280px; }
  .pay { width: 58%; border-right: ${SB}; }
  .ded { width: 42%; }
  .pay th:first-child, .ded th:first-child { text-align: left; }
  .mid { display: grid; grid-template-columns: 1fr 1fr 1fr; border-bottom: ${SB}; }
  .addr { padding: 10px 12px; min-height: 100px; border-right: ${SB}; background: #fafafa; }
  .addr p { margin: 2px 0 0; font-size: 12px; }
  .addr p.name { margin: 0; font-weight: 700; }
  .mid-col { border-right: ${SB}; }
  .mid-col:last-child { border-right: none; }
  .mid-head {
    background: ${BLUE}; color: #fff; padding: 6px 8px; font-size: 12px;
    font-weight: 700; text-align: center;
  }
  .mid-body { padding: 6px 10px; }
  .row { display: flex; justify-content: space-between; padding: 3px 0; font-size: 12px; }
  .row span:last-child { font-weight: 700; }
  .footer { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .co { flex: 1; padding: 12px 14px; }
  .co .name { margin: 0; font-size: 15px; font-weight: 700; }
  .co .meta { margin: 6px 0 0; font-size: 11px; line-height: 1.5; }
  .net {
    margin: 10px 12px; min-width: 220px; border: ${SB}; border-radius: 6px;
    padding: 12px 16px; display: flex; justify-content: space-between; align-items: center;
    font-size: 18px; font-weight: 700; background: #fff;
  }
  @media (max-width: 700px) {
    .band { flex-direction: column; }
    .pay, .ded { width: 100%; border-right: none; }
    .mid, .footer { grid-template-columns: 1fr; display: grid; }
    .addr, .mid-col { border-right: none; }
  }
</style></head>
<body>
<div class="wrap">
  <table class="id" style="table-layout:fixed">
    <thead>
      <tr>
        <th>Employee No.</th>
        <th>Employee</th>
        <th>Date.</th>
        <th>National Insurance No.</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>${esc(emp.employee_no || slip.employee_no || '—')}</td>
        <td>${esc(fullName)}</td>
        <td>${esc(fmtDate(slip.pay_date || slip.period_end))}</td>
        <td>${esc(emp.ni_number || slip.ni_number || '—')}</td>
      </tr>
    </tbody>
  </table>

  <div class="band">
    <div class="pay">
      <table style="table-layout:fixed">
        <colgroup>
          <col style="width:40%"><col style="width:18%"><col style="width:18%"><col style="width:24%">
        </colgroup>
        <thead>
          <tr>
            <th>Payments</th><th>Units</th><th>Rate</th><th>Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Rate 1</td>
            <td class="r">${hours ? num(hours) : ''}</td>
            <td class="r">${rate ? num(rate) : ''}</td>
            <td class="r">${num(hourlyPay)}</td>
          </tr>
          ${basicRow}
          <tr>
            <td class="b">Total Hourly Pay</td>
            <td></td><td></td>
            <td class="r b">${num(hourlyPay)}</td>
          </tr>
          <tr>
            <td class="b">Travel Cost</td>
            <td></td><td></td>
            <td class="r b">${num(travelCost)}</td>
          </tr>
          <tr>
            <td class="b">Total Payments</td>
            <td></td><td></td>
            <td class="r b">${num(slip.total_payments)}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="ded">
      <table style="table-layout:fixed">
        <colgroup><col style="width:60%"><col style="width:40%"></colgroup>
        <thead>
          <tr><th>Deductions</th><th>Amount</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>Income Tax</td>
            <td class="r b">${num(slip.income_tax)}</td>
          </tr>
          <tr>
            <td>National Insurance</td>
            <td class="r b">${num(slip.national_insurance)}</td>
          </tr>
          <tr>
            <td class="b">Total Deductions</td>
            <td class="r b">${num(totalDeductions)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <div class="mid">
    <div class="addr">
      <p class="name">${esc(fullName)}</p>
      ${
        addressLines.length
          ? addressLines.map((l) => `<p>${esc(l)}</p>`).join('')
          : '<p style="color:#94a3b8">No address on file</p>'
      }
    </div>
    <div class="mid-col">
      <div class="mid-head">Totals This Period</div>
      <div class="mid-body">
        <div class="row"><span>Total Payments</span><span>${num(slip.total_payments)}</span></div>
        <div class="row"><span>Total Deductions</span><span>${num(totalDeductions)}</span></div>
      </div>
    </div>
    <div class="mid-col">
      <div class="mid-head">Totals Year To Date</div>
      <div class="mid-body">
        <div class="row"><span>Taxable Gross Pay</span><span>${num(ytd.taxable_gross)}</span></div>
        <div class="row"><span>Income Tax</span><span>${num(ytd.income_tax)}</span></div>
        <div class="row"><span>Employee NIC</span><span>${num(ytd.employee_ni)}</span></div>
        <div class="row"><span>Employer NIC</span><span>${num(ytd.employer_ni ?? slip.employer_ni)}</span></div>
      </div>
    </div>
  </div>

  <div class="footer">
    <div class="co">
      <p class="name">${esc(company.company_name || 'Lets Care All Ltd.')}</p>
      <p class="meta">
        Tax Code: ${esc(emp.tax_code || slip.tax_code || '—')}
        &nbsp;&nbsp; NI table: ${esc(emp.ni_table || slip.ni_table || '—')}
        &nbsp;&nbsp; Tax Period: ${period.period_no ? `Pd ${esc(period.period_no)}` : '—'}
        &nbsp;&nbsp; Payment Method: ${esc(emp.payment_method || 'Bank Transfer')}
      </p>
    </div>
    <div class="net">
      <span>NET PAY £</span>
      <span>${num(slip.net_pay)}</span>
    </div>
  </div>
</div>
</body></html>`;
}

module.exports = { payslipHtml, BLUE };
