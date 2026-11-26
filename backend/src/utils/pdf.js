const puppeteer = require('puppeteer-core');
const fs = require('fs');
const { payslipPdfBuffer } = require('../modules/payroll/payslip-pdf');

const CHROME_CANDIDATES = [
  process.env.PUPPETEER_EXECUTABLE_PATH,
  '/snap/bin/chromium',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
].filter(Boolean);

function resolveChromePath() {
  for (const p of CHROME_CANDIDATES) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      /* ignore */
    }
  }
  return null;
}

let browserPromise = null;

async function getBrowser() {
  if (!browserPromise) {
    const executablePath = resolveChromePath();
    if (!executablePath) {
      throw new Error(
        'No Chromium/Chrome found for PDF generation. Set PUPPETEER_EXECUTABLE_PATH.'
      );
    }
    browserPromise = puppeteer
      .launch({
        executablePath,
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
        ],
      })
      .catch((err) => {
        browserPromise = null;
        throw err;
      });
  }
  return browserPromise;
}

/**
 * Convert a full HTML document string to a PDF Buffer (A4).
 */
async function htmlToPdfBuffer(html, options = {}) {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setContent(String(html || ''), {
      waitUntil: 'networkidle0',
      timeout: 60000,
    });
    const buffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: {
        top: options.marginTop || '8mm',
        right: options.marginRight || '8mm',
        bottom: options.marginBottom || '8mm',
        left: options.marginLeft || '8mm',
      },
      preferCSSPageSize: false,
    });
    return Buffer.from(buffer);
  } finally {
    await page.close().catch(() => {});
  }
}

/** Payslip PDF via PDFKit (fast, no browser). */
async function payslipToPdfBuffer(slip) {
  return payslipPdfBuffer(slip);
}

function sendPdf(res, buffer, filename) {
  // Allow spaces and commas so names like "Invoice No LCAPC562026 WP, CP.pdf" work.
  const safe = String(filename || 'download.pdf')
    .replace(/[^\w.\- ,]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safe}"`);
  res.setHeader('Content-Length', buffer.length);
  res.send(buffer);
}

module.exports = { htmlToPdfBuffer, payslipToPdfBuffer, sendPdf, getBrowser };
