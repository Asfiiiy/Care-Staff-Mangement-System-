const privateInvoicesService = require('./private-invoices.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function list(req, res) {
  try {
    const rows = await privateInvoicesService.list();
    return success(res, rows, 'P Invoices retrieved successfully');
  } catch (err) {
    logger.error('List private invoices failed:', err.message);
    return error(res, err.message || 'Failed to retrieve P Invoices', err.statusCode || 500);
  }
}

async function getOne(req, res) {
  try {
    const invoice = await privateInvoicesService.getById(req.params.id);
    if (!invoice) return error(res, 'Invoice not found', 404);
    return success(res, invoice, 'P Invoice retrieved successfully');
  } catch (err) {
    logger.error('Get private invoice failed:', err.message);
    return error(res, err.message || 'Failed to retrieve P Invoice', err.statusCode || 500);
  }
}

async function generate(req, res) {
  try {
    const body = req.body || {};
    const all =
      body.all === true ||
      body.all === 1 ||
      body.all === '1' ||
      body.private_client_id === '__all__';

    if (all) {
      const result = await privateInvoicesService.generateAll({
        period_start: body.period_start,
        period_end: body.period_end,
      });
      const msg = `Generated ${result.created_count} P Invoice(s)` +
        (result.skipped_count ? `, skipped ${result.skipped_count} with no hours` : '') +
        (result.failed_count ? `, ${result.failed_count} failed` : '');
      return success(res, result, msg, 201);
    }

    const invoice = await privateInvoicesService.generate(body);
    return success(res, invoice, 'P Invoice generated successfully', 201);
  } catch (err) {
    logger.error('Generate private invoice failed:', err.message);
    return error(res, err.message || 'Failed to generate P Invoice', err.statusCode || 500);
  }
}

async function update(req, res) {
  try {
    const invoice = await privateInvoicesService.update(req.params.id, req.body);
    if (!invoice) return error(res, 'Invoice not found', 404);
    return success(res, invoice, 'P Invoice updated successfully');
  } catch (err) {
    logger.error('Update private invoice failed:', err.message);
    return error(res, err.message || 'Failed to update P Invoice', err.statusCode || 500);
  }
}

async function send(req, res) {
  try {
    const invoice = await privateInvoicesService.send(req.params.id);
    return success(res, invoice, 'P Invoice emailed successfully');
  } catch (err) {
    logger.error('Send private invoice failed:', err.message);
    return error(res, err.message || 'Failed to send P Invoice', err.statusCode || 500);
  }
}

async function remove(req, res) {
  try {
    const ok = await privateInvoicesService.remove(req.params.id);
    if (!ok) return error(res, 'Invoice not found', 404);
    return success(res, { id: req.params.id }, 'P Invoice deleted');
  } catch (err) {
    logger.error('Delete private invoice failed:', err.message);
    return error(res, err.message || 'Failed to delete P Invoice', err.statusCode || 500);
  }
}

async function downloadZip(req, res) {
  try {
    const ids = req.body?.ids || [];
    const result = await privateInvoicesService.downloadInvoicesZip(ids);
    const { sendZip } = require('../../utils/zip');
    return sendZip(res, result.buffer, result.filename);
  } catch (err) {
    logger.error('Download private invoices zip failed:', err.message);
    return error(res, err.message || 'Failed to download invoices', err.statusCode || 500);
  }
}

async function downloadPdf(req, res) {
  try {
    const result = await privateInvoicesService.downloadInvoicePdf(req.params.id);
    const { sendPdf } = require('../../utils/pdf');
    return sendPdf(res, result.buffer, result.filename);
  } catch (err) {
    logger.error('Download private invoice PDF failed:', err.message);
    return error(res, err.message || 'Failed to download PDF', err.statusCode || 500);
  }
}

module.exports = {
  list,
  getOne,
  generate,
  update,
  send,
  remove,
  downloadZip,
  downloadPdf,
};
