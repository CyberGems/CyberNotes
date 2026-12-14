// Desktop end-to-end check for CyberNotes.
//
// It launches the real Electron app against a throwaway profile, drives a
// critical flow with real input events (click, right click, keyboard) and
// verifies the result in the SQLite database, not only in the DOM.
//
// Determinism comes from three phases:
//   1. Launch once so the app creates its schema and finishes onboarding.
//   2. Close it and seed real rows with the project's better-sqlite3 driver.
//   3. Relaunch, interact, and assert what was persisted.
//
// The profile is a temporary directory passed through
// CYBERNOTES_USER_DATA_DIR, so the user's real profile is never touched. It is
// removed at the end, including when the run fails. On failure the script
// leaves a renderer screenshot in the gitignored test-results/ folder (it only
// shows the seeded E2E rows) so CI can upload it as an artifact.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { _electron as electron } from '@playwright/test';

const ROOT = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const ELECTRON_EXECUTABLE = require('electron');

const FOLDER_ID = 'e2e-folder';
const FOLDER_NAME = 'E2E Folder';
const NOTE_ID = 'e2e-note-1';
const SEED_TITLE = 'E2E seeded note';
const EDITED_TITLE = 'E2E edited title';
const BODY_MARKER = 'desktop e2e body marker';
const DB_TIMEOUT_MS = 30_000;

// Runs inside the Electron binary in Node mode, so better-sqlite3 loads with
// the same ABI the app uses (the module is compiled for Electron).
const DB_HELPER = String.raw`
const Database = require('better-sqlite3');
const [op, payloadJson] = process.argv.slice(1);
const payload = JSON.parse(payloadJson || '{}');
const db = new Database(payload.dbPath, { readonly: op === 'read' });
try {
  if (op === 'seed') {
    const now = new Date().toISOString();
    db.prepare('INSERT OR REPLACE INTO folders (id, name, icon, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(payload.folder.id, payload.folder.name, payload.folder.icon, payload.folder.color, payload.folder.sortOrder, now);
    db.prepare('INSERT OR REPLACE INTO notes (id, folder_id, title, content, preview, thumb, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(payload.note.id, payload.note.folderId, payload.note.title, payload.note.content, payload.note.preview, '', 0, now, now);
    const setSetting = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
    for (const [key, value] of Object.entries(payload.settings || {})) setSetting.run(key, String(value));
    process.stdout.write(JSON.stringify({ ok: true }));
  } else if (op === 'read') {
    const note = db.prepare('SELECT id, folder_id, title, content, pinned, deleted_at, updated_at FROM notes WHERE id = ?').get(payload.noteId) || null;
    const draft = db.prepare('SELECT note_id FROM note_drafts WHERE note_id = ?').get(payload.noteId) || null;
    process.stdout.write(JSON.stringify({ note, draft }));
  } else {
    throw new Error('Unknown db operation: ' + op);
  }
} finally {
  db.close();
}
`;

function runDb(op, payload) {
  const result = spawnSync(ELECTRON_EXECUTABLE, ['-e', DB_HELPER, op, JSON.stringify(payload)], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    encoding: 'utf8',
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`DB helper (${op}) exited with ${result.status}:\n${result.stderr || result.stdout}`);
  }
  const lines = String(result.stdout).trim().split(/\r?\n/);
  return JSON.parse(lines[lines.length - 1]);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// Renderer-only capture of the throwaway profile: the window shows the seeded
// E2E rows, never the user's notes. The file lands in the gitignored
// test-results/ folder and CI uploads it as an artifact when the job fails.
async function captureFailureScreenshot(page, phase) {
  try {
    if (!page || page.isClosed()) return;
    const outDir = path.join(ROOT, 'test-results');
    fs.mkdirSync(outDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(outDir, `e2e-failure-${phase}-${stamp}.png`);
    await page.screenshot({ path: file });
    console.error(`Failure screenshot: ${file}`);
  } catch (captureError) {
    console.warn('Could not capture a failure screenshot:', captureError);
  }
}

async function launch(dataDir) {
  const env = { ...process.env, CYBERNOTES_USER_DATA_DIR: dataDir };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ args: [ROOT], env });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  return { app, page };
}

