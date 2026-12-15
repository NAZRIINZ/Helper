const { env } = require('../config/env');

const LOG_LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
};

const SENSITIVE_KEY_PATTERN =
  /^(password|newpassword|oldpassword|otp|devotp|otphash|token|accesstoken|refreshtoken|tokenhash|authorization|cookie|cookies|set-cookie|jwt|secret|secretkey|accesskeyid|secretaccesskey|storage_access_key_id|storage_secret_access_key|database_url|databaseurl|connectionstring|buffer|filecontent|documentnumber|aadhaarnumber|pannumber|phone|email)$/i;

function sanitizeString(str) {
  if (typeof str !== 'string') return str;
  return str
    .replace(/(postgres(?:ql)?:\/\/)([^@\s]+)@/gi, '$1[REDACTED]@')
    .replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, '$1[REDACTED]');
}

function redactSensitive(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (depth > 6) return '[TRUNCATED]';

  if (typeof value === 'string') {
    return sanitizeString(value);
  }
  if (typeof value !== 'object') {
    return value;
  }
  if (Buffer.isBuffer(value)) {
    return `[Buffer length=${value.length}]`;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: sanitizeString(value.message),
      ...(value.code ? { code: value.code } : {}),
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }

  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = redactSensitive(val, depth + 1);
    }
  }
  return out;
}

function createLogger(options = {}) {
  const nodeEnv = options.nodeEnv || env.NODE_ENV;
  const configuredLevel =
    options.level || process.env.LOG_LEVEL || (nodeEnv === 'test' ? 'error' : 'info');
  const threshold = LOG_LEVELS[configuredLevel] ?? LOG_LEVELS.info;
  const write =
    options.write ||
    ((level, line) => {
      if (level === 'error') {
        process.stderr.write(`${line}\n`);
      } else {
        process.stdout.write(`${line}\n`);
      }
    });

  function log(level, message, meta = {}) {
    const rank = LOG_LEVELS[level];
    if (rank === undefined || rank > threshold) {
      return null;
    }

    const sanitizedMeta = redactSensitive(meta);
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      message: sanitizeString(String(message)),
      ...(sanitizedMeta && typeof sanitizedMeta === 'object' ? sanitizedMeta : {}),
    };

    const line = JSON.stringify(entry);
    write(level, line);
    return entry;
  }

  return {
    error: (msg, meta) => log('error', msg, meta),
    warn: (msg, meta) => log('warn', msg, meta),
    info: (msg, meta) => log('info', msg, meta),
    debug: (msg, meta) => log('debug', msg, meta),
  };
}

const logger = createLogger();

module.exports = {
  LOG_LEVELS,
  redactSensitive,
  sanitizeString,
  createLogger,
  logger,
};
