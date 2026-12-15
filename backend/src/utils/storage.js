const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { env } = require('../config/env');
const { AppError, BadRequestError, NotFoundError } = require('./errors');

function assertSafeKey(key) {
  if (!key || typeof key !== 'string') {
    throw new BadRequestError('Invalid storage key');
  }
  const normalized = key.replace(/\\/g, '/').replace(/^\/+/, '');
  if (normalized.includes('..') || path.isAbsolute(normalized)) {
    throw new BadRequestError('Invalid storage key path');
  }
  return normalized;
}

function buildWorkerDocumentKey(originalName) {
  const ext = path.extname(originalName || '').toLowerCase() || '.bin';
  return `worker-documents/${crypto.randomUUID()}${ext}`;
}

function resolveStorageKeyFromUrl(fileUrl) {
  if (!fileUrl || typeof fileUrl !== 'string') return null;
  if (fileUrl.startsWith('/uploads/')) {
    return assertSafeKey(fileUrl.slice('/uploads/'.length));
  }
  if (fileUrl.startsWith('uploads/')) {
    return assertSafeKey(fileUrl.slice('uploads/'.length));
  }
  if (fileUrl.startsWith('storage://')) {
    return assertSafeKey(fileUrl.slice('storage://'.length));
  }
  return null;
}

function createStorageService(config = env, cloudClient = null) {
  const provider = config.STORAGE_PROVIDER || 'local';
  const baseDir = path.resolve(process.cwd(), config.LOCAL_UPLOAD_DIR || './uploads');

  if (provider === 'local') {
    return {
      provider: 'local',

      assertReady() {
        return true;
      },

      async uploadFile({ key, buffer, contentType }) {
        const safeKey = assertSafeKey(key);
        const absPath = path.resolve(baseDir, safeKey);
        if (!absPath.startsWith(baseDir)) {
          throw new BadRequestError('Invalid storage path');
        }
        await fs.promises.mkdir(path.dirname(absPath), { recursive: true });
        await fs.promises.writeFile(absPath, buffer);
        return {
          provider: 'local',
          key: safeKey,
          fileUrl: `/uploads/${safeKey}`,
          size: buffer.length,
          contentType,
        };
      },

      async getFileStream(key) {
        const safeKey = assertSafeKey(key);
        const absPath = path.resolve(baseDir, safeKey);
        if (!absPath.startsWith(baseDir) || !fs.existsSync(absPath)) {
          throw new NotFoundError('Document file not found in storage');
        }
        return {
          stream: fs.createReadStream(absPath),
          contentType: inferContentType(safeKey),
        };
      },

      async deleteFile(key) {
        const safeKey = assertSafeKey(key);
        const absPath = path.resolve(baseDir, safeKey);
        if (!absPath.startsWith(baseDir)) {
          throw new BadRequestError('Invalid storage path');
        }
        if (!fs.existsSync(absPath)) {
          return { deleted: false };
        }
        await fs.promises.unlink(absPath);
        return { deleted: true };
      },
    };
  }

  // Cloud object storage (Cloudflare R2 or AWS S3)
  return {
    provider,

    assertReady() {
      if (!cloudClient) {
        throw new AppError(
          `Cannot start with STORAGE_PROVIDER="${provider}" because no cloud S3/R2 client adapter is initialized`,
          503,
          'STORAGE_PROVIDER_NOT_CONFIGURED'
        );
      }
      return true;
    },

    async uploadFile({ key, buffer, contentType }) {
      const safeKey = assertSafeKey(key);
      if (!cloudClient) {
        throw new AppError(
          `Cloud storage provider "${provider}" requires an initialized S3-compatible client`,
          503,
          'STORAGE_PROVIDER_NOT_CONFIGURED'
        );
      }
      try {
        await cloudClient.putObject({
          Bucket: config.STORAGE_BUCKET,
          Key: safeKey,
          Body: buffer,
          ContentType: contentType,
        });
        return {
          provider,
          key: safeKey,
          fileUrl: `storage://${safeKey}`,
          size: buffer.length,
          contentType,
        };
      } catch {
        throw new AppError('Failed to upload document to cloud storage', 502, 'STORAGE_ERROR');
      }
    },

    async getFileStream(key) {
      const safeKey = assertSafeKey(key);
      if (!cloudClient) {
        throw new AppError(
          `Cloud storage provider "${provider}" requires an initialized S3-compatible client`,
          503,
          'STORAGE_PROVIDER_NOT_CONFIGURED'
        );
      }
      try {
        const obj = await cloudClient.getObject({
          Bucket: config.STORAGE_BUCKET,
          Key: safeKey,
        });
        return {
          stream: obj.Body,
          contentType: obj.ContentType || inferContentType(safeKey),
        };
      } catch {
        throw new AppError('Failed to retrieve document from cloud storage', 502, 'STORAGE_ERROR');
      }
    },

    async deleteFile(key) {
      const safeKey = assertSafeKey(key);
      if (!cloudClient) {
        throw new AppError(
          `Cloud storage provider "${provider}" requires an initialized S3-compatible client`,
          503,
          'STORAGE_PROVIDER_NOT_CONFIGURED'
        );
      }
      try {
        await cloudClient.deleteObject({
          Bucket: config.STORAGE_BUCKET,
          Key: safeKey,
        });
        return { deleted: true };
      } catch {
        throw new AppError('Failed to delete document from cloud storage', 502, 'STORAGE_ERROR');
      }
    },
  };
}

function inferContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.pdf':
      return 'application/pdf';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    default:
      return 'application/octet-stream';
  }
}

const storageService = createStorageService(env);

module.exports = {
  assertSafeKey,
  buildWorkerDocumentKey,
  resolveStorageKeyFromUrl,
  createStorageService,
  storageService,
};
