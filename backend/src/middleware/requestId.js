const crypto = require('crypto');

const SAFE_REQUEST_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

function resolveRequestId(headerValue) {
  if (typeof headerValue === 'string' && SAFE_REQUEST_ID_REGEX.test(headerValue.trim())) {
    return headerValue.trim();
  }
  return crypto.randomUUID();
}

function requestIdMiddleware(req, res, next) {
  const id = resolveRequestId(req.get('x-request-id'));
  req.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
}

module.exports = {
  resolveRequestId,
  requestIdMiddleware,
};