// The layout switches to the icon rail on narrow windows, and CI screens are
// smaller than a developer's. A fixed content size keeps the run deterministic.
async function configureWindow(app, width = 1280, height = 800) {
  await app.evaluate(({ BrowserWindow }, dims) => {
    const win = BrowserWindow.getAllWindows().find(candidate => !candidate.isDestroyed());
    if (!win) return;
    win.setContentSize(dims.width, dims.height);
    win.center();
    win.show();
  }, { width, height });
}

// Launch 1: let the app create the schema and finish onboarding through the UI.
async function createProfile(dataDir) {
  const { app, page } = await launch(dataDir);
  try {
    await page.locator('.onboarding-overlay').waitFor({ state: 'visible', timeout: 30_000 });
    await page.locator('.onboarding-languages button', { hasText: 'English' }).click();
    await page.locator('.onboarding-themes button').first().click();
    await page.locator('.modal-action-btn.is-save').click();
    await page.locator('.onboarding-overlay').waitFor({ state: 'detached', timeout: 30_000 });
    await page.locator('.sidebar-glass').waitFor({ state: 'visible', timeout: 30_000 });
  } catch (error) {
    await captureFailureScreenshot(page, 'onboarding');
    throw error;
  } finally {
    await app.close();
  }
  const dbPath = path.join(dataDir, 'cybernotes.db');
  assert(fs.existsSync(dbPath), `The app did not create its database at ${dbPath}`);
}

function seedRows(dataDir) {
  runDb('seed', {
    dbPath: path.join(dataDir, 'cybernotes.db'),
    folder: { id: FOLDER_ID, name: FOLDER_NAME, icon: 'folder', color: '#7c3aed', sortOrder: 99 },
    note: {
      id: NOTE_ID,
      folderId: FOLDER_ID,
      title: SEED_TITLE,
      content: '<p>Seeded body</p>',
      preview: 'Seeded body',
    },
    settings: {
      // Autosave makes the edit flow persist without a manual Ctrl+S.
      autosave_enabled: 'true',
      // Keep the app from asking what to do on close or hiding in the tray.
      close_choice_remembered: 'true',
      close_to_tray: 'false',
      minimize_to_tray: 'false',
    },
  });
}

async function waitForNote(dataDir, predicate, label) {
  const dbPath = path.join(dataDir, 'cybernotes.db');
  const deadline = Date.now() + DB_TIMEOUT_MS;
  let last = null;
  while (Date.now() < deadline) {
    const { note } = runDb('read', { dbPath, noteId: NOTE_ID });
    last = note;
    if (note && predicate(note)) return note;
    await delay(500);
  }
  throw new Error(`Timed out waiting for ${label} to reach SQLite. Last row: ${JSON.stringify(last)}`);
}

