const path = require('path');
const fs = require('fs');

const LOGO_FILE = path.join(__dirname, '../assets/invoice-logo.png');

function publicAppBaseUrl() {
  const raw =
    process.env.PUBLIC_APP_URL ||
    process.env.CLIENT_URL ||
    process.env.CORS_ORIGIN ||
    'https://pulse.zeviqai.co.uk';
  return String(raw).split(',')[0].trim().replace(/\/$/, '');
}

/** Absolute URL email clients can load (Gmail blocks data: URIs). */
function publicInvoiceLogoUrl() {
  // Served by Express (nginx proxies /api/v1/) — reliable without frontend rebuild.
  return `${publicAppBaseUrl()}/api/v1/public/invoice-logo.png`;
}

function invoiceLogoPath() {
  return LOGO_FILE;
}

function invoiceLogoExists() {
  try {
    return fs.existsSync(LOGO_FILE);
  } catch {
    return false;
  }
}

module.exports = {
  publicAppBaseUrl,
  publicInvoiceLogoUrl,
  invoiceLogoPath,
  invoiceLogoExists,
};
