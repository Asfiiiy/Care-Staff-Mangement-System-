/**
 * Generate a payslip PDF Buffer with PDFKit (no Chromium required).
 */
const PDFDocument = require('pdfkit');

const BLUE = '#1f2fce';
const SLATE = '#334155';
const MUTED = '#64748b';

function num(n) {
  return Number(n || 0).toLocaleString('en-GB', {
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

function dash(v) {
  if (v == null || String(v).trim() === '') return '—';
  return String(v);
}

function drawTableHeader(doc, x, y, cols, rowH) {
  let cx = x;
  const totalW = cols.reduce((s, c) => s + c.w, 0);
  doc.save();
  doc.rect(x, y, totalW, rowH).fill(BLUE);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(9);
  for (const col of cols) {
    doc.text(col.label, cx + 4, y + 6, { width: col.w - 8, align: col.align || 'left' });
    cx += col.w;
  }
  doc.restore();
  // border
  doc.strokeColor(BLUE).lineWidth(0.8);
  cx = x;
  for (const col of cols) {
    doc.rect(cx, y, col.w, rowH).stroke();
    cx += col.w;
  }
  return y + rowH;
}

function drawTableRow(doc, x, y, cols, values, opts = {}) {
  const rowH = opts.rowH || 20;
  const bold = opts.bold;
  let cx = x;
  doc.strokeColor(BLUE).lineWidth(0.8);
  doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).fillColor(SLATE);
  for (let i = 0; i < cols.length; i++) {
    const col = cols[i];
    doc.rect(cx, y, col.w, rowH).stroke();
    doc.text(values[i] ?? '', cx + 4, y + 5, {
      width: col.w - 8,
      align: col.align || 'left',
    });
    cx += col.w;
  }
  return y + rowH;
}

function payslipPdfBuffer(slip) {
  return new Promise((resolve, reject) => {
    const emp = slip.employee || {};
    const company = slip.company || {};
    const period = slip.period || {};
    const ytd = slip.ytd || {};
    const fullName =
      slip.employee_name ||
      `${emp.first_name || ''} ${emp.last_name || ''}`.trim() ||
      '—';
    const address = String(emp.address || slip.address || '').trim();
    const totalDeductions =
      Number(slip.income_tax || 0) + Number(slip.national_insurance || 0);

    const doc = new PDFDocument({
      size: 'A4',
      margin: 36,
      info: {
        Title: slip.payslip_no || 'Payslip',
        Author: company.company_name || 'CarePulse',
      },
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageW = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    let y = doc.page.margins.top;
    const x = doc.page.margins.left;

    // Identity header
    const idCols = [
      { label: 'Employee No.', w: pageW * 0.2, align: 'center' },
      { label: 'Employee', w: pageW * 0.35, align: 'center' },
      { label: 'Date.', w: pageW * 0.2, align: 'center' },
      { label: 'National Insurance No.', w: pageW * 0.25, align: 'center' },
    ];
    y = drawTableHeader(doc, x, y, idCols, 22);
    y = drawTableRow(
      doc,
      x,
      y,
      idCols,
      [
        dash(emp.employee_no || slip.employee_no),
        fullName,
        fmtDate(slip.pay_date || slip.period_end),
        dash(emp.ni_number || slip.ni_number),
      ],
      { rowH: 24 }
    );

    y += 14;

    // Payments + Deductions side by side
    const gap = 12;
    const leftW = (pageW - gap) * 0.58;
    const rightW = (pageW - gap) * 0.42;
    const payX = x;
    const dedX = x + leftW + gap;
    const startY = y;

    const payCols = [
      { label: 'Payments', w: leftW * 0.4 },
      { label: 'Units', w: leftW * 0.2, align: 'right' },
      { label: 'Rate', w: leftW * 0.2, align: 'right' },
      { label: 'Amount', w: leftW * 0.2, align: 'right' },
    ];
    let py = drawTableHeader(doc, payX, startY, payCols, 20);
    py = drawTableRow(doc, payX, py, payCols, ['Basic Pay', '', '', num(slip.basic_pay)]);
    py = drawTableRow(
      doc,
      payX,
      py,
      payCols,
      ['Total Hourly Pay', '', '', num(slip.total_hourly_pay || slip.gross_pay)],
      { bold: true }
    );
    const travelCost =
      Math.round(
        ((Number(slip.travel_cost) || 0) + (Number(slip.total_additions) || 0)) * 100
      ) / 100;
    py = drawTableRow(doc, payX, py, payCols, [
      'Travel Cost',
      '',
      '',
      num(travelCost),
    ], { bold: true });
    py = drawTableRow(
      doc,
      payX,
      py,
      payCols,
      ['Total Payments', '', '', num(slip.total_payments)],
      { bold: true }
    );

    const dedCols = [
      { label: 'Deductions', w: rightW * 0.55 },
      { label: 'Amount', w: rightW * 0.45, align: 'right' },
    ];
    let dy = drawTableHeader(doc, dedX, startY, dedCols, 20);
    dy = drawTableRow(doc, dedX, dy, dedCols, ['Income Tax', num(slip.income_tax)]);
    dy = drawTableRow(doc, dedX, dy, dedCols, [
      'Employee NIC',
      num(slip.national_insurance),
    ]);
    dy = drawTableRow(
      doc,
      dedX,
      dy,
      dedCols,
      ['Total Deductions', num(totalDeductions)],
      { bold: true }
    );

    y = Math.max(py, dy) + 16;

    // Bottom grid: address | totals this period | YTD
    const boxH = 88;
    const colW = (pageW - gap * 2) / 3;

    function box(bx, by, bw, bh, title, lines) {
      doc.strokeColor(BLUE).lineWidth(0.8).rect(bx, by, bw, bh).stroke();
      let ty = by + 8;
      doc.font('Helvetica-Bold').fontSize(9).fillColor(SLATE).text(title, bx + 8, ty, {
        width: bw - 16,
      });
      ty += 16;
      doc.font('Helvetica').fontSize(8).fillColor(MUTED);
      for (const line of lines) {
        doc.text(line, bx + 8, ty, { width: bw - 16 });
        ty += 12;
      }
    }

    const addrLines = [
      fullName,
      ...(address
        ? address
            .split(/,|\n/)
            .map((s) => s.trim())
            .filter(Boolean)
        : ['No address on file']),
    ];
    box(x, y, colW, boxH, 'Employee', addrLines.slice(0, 5));

    box(x + colW + gap, y, colW, boxH, 'Totals this period', [
      `Total Payments:  ${num(slip.total_payments)}`,
      `Total Deductions:  ${num(totalDeductions)}`,
    ]);

    box(x + (colW + gap) * 2, y, colW, boxH, 'Totals year to date', [
      `Taxable Gross Pay:  ${num(ytd.taxable_gross)}`,
      `Income Tax:  ${num(ytd.income_tax)}`,
      `Employee NIC:  ${num(ytd.employee_ni)}`,
      `Employer NIC:  ${num(ytd.employer_ni ?? slip.employer_ni)}`,
    ]);

    y += boxH + 14;

    // Footer: company + net pay
    const footH = 48;
    const companyW = pageW * 0.62;
    const netW = pageW * 0.38 - gap;

    doc.strokeColor(BLUE).lineWidth(0.8).rect(x, y, companyW, footH).stroke();
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor(SLATE)
      .text(company.company_name || 'Lets Care All Ltd', x + 8, y + 8, {
        width: companyW - 16,
      });
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(MUTED)
      .text(
        `Tax Code: ${dash(emp.tax_code || slip.tax_code)}   NI table: ${dash(
          emp.ni_table || slip.ni_table
        )}   Tax Period: ${period.period_no ? `Pd ${period.period_no}` : '—'}   Payment Method: ${dash(
          emp.payment_method || 'Bank Transfer'
        )}`,
        x + 8,
        y + 26,
        { width: companyW - 16 }
      );

    const netX = x + companyW + gap;
    doc.strokeColor(BLUE).lineWidth(0.8).rect(netX, y, netW, footH).stroke();
    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .fillColor(SLATE)
      .text('NET PAY  £', netX + 10, y + 16, { width: netW * 0.45 });
    doc.text(num(slip.net_pay), netX + netW * 0.45, y + 16, {
      width: netW * 0.5 - 10,
      align: 'right',
    });

    doc.end();
  });
}

module.exports = { payslipPdfBuffer };
