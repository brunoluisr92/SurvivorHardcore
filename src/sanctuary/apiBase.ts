/**
 * Unified HTTP API base resolver for Ashgate Sanctuary Server.
 * Derives HTTP/HTTPS strictly from `VITE_SANCTUARY_WS_URL` (with localhost dev fallback
 * and mixed-content protection on HTTPS origins).
 */
export function getSanctuaryWsUrl(): string {
  const envUrl = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_SANCTUARY_WS_URL;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return 'ws://127.0.0.1:8787';
  }
  return '';
}

export function getSanctuaryApiBase(): string {
  const envHttp = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_SANCTUARY_HTTP_URL;
  const raw = envHttp?.trim() || getSanctuaryWsUrl();
  if (!raw) return '';
  const httpUrl = raw
    .replace(/^ws:/i, 'http:')
    .replace(/^wss:/i, 'https:')
    .replace(/\/+$/, '');
  if (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    httpUrl.startsWith('http://')
  ) {
    return '';
  }
  return httpUrl;
}
