export interface HttpConfig { origin: string; secureCookies: boolean; cookieName: string }

export function httpConfig(env: Record<string, string | undefined>): HttpConfig {
  const production = env.NODE_ENV === 'production';
  const raw = env.APP_ORIGIN ?? (production ? '' : 'http://127.0.0.1:5173');
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error('Configure APP_ORIGIN com uma origem válida.'); }
  if (url.origin !== raw || !['http:', 'https:'].includes(url.protocol)) throw new Error('APP_ORIGIN deve conter somente protocolo, host e porta.');
  if (production && url.protocol !== 'https:') throw new Error('Produção exige APP_ORIGIN HTTPS.');
  if (!production && !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) throw new Error('Desenvolvimento exige origem local.');
  const secureCookies = url.protocol === 'https:';
  return { origin: url.origin, secureCookies, cookieName: secureCookies ? '__Host-excursion_session' : 'excursion_session' };
}
