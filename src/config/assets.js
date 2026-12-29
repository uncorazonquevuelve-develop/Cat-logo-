/**
 * Resuelve rutas de archivos dentro de `public/` para que funcionen tanto en
 * desarrollo local (`/`), dominio propio (`/`), como en GitHub Pages (`/Cat-logo-/`).
 */
export function resolvePublicUrl(resourcePath) {
  if (!resourcePath) return '';
  const value = String(resourcePath).trim();
  if (/^(https?:|data:|blob:)/i.test(value)) {
    return value;
  }

  let base = '/';
  try {
    if (import.meta && import.meta.env && import.meta.env.BASE_URL) {
      base = import.meta.env.BASE_URL;
    }
  } catch {
    base = '/';
  }

  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = value.replace(/^\/+/, '');
  return `${normalizedBase}${cleanPath}`;
}
