/**
 * Care Staff Rota export PDF — matches LETS CARE ALL rota sheet style.
 * One staff member per section (new page). Table First/Last Name = client.
 * Columns: First Name, Last Name, Address, Postal Code, Date, Weeks, Start, End, Hours (minutes)
 */
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

/** Brand / sample green for table header */
const GREEN = '#8dc63f';
const BLACK = '#000000';

const COMPANY = {
  name: 'LETS CARE ALL',
  address: 'Fairlawn First Floor Office, High Street London UB1 3HB',
  phone: '+44 (0) 20 3802 4114',
  email: 'info@letscareall.org.uk',
};

const LOGO_PATH = path.join(__dirname, '../../assets/invoice-logo.png');

function fmtDateGb(value) {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    const s = String(value);
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    return s.slice(0, 10);
  }
  const day = String(d.getDate()).padStart(2, '0');
  const mon = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${mon}/${d.getFullYear()}`;
}

function fmtTime(value) {
  if (value == null || value === '') return '';
  const s = String(value);
  const m = /^(\d{1,2}):(\d{2})/.exec(s);
  if (m) return `${m[1].padStart(2, '0')}:${m[2]}`;
  return s.slice(0, 5);
}

/** Hours column in the sheet/PDF shows minutes (45, 30, …). */
function fmtMinutes(row) {
  if (row.minutes != null && row.minutes !== '' && Number.isFinite(Number(row.minutes))) {
    return String(Math.round(Number(row.minutes)));
  }
  const h = Number(row.hours);
  if (Number.isFinite(h) && h > 0) return String(Math.round(h * 60));
  return '';
}

function text(v) {
  if (v == null) return '';
  return String(v).trim();
}

function clientFirstLast(row) {
  let first = text(row.client_first_name);
  let last = text(row.client_last_name);
  if (first || last) return { first, last };
  const full = text(row.client_name);
  if (!full) return { first: '', last: '' };
  const sp = full.indexOf(' ');
  if (sp === -1) return { first: full, last: '' };
  return { first: full.slice(0, sp), last: full.slice(sp + 1).trim() };
}

function staffDisplayName(row, nameByEmployeeId) {
  const id = row?.employee_id != null ? String(row.employee_id) : '';
  if (id && nameByEmployeeId?.has(id)) return nameByEmployeeId.get(id);
  const fromParts = `${text(row.carer_first_name)} ${text(row.carer_last_name)}`.trim();
  return fromParts || text(row.carer_name) || id || 'Staff';
}

/**
 * Group visit rows by employee — preserve first-seen order.
 * @returns {{ key: string, staffName: string, rows: object[] }[]}
 */
function groupRowsByStaff(rows, nameByEmployeeId) {
  const order = [];
  const map = new Map();
  for (const r of rows || []) {
    const key = r.employee_id != null && String(r.employee_id).trim() !== ''
      ? String(r.employee_id)
      : `name:${staffDisplayName(r, nameByEmployeeId)}`;
    if (!map.has(key)) {
      map.set(key, {
        key,
        staffName: staffDisplayName(r, nameByEmployeeId),
        rows: [],
      });
      order.push(key);
    }
    map.get(key).rows.push(r);
  }
  return order.map((k) => map.get(k));
}

/**
 * @param {object} opts
 * @param {object} opts.period
 * @param {Array} opts.rows
 * @param {string[]} [opts.staffNames] — unused for merged header; kept for API compat
 * @param {Map<string,string>} [opts.nameByEmployeeId]
 */
function rotaExportPdfBuffer({ period, rows, staffNames = [], nameByEmployeeId } = {}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 24,
      info: {
        Title: `Care Staff Rota — ${period?.name || 'Export'}`,
        Author: COMPANY.name,
      },
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const byId =
      nameByEmployeeId instanceof Map
        ? nameByEmployeeId
        : new Map(
            (staffNames || []).map((n, i) => [`__legacy_${i}`, String(n || '').trim()])
          );

    const margin = 24;
    const framePad = 6;
    const pageW = doc.page.width;
    const pageH = doc.page.height;
    const boxLeft = margin + framePad;
    const boxRight = pageW - margin - framePad;
    const boxW = boxRight - boxLeft;
    const contentTop = margin + framePad;
    const contentBottom = pageH - margin - framePad;

    const periodLabel = period?.name
      ? `${period.name} - ${fmtDateGb(period.start_date)} to ${fmtDateGb(period.end_date)}`
      : 'Selected period';

    const cols = [
      { label: 'First Name', w: boxW * 0.11, align: 'left' },
      { label: 'Last Name', w: boxW * 0.11, align: 'left' },
      { label: 'Address', w: boxW * 0.22, align: 'left' },
      { label: 'Postal Code', w: boxW * 0.1, align: 'left' },
      { label: 'Date', w: boxW * 0.1, align: 'left' },
      { label: 'Weeks', w: boxW * 0.09, align: 'left' },
      { label: 'Start', w: boxW * 0.08, align: 'center' },
      { label: 'End', w: boxW * 0.08, align: 'center' },
      { label: 'Hours', w: boxW * 0.11, align: 'center' },
    ];
    const sumW = cols.reduce((s, c) => s + c.w, 0);
    cols.forEach((c) => {
      c.w = (c.w / sumW) * boxW;
    });

    const headerH = 70;
    const periodH = 24;
    const staffH = 20;
    const tableHeaderH = 18;
    const rowH = 14;

    let y = contentTop;
    let currentStaffLabel = '';

    function strokePageFrame() {
      doc.save();
      doc.lineWidth(2).strokeColor(BLACK);
      doc.rect(margin, margin, pageW - margin * 2, pageH - margin * 2).stroke();
      doc.restore();
    }

    function drawCompanyHeader() {
      doc.lineWidth(1).strokeColor(BLACK);
      doc.rect(boxLeft, y, boxW, headerH).stroke();

      const logoSize = 58;
      const logoX = boxLeft + 8;
      const logoY = y + (headerH - logoSize) / 2;
      try {
        if (fs.existsSync(LOGO_PATH)) {
          doc.image(LOGO_PATH, logoX, logoY, { width: logoSize, height: logoSize });
        }
      } catch {
        /* ignore */
      }

      const infoX = logoX + logoSize + 12;
      const infoW = boxRight - infoX - 8;
      let iy = y + 12;
      doc.fillColor(BLACK).font('Helvetica-Bold').fontSize(12);
      doc.text(COMPANY.name, infoX, iy, { width: infoW });
      iy = doc.y + 2;
      doc.font('Helvetica').fontSize(9);
      doc.text(COMPANY.address, infoX, iy, { width: infoW });
      iy = doc.y + 1;
      doc.text(COMPANY.phone, infoX, iy, { width: infoW });
      iy = doc.y + 1;
      doc.text(COMPANY.email, infoX, iy, { width: infoW });
      y += headerH;
    }

    function drawPeriodBar() {
      doc.lineWidth(1).strokeColor(BLACK);
      doc.rect(boxLeft, y, boxW, periodH).stroke();
      doc.font('Helvetica-Bold').fontSize(11).fillColor(BLACK);
      doc.text(periodLabel, boxLeft, y + 7, { width: boxW, align: 'center' });
      y += periodH;
    }

    function drawStaffBar() {
      doc.lineWidth(1).strokeColor(BLACK);
      doc.rect(boxLeft, y, boxW, staffH).stroke();
      doc.font('Helvetica-Bold').fontSize(9).fillColor(BLACK);
      doc.text(`Staff: ${currentStaffLabel || '—'}`, boxLeft + 6, y + 6, {
        width: boxW - 12,
        align: 'left',
        lineBreak: false,
        ellipsis: true,
      });
      y += staffH;
    }

    function drawTableHeader() {
      let cx = boxLeft;
      doc.save();
      doc.rect(boxLeft, y, boxW, tableHeaderH).fill(GREEN);
      doc.restore();
      doc.lineWidth(0.8).strokeColor(BLACK);
      doc.fillColor(BLACK).font('Helvetica-Bold').fontSize(8);
      for (const col of cols) {
        doc.rect(cx, y, col.w, tableHeaderH).stroke();
        doc.text(col.label, cx + 2, y + 5, {
          width: col.w - 4,
          align: col.align || 'left',
          lineBreak: false,
          ellipsis: true,
        });
        cx += col.w;
      }
      y += tableHeaderH;
    }

    function drawPageChrome() {
      y = contentTop;
      drawCompanyHeader();
      drawPeriodBar();
      drawStaffBar();
      drawTableHeader();
    }

    function startStaffSection(staffName, { newPageFirst } = {}) {
      currentStaffLabel = text(staffName) || 'Staff';
      if (newPageFirst) {
        strokePageFrame();
        doc.addPage();
      }
      drawPageChrome();
    }

    function ensureSpace() {
      if (y + rowH > contentBottom) {
        strokePageFrame();
        doc.addPage();
        drawPageChrome();
      }
    }

    function drawDataRow(r) {
      ensureSpace();
      const { first, last } = clientFirstLast(r);
      const values = [
        first,
        last,
        text(r.address),
        text(r.postal_code),
        fmtDateGb(r.visit_date),
        text(r.week_label),
        fmtTime(r.start_time),
        fmtTime(r.end_time),
        fmtMinutes(r),
      ];
      let cx = boxLeft;
      doc.lineWidth(0.6).strokeColor(BLACK);
      doc.fillColor(BLACK).font('Helvetica').fontSize(7.5);
      for (let i = 0; i < cols.length; i++) {
        const col = cols[i];
        doc.rect(cx, y, col.w, rowH).stroke();
        doc.text(values[i], cx + 2, y + 3.5, {
          width: col.w - 4,
          align: col.align || 'left',
          lineBreak: false,
          ellipsis: true,
        });
        cx += col.w;
      }
      y += rowH;
    }

    const groups = groupRowsByStaff(Array.isArray(rows) ? rows : [], byId);

    if (!groups.length) {
      currentStaffLabel = (staffNames && staffNames[0]) || '—';
      drawPageChrome();
      doc.font('Helvetica').fontSize(9).fillColor(BLACK);
      doc.text('No rota rows for this selection.', boxLeft + 8, y + 10);
      strokePageFrame();
      doc.end();
      return;
    }

    groups.forEach((g, idx) => {
      startStaffSection(g.staffName, { newPageFirst: idx > 0 });
      for (const r of g.rows) drawDataRow(r);
    });

    strokePageFrame();
    doc.end();
  });
}

module.exports = { rotaExportPdfBuffer, fmtDateGb, groupRowsByStaff, clientFirstLast };
