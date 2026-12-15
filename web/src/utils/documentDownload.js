import { extractApiError } from '../api/client';
import { workerApi } from '../api/services';

const EXT_BY_MIME = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export async function downloadWorkerDocumentFile(workerId, doc) {
  try {
    const res = await workerApi.getDocumentFile(workerId, doc.id);
    const contentType = res.headers?.['content-type'] || res.data?.type || 'application/octet-stream';
    const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: contentType });
    const ext = EXT_BY_MIME[contentType.split(';')[0].trim()] || '';
    const filename = `${(doc.documentType || 'document').toLowerCase()}-${doc.id.slice(0, 8)}${ext}`;

    const objectUrl = URL.createObjectURL(blob);
    try {
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    }
  } catch (err) {
    if (err?.response?.data instanceof Blob) {
      try {
        const text = await err.response.data.text();
        const parsed = JSON.parse(text);
        err.response.data = parsed;
      } catch {
        // Keep original error if Blob body is not JSON
      }
    }
    throw extractApiError(err, 'Unable to download document.');
  }
}
