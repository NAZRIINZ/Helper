const path = require('path');
const multer = require('multer');
const { env } = require('../config/env');
const { BadRequestError } = require('../utils/errors');

const workerDocsDir = path.resolve(process.cwd(), env.LOCAL_UPLOAD_DIR, 'worker-documents');

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const uploadWorkerDoc = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new BadRequestError('Only PDF, JPEG, PNG, or WebP documents are allowed'));
      return;
    }
    cb(null, true);
  },
});

function validateFileMagicBytes(buffer, mimetype) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    return false;
  }

  switch (mimetype) {
    case 'application/pdf':
      return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    case 'image/jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/png':
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case 'image/webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    default:
      return false;
  }
}

function validateWorkerDocSignature(req, _res, next) {
  if (!req.file) {
    return next();
  }
  if (!validateFileMagicBytes(req.file.buffer, req.file.mimetype)) {
    return next(
      new BadRequestError('Uploaded file content does not match its declared file type')
    );
  }
  return next();
}

module.exports = {
  uploadWorkerDoc,
  workerDocsDir,
  validateFileMagicBytes,
  validateWorkerDocSignature,
};
