const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { body } = require('express-validator');
const controller = require('./auth.controller');
const authenticate = require('../../middleware/auth');
const { error } = require('../../utils/response');

const router = express.Router();

const AVATAR_DIR = path.join(__dirname, '../../../uploads/avatars');
fs.mkdirSync(AVATAR_DIR, { recursive: true });

const ALLOWED_IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];

const avatarStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, AVATAR_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    cb(null, `tmp-${req.user.id}-${Date.now()}${ext}`);
  },
});

function avatarFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED_IMAGE_EXT.includes(ext)) return cb(null, true);
  return cb(new Error('Unsupported image type. Allowed: jpg, png, webp, gif'));
}

const avatarUpload = multer({
  storage: avatarStorage,
  fileFilter: avatarFilter,
  limits: { fileSize: 2 * 1024 * 1024 },
});

function uploadAvatarSingle(req, res, next) {
  avatarUpload.single('avatar')(req, res, (err) => {
    if (err) return error(res, err.message || 'Image upload failed', 400);
    return next();
  });
}

router.post(
  '/login',
  [
    body('email').isString().trim().notEmpty().withMessage('User name is required'),
    body('password').isString().notEmpty().withMessage('Password is required'),
  ],
  controller.login
);

router.post(
  '/refresh',
  [body('refreshToken').isString().notEmpty().withMessage('refreshToken is required')],
  controller.refresh
);

router.post('/logout', controller.logout);

router.get('/me', authenticate, controller.me);

router.patch(
  '/profile',
  authenticate,
  [
    body('name').optional().isString().trim().notEmpty().withMessage('Name cannot be empty'),
    body('email').optional().isString().trim().notEmpty().withMessage('Email cannot be empty'),
    body('current_password').optional().isString(),
    body('new_password')
      .optional()
      .isString()
      .isLength({ min: 6 })
      .withMessage('New password must be at least 6 characters'),
  ],
  controller.updateProfile
);

router.post(
  '/profile/avatar',
  authenticate,
  uploadAvatarSingle,
  controller.uploadAvatar
);

router.delete('/profile/avatar', authenticate, controller.deleteAvatar);

module.exports = router;
