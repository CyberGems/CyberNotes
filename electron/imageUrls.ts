export const IMAGE_SCHEME = 'cybernotes-image';
export const IMAGE_SCHEME_PREFIX = `${IMAGE_SCHEME}://images/`;

// Legacy stored references pointed at an absolute file:/// path inside the
// user's data folder. The tempered lookahead stops a match from running into
// a following URL with its own scheme (e.g. https://.../images/).
const FILE_IMAGE_RE = /file:\/\/\/(?:(?![a-z][a-z0-9+.-]*:\/\/)[^"'<>])*?\/images\/([A-Za-z0-9][A-Za-z0-9._-]*)/gi;
const SCHEME_IMAGE_RE = /cybernotes-image:\/\/images\/([A-Za-z0-9][A-Za-z0-9._-]*)/gi;
const IMAGE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,160}$/;

/**
 * Canonical attached-image reference shared by the database, the renderer and
 * the app: cybernotes-image://images/<name>. Attached files live in
 * userData/images and the main process serves them through a privileged local
 * scheme, so the renderer can load them from any origin (dev http:// or the
 * packaged file:// page). Legacy absolute file:///…/images/<name> references
 * are rewritten to this form by toImageSchemeUrls.
 */
export function toImageSchemeUrls(text: string): string {
  if (typeof text !== 'string' || !text.includes('/images/')) return text;
  return text.replace(FILE_IMAGE_RE, (_match, name: string) => `${IMAGE_SCHEME_PREFIX}${name}`);
}

/** True when the text still contains a legacy absolute file:/// image reference. */
export function hasLegacyImageUrls(text: string): boolean {
  if (typeof text !== 'string' || !text.includes('/images/')) return false;
  FILE_IMAGE_RE.lastIndex = 0;
  const found = FILE_IMAGE_RE.test(text);
  FILE_IMAGE_RE.lastIndex = 0;
  return found;
}

/** Converts canonical references to the portable images/<name> form used by JSON backups. */
export function toPortableImageRefs(text: string, onImage?: (name: string) => void): string {
  if (typeof text !== 'string' || !text.includes(`${IMAGE_SCHEME}:`)) return text;
  return text.replace(SCHEME_IMAGE_RE, (_match, name: string) => {
    onImage?.(name);
    return `images/${name}`;
  });
}

/**
 * Restores portable images/<name> references from a JSON backup to the URL
 * registered for that image name. Unknown names stay as portable refs.
 */
export function fromPortableImageRefs(text: string, imageUrls: Map<string, string>): string {
  if (typeof text !== 'string' || !text) return text;
  return text.replace(/(?<![\w/-])images\/([A-Za-z0-9][A-Za-z0-9._-]*)/g, (match, name: string) => imageUrls.get(name) || match);
}

/** Extracts the file name from a cybernotes-image://images/<name> URL. */
export function parseImageUrl(url: string): string | null {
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
