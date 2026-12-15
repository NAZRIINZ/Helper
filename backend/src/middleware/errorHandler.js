const { Prisma } = require('@prisma/client');
const { ZodError } = require('zod');
const { env } = require('../config/env');
const { AppError } = require('../utils/errors');
const { logger } = require('../utils/logger');

function errorHandler(err, req, res, _next) {
  const requestId = req?.requestId;

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
      ...(requestId ? { requestId } : {}),
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'Input validation failed',
      details: err.errors.map((e) => ({
        path: e.path.join('.'),
        message: e.message,
      })),
      ...(requestId ? { requestId } : {}),
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res.status(409).json({
        success: false,
        code: 'UNIQUE_CONSTRAINT_VIOLATION',
        message: 'A record with this unique value already exists',
        ...(requestId ? { requestId } : {}),
      });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({
        success: false,
        code: 'RECORD_NOT_FOUND',
        message: 'Requested record was not found',
        ...(requestId ? { requestId } : {}),
      });
    }
  }

  if (err.name === 'MulterError') {
    return res.status(400).json({
      success: false,
      code: 'FILE_UPLOAD_ERROR',
      message: err.message,
      ...(requestId ? { requestId } : {}),
    });
  }

  logger.error('Unhandled request error', {
    requestId: requestId || null,
    method: req?.method,
    route: (req?.originalUrl || req?.url || '/').split('?')[0],
    error: err,
  });

  const isProd = process.env.NODE_ENV === 'production' || env.NODE_ENV === 'production';
  return res.status(500).json({
    success: false,
    code: 'INTERNAL_SERVER_ERROR',
    message: isProd ? 'An unexpected error occurred' : err.message,
    ...(requestId ? { requestId } : {}),
  });
}

module.exports = { errorHandler };