// Launch 2: real interactions, then DB assertions.
async function exerciseFlow(dataDir) {
  const { app, page } = await launch(dataDir);
  try {
    await page.locator('.sidebar-glass').waitFor({ state: 'visible', timeout: 30_000 });
    await configureWindow(app);

    // Click the seeded folder in the sidebar. Role + name covers both the
    // expanded sidebar (visible text) and the icon rail (aria-label).
    await page.getByRole('button', { name: new RegExp(`^${FOLDER_NAME}`) }).click();
    // The row wrapper and the NoteItem both carry data-note-id; target the
    // interactive element.
    const noteItem = page.locator(`.note-item[data-note-id="${NOTE_ID}"]`);
    await noteItem.waitFor({ state: 'visible', timeout: 15_000 });

    // Right click opens the app's own context menu; pin the note.
    await noteItem.click({ button: 'right' });
    const pinAction = page.getByRole('button', { name: 'Add to favorites' });
    await pinAction.waitFor({ state: 'visible', timeout: 10_000 });
    await pinAction.click();
    await waitForNote(dataDir, note => note.pinned === 1, 'the pinned flag');

    // Open the note and edit the title and body with real keyboard input.
    await noteItem.click();
    const titleInput = page.locator('.title-input');
    await titleInput.waitFor({ state: 'visible', timeout: 15_000 });
    await titleInput.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.type(EDITED_TITLE);

    const editor = page.locator('.ProseMirror').first();
    await editor.waitFor({ state: 'visible', timeout: 15_000 });
    await editor.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type(` ${BODY_MARKER}`);

    await waitForNote(
      dataDir,
      note => note.title === EDITED_TITLE && note.content.includes(BODY_MARKER),
      'the edited title and body',
    );

    // Move the note to the trash from the context menu, then restore it from
    // the Trash view. Both steps are asserted through deleted_at in SQLite.
    const noteMenu = () => page.locator('.glass-effect').filter({ has: page.getByRole('button', { name: 'Open note' }) });
    await noteItem.click({ button: 'right' });
    await noteMenu().getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('button', { name: 'Move to trash', exact: true }).click();
    await waitForNote(dataDir, note => note.deleted_at !== null, 'the trashed note');

    await page.locator('.sidebar-glass').getByRole('button', { name: /^Trash/ }).click();
    await noteItem.waitFor({ state: 'visible', timeout: 15_000 });
    await noteItem.click({ button: 'right' });
    await noteMenu().getByRole('button', { name: 'Restore note', exact: true }).click();
    await waitForNote(dataDir, note => note.deleted_at === null, 'the restored note');
  } catch (error) {
    await captureFailureScreenshot(page, 'flow');
    throw error;
  } finally {
    await app.close();
  }

  // Final check on the closed database: the effect survives the app.
  const { note, draft } = runDb('read', { dbPath: path.join(dataDir, 'cybernotes.db'), noteId: NOTE_ID });
  assert(note, `Note ${NOTE_ID} disappeared from the database`);
  assert(note.pinned === 1, `Expected pinned=1 after the context menu action, got ${note.pinned}`);
  assert(note.title === EDITED_TITLE, `Expected title ${JSON.stringify(EDITED_TITLE)}, got ${JSON.stringify(note.title)}`);
  assert(note.content.includes(BODY_MARKER), `Expected the body to contain ${JSON.stringify(BODY_MARKER)}, got ${JSON.stringify(note.content)}`);
  assert(note.deleted_at === null, `Expected the restored note to have deleted_at NULL, got ${JSON.stringify(note.deleted_at)}`);
  assert(draft === null, `Autosave should have cleared the note draft, found ${JSON.stringify(draft)}`);
}

async function main() {
  const entry = path.join(ROOT, 'dist-electron', 'main.js');
  if (!fs.existsSync(entry)) {
    throw new Error(`Missing build output ${entry}. Run "npm run build" first.`);
  }

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cybernotes-e2e-'));
  console.log(`E2E profile: ${dataDir}`);
  let failure = null;
  try {
    console.log('1/3 first launch: schema + onboarding');
    await createProfile(dataDir);
    console.log('2/3 seeding real rows with better-sqlite3');
    seedRows(dataDir);
    console.log('3/3 relaunch: pin, edit, trash, restore and verify persistence');
    await exerciseFlow(dataDir);
    console.log('E2E PASS: pin, edit, trash and restore were persisted to SQLite');
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    try {
      fs.rmSync(dataDir, { recursive: true, force: true });
    } catch (cleanupError) {
      if (!failure) throw cleanupError;
      console.warn('Could not remove the E2E profile:', cleanupError);
    }
  }
}

main().catch(error => {
  console.error('E2E FAIL:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
