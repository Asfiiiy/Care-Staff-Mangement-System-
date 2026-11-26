const utrService = require('./utr.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function list(req, res) {
  try {
    const result = await utrService.findAll({
      search: req.query.search,
      employeeId: req.query.employeeId,
      page: req.query.page,
      pageSize: req.query.pageSize,
    });
    return success(res, result, 'UTR advices retrieved');
  } catch (err) {
    logger.error('List UTR failed:', err.message);
    return error(res, err.message || 'Failed to list UTR advices', err.statusCode || 500);
  }
}

async function eligible(req, res) {
  try {
    const rows = await utrService.listEligibleEmployees();
    return success(res, rows, 'UTR employees retrieved');
  } catch (err) {
    logger.error('List UTR employees failed:', err.message);
    return error(res, err.message || 'Failed to list UTR employees', err.statusCode || 500);
  }
}

async function periods(req, res) {
  try {
    const rows = await utrService.listRotaPeriods();
    return success(res, rows, 'Rota periods retrieved');
  } catch (err) {
    logger.error('List UTR rota periods failed:', err.message);
    return error(res, err.message || 'Failed to list rota periods', err.statusCode || 500);
  }
}

async function preview(req, res) {
  try {
    const data = await utrService.previewFromVisits(req.body || {});
    return success(res, data, 'UTR preview generated');
  } catch (err) {
    logger.error('UTR preview failed:', err.message);
    return error(res, err.message || 'Failed to preview UTR', err.statusCode || 500);
  }
}

async function getOne(req, res) {
  try {
    const row = await utrService.findById(req.params.id);
    if (!row) return error(res, 'UTR advice not found', 404);
    return success(res, row, 'UTR advice retrieved');
  } catch (err) {
    logger.error('Get UTR failed:', err.message);
    return error(res, err.message || 'Failed to get UTR advice', err.statusCode || 500);
  }
}

async function create(req, res) {
  try {
    const row = await utrService.create(req.body || {}, req.user?.id);
    return success(res, row, 'UTR advice saved', 201);
  } catch (err) {
    logger.error('Create UTR failed:', err.message);
    return error(res, err.message || 'Failed to save UTR advice', err.statusCode || 500);
  }
}

async function update(req, res) {
  try {
    const row = await utrService.update(req.params.id, req.body || {});
    return success(res, row, 'UTR advice updated');
  } catch (err) {
    logger.error('Update UTR failed:', err.message);
    return error(res, err.message || 'Failed to update UTR advice', err.statusCode || 500);
  }
}

async function remove(req, res) {
  try {
    const ok = await utrService.remove(req.params.id);
    if (!ok) return error(res, 'UTR advice not found', 404);
    return success(res, { id: req.params.id }, 'UTR advice deleted');
  } catch (err) {
    logger.error('Delete UTR failed:', err.message);
    return error(res, err.message || 'Failed to delete UTR advice', err.statusCode || 500);
  }
}

async function downloadPdf(req, res) {
  try {
    const result = await utrService.downloadPdf(req.params.id);
    const { sendPdf } = require('../../utils/pdf');
    return sendPdf(res, result.buffer, result.filename);
  } catch (err) {
    logger.error('UTR PDF failed:', err.message);
    return error(res, err.message || 'Failed to download PDF', err.statusCode || 500);
  }
}

async function htmlView(req, res) {
  try {
    const row = await utrService.findById(req.params.id);
    if (!row) return error(res, 'UTR advice not found', 404);
    const { utrHtml } = require('./utr-html');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(utrHtml(row));
  } catch (err) {
    logger.error('UTR HTML failed:', err.message);
    return error(res, err.message || 'Failed to render UTR', err.statusCode || 500);
  }
}

module.exports = {
  list,
  eligible,
  periods,
  preview,
  getOne,
  create,
  update,
  remove,
  downloadPdf,
  htmlView,
};
