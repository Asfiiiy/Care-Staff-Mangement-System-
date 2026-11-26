import api from '../api/axios';

function filenameFromDisposition(disposition, fallback) {
  const match = /filename="?([^"]+)"?/i.exec(disposition || '');
  return match?.[1] || fallback;
}

function triggerBlobDownload(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

/**
 * POST a JSON body and download the ZIP response as a file.
 */
export async function downloadZipFromApi(path, body, fallbackName = 'download.zip') {
  const res = await api.post(path, body, { responseType: 'blob' });
  const filename = filenameFromDisposition(
    res.headers?.['content-disposition'],
    fallbackName
  );
  triggerBlobDownload(new Blob([res.data], { type: 'application/zip' }), filename);
}

/**
 * GET a PDF from the API and download it.
 */
export async function downloadPdfFromApi(path, fallbackName = 'download.pdf') {
  const res = await api.get(path, { responseType: 'blob' });
  // If the server returned JSON error as blob, surface a clearer message
  if (res.data?.type === 'application/json') {
    const text = await res.data.text();
    let message = 'Failed to download PDF';
    try {
      message = JSON.parse(text)?.message || message;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  const filename = filenameFromDisposition(
    res.headers?.['content-disposition'],
    fallbackName
  );
  triggerBlobDownload(new Blob([res.data], { type: 'application/pdf' }), filename);
}

/**
 * POST JSON and download PDF or ZIP (whichever the API returns).
 */
export async function downloadPdfPostFromApi(path, body, fallbackName = 'download.pdf') {
  const res = await api.post(path, body, { responseType: 'blob' });
  if (res.data?.type === 'application/json') {
    const text = await res.data.text();
    let message = 'Failed to download PDF';
    try {
      message = JSON.parse(text)?.message || message;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  const disposition = res.headers?.['content-disposition'] || '';
  const contentType = res.headers?.['content-type'] || res.data?.type || '';
  const isZip =
    contentType.includes('zip') ||
    /\.zip["']?\s*$/i.test(disposition) ||
    String(fallbackName).endsWith('.zip');
  const filename = filenameFromDisposition(
    disposition,
    isZip ? fallbackName.replace(/\.pdf$/i, '.zip') : fallbackName
  );
  triggerBlobDownload(
    new Blob([res.data], { type: isZip ? 'application/zip' : 'application/pdf' }),
    filename
  );
}
