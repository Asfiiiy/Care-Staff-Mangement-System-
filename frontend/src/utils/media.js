/** API base URL (includes /api/v1). */
export function getApiBase() {
  const envUrl = import.meta.env.VITE_API_URL;
  const host = window.location.hostname;

  if (envUrl) {
    return envUrl
      .replace('localhost', host)
      .replace('127.0.0.1', host)
      .replace(/\/$/, '');
  }

  const port = import.meta.env.VITE_API_PORT || '5000';
  return `${window.location.protocol}//${host}:${port}/api/v1`;
}

/**
 * Build a full URL for files served from the API (e.g. /uploads/avatars/...).
 * Uploads are exposed under /api/v1/uploads so they work behind nginx in production.
 */
export function mediaUrl(path) {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;

  const rel = path.startsWith('/') ? path : `/${path}`;
  const apiBase = getApiBase();

  if (rel.startsWith('/uploads/')) {
    return `${apiBase}${rel}`;
  }

  return `${apiBase.replace(/\/api\/v1$/, '')}${rel}`;
}

export function userInitials(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
