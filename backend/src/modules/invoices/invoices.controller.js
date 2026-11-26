const invoicesService = require('./invoices.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function list(req, res) {
  try {
    const rows = await invoicesService.list();
    return success(res, rows, 'Invoices retrieved');
  } catch (err) {
    logger.error('List invoices failed:', err.message);
    return error(res, err.message || 'Failed to list invoices', err.statusCode || 500);
  }
}

async function getOne(req, res) {
  try {
    const row = await invoicesService.getById(req.params.id);
    if (!row) return error(res, 'Invoice not found', 404);
    return success(res, row, 'Invoice retrieved');
  } catch (err) {
    logger.error('Get invoice failed:', err.message);
    return error(res, err.message || 'Failed to get invoice', err.statusCode || 500);
  }
}

async function generate(req, res) {
  try {
    const row = await invoicesService.generate(req.body);
    return success(res, row, 'Invoice generated', 201);
  } catch (err) {
    logger.error('Generate invoice failed:', err.message);
    return error(res, err.message || 'Failed to generate invoice', err.statusCode || 500);
  }
}

async function send(req, res) {
  try {
    const row = await invoicesService.send(req.params.id);
    return success(res, row, 'Invoice emailed to client');
  } catch (err) {
    logger.error('Send invoice failed:', err.message);
    return error(res, err.message || 'Failed to send invoice', err.statusCode || 500);
  }
}

async function update(req, res) {
  try {
    const row = await invoicesService.update(req.params.id, req.body);
    if (!row) return error(res, 'Invoice not found', 404);
    return success(res, row, 'Invoice updated');
  } catch (err) {
    logger.error('Update invoice failed:', err.message);
    return error(res, err.message || 'Failed to update invoice', err.statusCode || 500);
  }
}

async function remove(req, res) {
  try {
    const ok = await invoicesService.remove(req.params.id);
    if (!ok) return error(res, 'Invoice not found', 404);
    return success(res, null, 'Invoice deleted');
  } catch (err) {
    logger.error('Delete invoice failed:', err.message);
    return error(res, err.message || 'Failed to delete invoice', err.statusCode || 500);
  }
}

module.exports = { list, getOne, generate, update, send, remove };
