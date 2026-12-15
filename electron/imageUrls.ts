export const IMAGE_SCHEME = 'cybernotes-image';
export const IMAGE_SCHEME_PREFIX = `${IMAGE_SCHEME}://images/`;

// El lookahead negativo impide que el match cruce hacia otra URL con esquema
// (p. ej. un https://.../images/ que aparezca después de un file:/// cualquiera).
const FILE_IMAGE_RE = /file:\/\/\/(?:(?![a-z][a-z0-9+.-]*:\/\/)[^"'<>])*?\/images\/([A-Za-z0-9][A-Za-z0-9._-]*)/gi;
const DISPLAY_IMAGE_RE = /cybernotes-image:\/\/images\/([A-Za-z0-9][A-Za-z0-9._-]*)/gi;
const IMAGE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,160}$/;

/**
 * En desarrollo el renderer se carga desde el servidor de Vite (http://) y
 * Chromium bloquea las imágenes `file:///` de la carpeta de datos. El main
 * entrega esas URLs como `cybernotes-image://images/<archivo>`, servido por
 * un protocolo propio. En la app empaquetada (origen file://) no se toca nada.
 */
export function toDisplayImageUrls(text: string, enabled: boolean): string {
  if (!enabled || typeof text !== 'string' || !text.includes('/images/')) return text;
  return text.replace(FILE_IMAGE_RE, (_match, name: string) => `${IMAGE_SCHEME_PREFIX}${name}`);
}

/** Inverso de toDisplayImageUrls: guarda siempre la URL file:/// en la base. */
export function toStoredImageUrls(text: string, imagesPath: string, enabled: boolean): string {
  if (!enabled || typeof text !== 'string' || !text.includes(`${IMAGE_SCHEME}:`)) return text;
  const base = imagesPath.replace(/\\/g, '/').replace(/\/+$/, '');
  return text.replace(DISPLAY_IMAGE_RE, (_match, name: string) => `file:///${base}/${name}`);
}

/** Extrae el nombre de archivo de una URL cybernotes-image://images/<archivo>. */
export function parseDisplayImageUrl(url: string): string | null {
  if (typeof url !== 'string') return null;
  const match = /^cybernotes-image:\/\/images\/([^/?#]+)$/i.exec(url);
  if (!match) return null;
  let name: string;
  try {
    name = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  return IMAGE_NAME_RE.test(name) ? name : null;
}
