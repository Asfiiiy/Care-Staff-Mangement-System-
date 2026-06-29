const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const controller = require('./import.controller');
const authenticate = require('../../middleware/auth');
const permission = require('../../middleware/permission');
const { error } = require('../../utils/response');

const router = express.Router();

// --- Multer config ----------------------------------------------------
const UPLOAD_DIR = path.join(__dirname, '../../../uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_EXT = ['.xlsx', '.xls', '.csv', '.docx', '.pdf'];

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});

function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED_EXT.includes(ext)) {
    return cb(null, true);
  }
  return cb(new Error('Unsupported file type. Allowed: xlsx, xls, csv, docx, pdf'));
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
});

// Wrap multer so its errors return the standard response wrapper.
function uploadSingle(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (err) {
      return error(res, err.message || 'File upload failed', 400);
    }
    return next();
  });
}

// --- Routes -----------------------------------------------------------
router.use(authenticate);

router.post(
  '/upload',
  permission('import', 'create'),
  uploadSingle,
  controller.upload
);

router.post('/map', permission('import', 'update'), controller.map);

router.post(
  '/process/:id',
  permission('import', 'update'),
  controller.process
);

router.post(
  '/:id/sheet',
  permission('import', 'update'),
  controller.selectSheet
);

router.get('/', permission('import', 'read'), controller.list);

router.get('/:id', permission('import', 'read'), controller.detail);

router.get('/:id/rows', permission('import', 'read'), controller.rows);

router.delete('/:id', permission('import', 'delete'), controller.remove);

module.exports = router;
