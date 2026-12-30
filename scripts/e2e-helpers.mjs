// Shared helpers for the Electron end-to-end scripts. They run better-sqlite3
// through the Electron binary (same ABI as the app) and share assertion,
// polling and failure-capture plumbing.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
export const ELECTRON_EXECUTABLE = require('electron');
export const DB_TIMEOUT_MS = 30_000;

// Runs inside the Electron binary in Node mode, so better-sqlite3 loads with
// the same ABI the app uses (the module is compiled for Electron).
export const DB_HELPER = String.raw`
const Database = require('better-sqlite3');
const [op, payloadJson] = process.argv.slice(1);
const payload = JSON.parse(payloadJson || '{}');
const db = new Database(payload.dbPath, { readonly: op === 'read' });
try {
  if (op === 'seed') {
    const now = new Date().toISOString();
    if (payload.folder) {
      db.prepare('INSERT OR REPLACE INTO folders (id, name, icon, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(payload.folder.id, payload.folder.name, payload.folder.icon, payload.folder.color, payload.folder.sortOrder, now);
    }
    const insertNote = db.prepare('INSERT OR REPLACE INTO notes (id, folder_id, title, content, preview, thumb, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const note of payload.notes || []) {
      insertNote.run(note.id, note.folderId ?? null, note.title, note.content, note.preview || '', note.thumb || '', 0, now, now);
    }
    const setSetting = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
    for (const [key, value] of Object.entries(payload.settings || {})) setSetting.run(key, String(value));
    for (const key of payload.deleteSettings || []) db.prepare('DELETE FROM settings WHERE key = ?').run(key);
    process.stdout.write(JSON.stringify({ ok: true }));
  } else if (op === 'read') {
    const note = db.prepare('SELECT id, folder_id, title, content, pinned, deleted_at, updated_at FROM notes WHERE id = ?').get(payload.noteId) || null;
    const draft = db.prepare('SELECT note_id FROM note_drafts WHERE note_id = ?').get(payload.noteId) || null;
    const legacyNote = payload.legacyNoteId
      ? (db.prepare('SELECT id, content, thumb FROM notes WHERE id = ?').get(payload.legacyNoteId) || null)
      : null;
    const bgImage = (db.prepare("SELECT value FROM settings WHERE key = 'bg_image'").get() || {}).value ?? null;
    const settings = {};
    for (const key of payload.settingKeys || []) {
      settings[key] = (db.prepare('SELECT value FROM settings WHERE key = ?').get(key) || {}).value ?? null;
    }
    process.stdout.write(JSON.stringify({ note, draft, legacyNote, bgImage, settings }));
  } else {
    throw new Error('Unknown db operation: ' + op);
  }
} finally {
  db.close();
}
`;

export function runDb(op, payload) {
  const result = spawnSync(ELECTRON_EXECUTABLE, ['-e', DB_HELPER, op, JSON.stringify(payload)], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    encoding: 'utf8',
    windowsHide: true,
    timeout: DB_TIMEOUT_MS,
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`DB helper (${op}) exited with ${result.status}:\n${result.stderr || result.stdout}`);
  }
  const lines = String(result.stdout).trim().split(/\r?\n/);
  return JSON.parse(lines[lines.length - 1]);
}

export function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Polls a synchronous or asynchronous predicate until it returns a truthy value. */
export async function pollUntil(check, { timeoutMs = DB_TIMEOUT_MS, intervalMs = 100, label = 'condition' } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    last = await check();
    if (last) return last;
    await delay(intervalMs);
  }
  throw new Error(`Timed out waiting for ${label}. Last value: ${JSON.stringify(last)}`);
}

// Renderer-only capture of the throwaway profile: the window shows the seeded
// E2E rows, never the user's notes. The file lands in the gitignored
// test-results/ folder and CI uploads it as an artifact when the job fails.
export async function captureFailureScreenshot(page, phase) {
  try {
    if (!page || page.isClosed()) return;
    const outDir = path.join(ROOT, 'test-results');
    fs.mkdirSync(outDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(outDir, `e2e-failure-${phase}-${stamp}.png`);
    await page.screenshot({ path: file });
    console.error(`Failure screenshot: ${file}`);
  } catch (captureError) {
    console.warn('Could not capture a failure screenshot:', captureError?.message ?? captureError);
  }
}
