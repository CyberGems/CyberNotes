// Input validation for IPC handlers that receive renderer data. Keeping these
// rules pure makes them testable without booting Electron or SQLite.

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function boundedString(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.length <= max ? value : null;
}

export interface FolderInput {
  id: string;
  name: string;
  icon: string;
  color: string;
  sort_order: number;
  created_at: string;
}

/** Validates the full folder record used by folders:create/update. */
export function parseFolderInput(value: unknown): FolderInput | null {
  if (!isRecord(value)) return null;
  const id = boundedString(value.id, 100);
  const name = boundedString(value.name, 200);
  const icon = boundedString(value.icon, 100);
  const color = boundedString(value.color, 100);
  const createdAt = boundedString(value.created_at, 100);
  const sortOrder = value.sort_order;
  if (!id || !id.trim() || name === null || !name.trim() || icon === null || color === null || createdAt === null) return null;
  if (typeof sortOrder !== 'number' || !Number.isFinite(sortOrder)) return null;
  return { id, name, icon, color, sort_order: sortOrder, created_at: createdAt };
}

export interface StickyConfigPatch {
  color?: string;
  opacity?: number;
  pinned_top?: boolean;
  zoom?: number;
}

/** Validates a partial sticky-note configuration coming from the renderer. */
export function parseStickyConfigInput(value: unknown): StickyConfigPatch | null {
  if (!isRecord(value)) return null;
  const patch: StickyConfigPatch = {};
  if (value.color !== undefined) {
    if (typeof value.color !== 'string' || value.color.length > 40) return null;
    patch.color = value.color;
  }
  if (value.opacity !== undefined) {
    if (typeof value.opacity !== 'number' || !Number.isFinite(value.opacity)) return null;
    patch.opacity = value.opacity;
  }
  if (value.pinned_top !== undefined) {
    if (typeof value.pinned_top !== 'boolean') return null;
    patch.pinned_top = value.pinned_top;
  }
  if (value.zoom !== undefined) {
    if (typeof value.zoom !== 'number' || !Number.isFinite(value.zoom)) return null;
    patch.zoom = value.zoom;
  }
  return patch;
}

/**
 * Accepts the binary image shapes Electron IPC can deliver and rejects other
 * views (DataView, Int8Array, typed arrays with wider elements) that used to
 * pass through ArrayBuffer.isView.
 */
export function toImageBuffer(data: unknown): Buffer | null {
  if (data instanceof ArrayBuffer) return Buffer.from(new Uint8Array(data));
  if (data instanceof Uint8Array) return Buffer.from(data);
  if (ArrayBuffer.isView(data) && Object.prototype.toString.call(data) === '[object Uint8Array]') {
    return Buffer.from(data as Uint8Array);
  }
  return null;
}

/** Keeps note timestamps valid even when a renderer omits or corrupts them. */
export function normalizeNoteTimestamps(
  note: { created_at?: unknown; updated_at?: unknown },
  nowIso: string,
): { created_at: string; updated_at: string } {
  const valid = (value: unknown): value is string =>
    typeof value === 'string' && value.trim().length > 0 && value.length <= 100;
  const updatedAt = valid(note.updated_at) ? note.updated_at : nowIso;
  const createdAt = valid(note.created_at) ? note.created_at : updatedAt;
  return { created_at: createdAt, updated_at: updatedAt };
}
