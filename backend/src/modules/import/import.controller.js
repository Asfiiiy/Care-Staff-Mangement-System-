const importService = require('./import.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

async function upload(req, res) {
  try {
    if (!req.file) {
      return error(res, 'No file uploaded', 400);
    }
    const result = await importService.upload(req.file, req.user?.id);
    return success(res, result, 'File uploaded successfully', 201);
  } catch (err) {
    logger.error('Import upload failed:', err.message);
    return error(res, err.message || 'Upload failed', err.statusCode || 500);
  }
}

async function selectSheet(req, res) {
  try {
    const { sheet_name: sheetName } = req.body;
    if (!sheetName) {
      return error(res, 'sheet_name is required', 400);
    }
    const result = await importService.selectSheet(req.params.id, sheetName);
    return success(res, result, 'Sheet loaded successfully');
  } catch (err) {
    logger.error('Select sheet failed:', err.message);
    return error(res, err.message || 'Failed to load sheet', err.statusCode || 500);
  }
}

async function map(req, res) {
  try {
    const {
      import_id: importId,
      mapping,
      module,
      assign_employee_id: assignEmployeeId,
      rota_period_id: rotaPeriodId,
    } = req.body;
    if (!importId) {
      return error(res, 'import_id is required', 400);
    }
    if (!mapping || typeof mapping !== 'object') {
      return error(res, 'mapping object is required', 400);
    }
    const result = await importService.saveMapping(
      importId,
      mapping,
      module,
      assignEmployeeId,
      rotaPeriodId
    );
    return success(res, result, 'Column mapping saved');
  } catch (err) {
    logger.error('Save mapping failed:', err.message);
    return error(res, err.message || 'Failed to save mapping', err.statusCode || 500);
  }
}

async function process(req, res) {
  try {
    const result = await importService.process(req.params.id);
    return success(res, result, 'Import processed successfully');
  } catch (err) {
    logger.error('Process import failed:', err.message);
    return error(res, err.message || 'Failed to process import', err.statusCode || 500);
  }
}

async function list(req, res) {
  try {
    const imports = await importService.list();
    return success(res, imports, 'Imports retrieved successfully');
  } catch (err) {
    logger.error('List imports failed:', err.message);
    return error(res, err.message || 'Failed to retrieve imports', err.statusCode || 500);
  }
}

async function detail(req, res) {
  try {
    const record = await importService.detail(req.params.id);
    if (!record) {
      return error(res, 'Import not found', 404);
    }
    return success(res, record, 'Import retrieved successfully');
  } catch (err) {
    logger.error('Get import failed:', err.message);
    return error(res, err.message || 'Failed to retrieve import', err.statusCode || 500);
  }
}

async function rows(req, res) {
  try {
    const { page, status } = req.query;
    const result = await importService.rows(req.params.id, { page, status });
    if (!result) {
      return error(res, 'Import not found', 404);
    }
    return success(res, result, 'Rows retrieved successfully');
  } catch (err) {
    logger.error('Get import rows failed:', err.message);
    return error(res, err.message || 'Failed to retrieve rows', err.statusCode || 500);
  }
}

async function remove(req, res) {
  try {
    const deleted = await importService.remove(req.params.id);
    if (!deleted) {
      return error(res, 'Import not found', 404);
    }
    return success(res, null, 'Import deleted successfully');
  } catch (err) {
    logger.error('Delete import failed:', err.message);
    return error(res, err.message || 'Failed to delete import', err.statusCode || 500);
  }
}

module.exports = { upload, selectSheet, map, process, list, detail, rows, remove };
