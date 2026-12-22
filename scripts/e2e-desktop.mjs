// Desktop end-to-end check for CyberNotes.
//
// It launches Electron against a throwaway profile, drives the UI through
// Chromium, and verifies persisted results in SQLite. The toast phase also
// exercises Windows SendInput without activating the overlay beforehand.
//
// Determinism comes from seven phases:
//   1. Launch once so the app creates its schema and finishes onboarding.
//   2. Close it and seed real rows with the project's better-sqlite3 driver,
//      including attached images referenced by canonical and legacy URLs.
//   3. Relaunch, interact, and assert what was persisted and migrated.
//   4. Relaunch against an http:// renderer origin (like `npm run dev`) and
//      assert attached images still load there.
//   5. Relaunch, create a real JSON backup, mutate the note and background,
//      restore the backup and assert images, title and background come back.
//   6. Relaunch, preview the lock keys toast, check its gear navigation and
//      dismiss repeated appearances with native Windows mouse input.
//   7. Relaunch with a long tab title open and verify the hover marquee starts
//      and can be disabled from Settings.
//
// The profile is a temporary directory passed through
// CYBERNOTES_USER_DATA_DIR, so the user's real profile is never touched. It is
// removed at the end, including when the run fails. On failure the script
// leaves a renderer screenshot in the gitignored test-results/ folder (it only
// shows the seeded E2E rows) so CI can upload it as an artifact.
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import fs from 'node:fs';
import http from 'node:http';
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
const LEGACY_NOTE_ID = 'e2e-legacy-note';
const MARQUEE_NOTE_ID = 'e2e-marquee-note';
const MARQUEE_TITLE = 'A very long tab title that scrolls on hover so every word can be read';
const SEED_TITLE = 'E2E seeded note';
const EDITED_TITLE = 'E2E edited title';
const MUTATED_TITLE = 'E2E mutated after backup';
const MUTATED_BODY = 'Image removed after backup';
const BODY_MARKER = 'desktop e2e body marker';
const IMAGE_NAME = 'e2e-pic.png';
const LEGACY_IMAGE_NAME = 'e2e-legacy.png';
// 1x1 PNG; small enough to inline while still decoding in Chromium.
const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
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

function isMainWindowPage(page) {
  if (!page || page.isClosed()) return false;
  const url = page.url();
  if (!url || url === 'about:blank') return false;
  // Floating sticky notes share the renderer with a ?sticky= query; the tray
  // menu, the tray pin tip and the lock keys toast are separate documents.
  // None is the main window.
  if (/[?&]sticky=/.test(url)) return false;
  if (url.includes('tray-menu.html')) return false;
  if (url.includes('tray-pin-tip.html')) return false;
  if (url.includes('toast.html')) return false;
  return url.includes('index.html') || url.startsWith('http://') || url.startsWith('https://');
}

async function trayPinTipPage(app) {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const page = app.windows().find((candidate) => !candidate.isClosed() && candidate.url().includes('tray-pin-tip.html'));
    if (page) return page;
    await delay(100);
  }
  throw new Error('The tray pin tip window did not appear after onboarding');
}

async function waitForWindowClosed(app, urlPart) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (!app.windows().some((candidate) => !candidate.isClosed() && candidate.url().includes(urlPart))) return;
    await delay(100);
  }
  throw new Error(`The ${urlPart} window did not close`);
}

// The startup restore can open a sticky note window alongside the main one, so
// pick the main window by URL instead of assuming the first window is it.
async function mainWindowPage(app) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const page = app.windows().find(isMainWindowPage);
    if (page) return page;
    await delay(100);
  }
  throw new Error('The main window page did not appear');
}

async function launch(dataDir, extraEnv = {}) {
  const env = { ...process.env, CYBERNOTES_USER_DATA_DIR: dataDir, ...extraEnv };
  delete env.ELECTRON_RUN_AS_NODE;
  if (!extraEnv.VITE_DEV_SERVER_URL) delete env.VITE_DEV_SERVER_URL;
  const app = await electron.launch({ args: [ROOT], env });
  const page = await mainWindowPage(app);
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

// Polls an <img> until the browser has decoded it. naturalWidth stays 0 when
// the renderer is not allowed to load the resource, which is the regression
// this check guards against.
async function waitForImageLoaded(locator, label) {
  const deadline = Date.now() + 15_000;
  let last = null;
  while (Date.now() < deadline) {
    last = await locator.evaluate((img) => ({
      src: img.getAttribute('src') || '',
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
    })).catch(() => null);
    if (last && last.complete && last.naturalWidth > 0) return last;
    await delay(200);
  }
  throw new Error(`Image did not load (${label}). Last state: ${JSON.stringify(last)}`);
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
    // First-run tray pin tip: the standalone window opens automatically once
    // onboarding is done, offers "Don't show again" and persists the dismissal.
    const tipPage = await trayPinTipPage(app);
    await tipPage.locator('.tray-pin-card').waitFor({ state: 'visible', timeout: 15_000 });
    assert(
      await tipPage.locator('.tray-pin-check-input').isChecked(),
      'The automatic tray pin tip should start with "Don\'t show again" checked',
    );
    await tipPage.locator('.modal-action-btn.is-cancel').click();
    await waitForWindowClosed(app, 'tray-pin-tip.html');
    const pinTipState = runDb('read', {
      dbPath: path.join(dataDir, 'cybernotes.db'),
      settingKeys: ['has_seen_tray_pin_tip'],
    });
    assert(
      pinTipState.settings.has_seen_tray_pin_tip === 'true',
      `Expected has_seen_tray_pin_tip=true after dismissing the tray pin tip, got ${JSON.stringify(pinTipState.settings.has_seen_tray_pin_tip)}`,
    );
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
  const imagesDir = path.join(dataDir, 'images');
  fs.mkdirSync(imagesDir, { recursive: true });
  const png = Buffer.from(PNG_BASE64, 'base64');
  fs.writeFileSync(path.join(imagesDir, IMAGE_NAME), png);
  fs.writeFileSync(path.join(imagesDir, LEGACY_IMAGE_NAME), png);
  const legacyUrl = `file:///${path.join(imagesDir, LEGACY_IMAGE_NAME).replace(/\\/g, '/')}`;
  runDb('seed', {
    dbPath: path.join(dataDir, 'cybernotes.db'),
    folder: { id: FOLDER_ID, name: FOLDER_NAME, icon: 'folder', color: '#7c3aed', sortOrder: 99 },
    notes: [
      {
        id: NOTE_ID,
        folderId: FOLDER_ID,
        title: SEED_TITLE,
        // Image first, text last: the edit flow clicks the editor center and
        // presses Control+End, which must land in the text paragraph instead
        // of selecting the image node.
        content: `<p><img class="editor-image" src="cybernotes-image://images/${IMAGE_NAME}"></p><p>Seeded body</p>`,
        preview: 'Seeded body',
        thumb: `cybernotes-image://images/${IMAGE_NAME}`,
      },
      {
        id: LEGACY_NOTE_ID,
        folderId: FOLDER_ID,
        title: 'E2E legacy image note',
        content: `<p><img class="editor-image" src="${legacyUrl}"></p><p>Legacy image</p>`,
        preview: 'Legacy image',
        thumb: legacyUrl,
      },
    ],
    settings: {
      // Autosave makes the edit flow persist without a manual Ctrl+S.
      autosave_enabled: 'true',
      // Keep the app from asking what to do on close or hiding in the tray.
      close_choice_remembered: 'true',
      close_to_tray: 'false',
      minimize_to_tray: 'false',
      // Legacy absolute URL: the startup migration must rewrite it.
      bg_image: legacyUrl,
    },
    // Launch 1 already set the one-time migration flag; clear it so launch 2
    // exercises the upgrade path with the legacy rows seeded above.
    deleteSettings: ['image_scheme_migrated'],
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

    // The seeded legacy bg_image setting must be migrated and rendered.
    const backgroundImg = page.locator('.app-bg-layer img').first();
    await backgroundImg.waitFor({ state: 'attached', timeout: 15_000 });
    const backgroundState = await waitForImageLoaded(backgroundImg, 'migrated background image');
    assert(
      backgroundState.src.includes(`cybernotes-image://images/${LEGACY_IMAGE_NAME}`),
      `Expected the migrated background image to use the app scheme, got ${backgroundState.src}`,
    );

    // Click the seeded folder in the sidebar. Role + name covers both the
    // expanded sidebar (visible text) and the icon rail (aria-label).
    await page.getByRole('button', { name: new RegExp(`^${FOLDER_NAME}`) }).click();
    // The row wrapper and the NoteItem both carry data-note-id; target the
    // interactive element.
    const noteItem = page.locator(`.note-item[data-note-id="${NOTE_ID}"]`);
    await noteItem.waitFor({ state: 'visible', timeout: 15_000 });

    // Attached image thumbnail in the list must decode from the app scheme.
    const listThumb = noteItem.locator('img').first();
    await listThumb.waitFor({ state: 'attached', timeout: 15_000 });
    const thumbState = await waitForImageLoaded(listThumb, 'note list thumbnail');
    assert(
      thumbState.src.includes(`cybernotes-image://images/${IMAGE_NAME}`),
      `Expected the list thumbnail to use the app image scheme, got ${thumbState.src}`,
    );

    // Legacy note seeded with an absolute file:/// image URL: startup must
    // migrate it to the scheme and the attached image must still render.
    const legacyNoteItem = page.locator(`.note-item[data-note-id="${LEGACY_NOTE_ID}"]`);
    await legacyNoteItem.waitFor({ state: 'visible', timeout: 15_000 });
    await legacyNoteItem.click();
    const legacyEditorImage = page.locator('.ProseMirror img.editor-image').first();
    await legacyEditorImage.waitFor({ state: 'attached', timeout: 15_000 });
    const legacyImageState = await waitForImageLoaded(legacyEditorImage, 'migrated legacy note image');
    assert(
      legacyImageState.src.includes(`cybernotes-image://images/${LEGACY_IMAGE_NAME}`),
      `Expected the migrated legacy image to use the app scheme, got ${legacyImageState.src}`,
    );

    // Right click opens the app's own context menu; pin the note. Scope the
    // click to the menu: the title bar also carries a favorite toggle whose
    // accessible name contains the same words once a note is open.
    const noteMenu = () => page.locator('.glass-effect').filter({ has: page.getByRole('button', { name: 'Open note' }) });
    await noteItem.click({ button: 'right' });
    const pinAction = noteMenu().getByRole('button', { name: 'Add to favorites', exact: true });
    await pinAction.waitFor({ state: 'visible', timeout: 10_000 });
    await pinAction.click();
    await waitForNote(dataDir, note => note.pinned === 1, 'the pinned flag');

    // Open the note and edit the title and body with real keyboard input.
    await noteItem.click();
    const titleInput = page.locator('.title-input');
    await titleInput.waitFor({ state: 'visible', timeout: 15_000 });

    // The attached image inside the editor must decode too.
    const editorImage = page.locator('.ProseMirror img.editor-image').first();
    await editorImage.waitFor({ state: 'attached', timeout: 15_000 });
    const editorState = await waitForImageLoaded(editorImage, 'note editor image');
    assert(
      editorState.src.includes(`cybernotes-image://images/${IMAGE_NAME}`),
      `Expected the editor image to use the app image scheme, got ${editorState.src}`,
    );

    await titleInput.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.type(EDITED_TITLE);

    const editor = page.locator('.ProseMirror').first();
    await editor.waitFor({ state: 'visible', timeout: 15_000 });
    // Click the text paragraph (not the image node) and move to its end so the
    // typed marker never replaces the attached image.
    await editor.locator('p', { hasText: 'Seeded body' }).click();
    await page.keyboard.press('End');
    await page.keyboard.type(` ${BODY_MARKER}`);

    await waitForNote(
      dataDir,
      note => note.title === EDITED_TITLE && note.content.includes(BODY_MARKER),
      'the edited title and body',
    );

    // Move the note to the trash from the context menu, then restore it from
    // the Trash view. Both steps are asserted through deleted_at in SQLite.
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
  const dbPath = path.join(dataDir, 'cybernotes.db');
  const { note, draft, legacyNote, bgImage } = runDb('read', { dbPath, noteId: NOTE_ID, legacyNoteId: LEGACY_NOTE_ID });
  assert(note, `Note ${NOTE_ID} disappeared from the database`);
  assert(note.pinned === 1, `Expected pinned=1 after the context menu action, got ${note.pinned}`);
  assert(note.title === EDITED_TITLE, `Expected title ${JSON.stringify(EDITED_TITLE)}, got ${JSON.stringify(note.title)}`);
  assert(note.content.includes(BODY_MARKER), `Expected the body to contain ${JSON.stringify(BODY_MARKER)}, got ${JSON.stringify(note.content)}`);
  assert(note.content.includes(`cybernotes-image://images/${IMAGE_NAME}`), `Expected the canonical image reference to survive edits, got ${JSON.stringify(note.content)}`);
  assert(note.deleted_at === null, `Expected the restored note to have deleted_at NULL, got ${JSON.stringify(note.deleted_at)}`);
  assert(draft === null, `Autosave should have cleared the note draft, found ${JSON.stringify(draft)}`);

  // Legacy file:/// references were migrated to the app scheme in place.
  assert(legacyNote, `Legacy note ${LEGACY_NOTE_ID} disappeared from the database`);
  assert(!legacyNote.content.includes('file:///'), `Legacy note content still holds a file URL: ${JSON.stringify(legacyNote.content)}`);
  assert(legacyNote.content.includes(`cybernotes-image://images/${LEGACY_IMAGE_NAME}`), `Legacy note content was not migrated: ${JSON.stringify(legacyNote.content)}`);
  assert(legacyNote.thumb === `cybernotes-image://images/${LEGACY_IMAGE_NAME}`, `Legacy thumb was not migrated: ${JSON.stringify(legacyNote.thumb)}`);
  assert(bgImage === `cybernotes-image://images/${LEGACY_IMAGE_NAME}`, `bg_image was not migrated: ${JSON.stringify(bgImage)}`);

  // A safety copy of the database must exist before rows are rewritten.
  const backupsDir = path.join(dataDir, 'migration-backups');
  const backups = fs.existsSync(backupsDir) ? fs.readdirSync(backupsDir).filter(name => name.endsWith('.db')) : [];
  assert(backups.length >= 1, `Expected a safety database copy in ${backupsDir}`);
}

const STATIC_MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
};

// Serves the built renderer over http://127.0.0.1 so the app can be launched
// with the same http origin `npm run dev` uses, without starting Vite.
function startStaticRendererServer() {
  const distDir = path.resolve(ROOT, 'dist');
  const server = http.createServer((req, res) => {
    try {
      const requestPath = decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname);
      const relative = requestPath === '/' ? 'index.html' : requestPath.replace(/^\/+/, '');
      const filePath = path.resolve(distDir, relative);
      if (filePath !== path.join(distDir, 'index.html') && !filePath.startsWith(distDir + path.sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': STATIC_MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(filePath).pipe(res);
    } catch {
      res.writeHead(500);
      res.end('Error');
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({ server, url: `http://127.0.0.1:${address.port}` });
    });
  });
}

// Launch 3: http:// renderer origin (dev-like). Attached images must load
// through the app scheme even though the page is not served from file://.
async function verifyDevOriginImages(dataDir) {
  const { server, url } = await startStaticRendererServer();
  const { app, page } = await launch(dataDir, { VITE_DEV_SERVER_URL: url });
  try {
    await page.locator('.sidebar-glass').waitFor({ state: 'visible', timeout: 30_000 });
    await configureWindow(app);
    assert(page.url().startsWith(url), `Expected the dev renderer URL ${url}, got ${page.url()}`);

    const backgroundImg = page.locator('.app-bg-layer img').first();
    await backgroundImg.waitFor({ state: 'attached', timeout: 15_000 });
    const backgroundState = await waitForImageLoaded(backgroundImg, 'dev origin background image');
    assert(
      backgroundState.src.includes(`cybernotes-image://images/${LEGACY_IMAGE_NAME}`),
      `Expected the dev background image to use the app image scheme, got ${backgroundState.src}`,
    );

    await page.getByRole('button', { name: new RegExp(`^${FOLDER_NAME}`) }).click();
    const noteItem = page.locator(`.note-item[data-note-id="${NOTE_ID}"]`);
    await noteItem.waitFor({ state: 'visible', timeout: 15_000 });

    const listThumb = noteItem.locator('img').first();
    await listThumb.waitFor({ state: 'attached', timeout: 15_000 });
    const thumbState = await waitForImageLoaded(listThumb, 'dev origin note list thumbnail');
    assert(
      thumbState.src.includes(`cybernotes-image://images/${IMAGE_NAME}`),
      `Expected the dev list thumbnail to use the app image scheme, got ${thumbState.src}`,
    );

    await noteItem.click();
    const editorImage = page.locator('.ProseMirror img.editor-image').first();
    await editorImage.waitFor({ state: 'attached', timeout: 15_000 });
    const editorState = await waitForImageLoaded(editorImage, 'dev origin note editor image');
    assert(
      editorState.src.includes(`cybernotes-image://images/${IMAGE_NAME}`),
      `Expected the dev editor image to use the app image scheme, got ${editorState.src}`,
    );
  } catch (error) {
    await captureFailureScreenshot(page, 'dev-origin');
    throw error;
  } finally {
    await app.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

// Launch 4: real backup -> mutate -> restore cycle. The backup must embed the
// attached images and the background image, and restoring it must bring the
// deleted files and the edited note back.
async function verifyBackupRestoreCycle(dataDir) {
  const dbPath = path.join(dataDir, 'cybernotes.db');
  const imagesDir = path.join(dataDir, 'images');
  const { app, page } = await launch(dataDir);
  try {
    await page.locator('.sidebar-glass').waitFor({ state: 'visible', timeout: 30_000 });
    await configureWindow(app);

    await page.getByRole('button', { name: new RegExp(`^${FOLDER_NAME}`) }).click();
    const noteItem = page.locator(`.note-item[data-note-id="${NOTE_ID}"]`);
    await noteItem.waitFor({ state: 'visible', timeout: 15_000 });
    await noteItem.click();
    const titleInput = page.locator('.title-input');
    await titleInput.waitFor({ state: 'visible', timeout: 15_000 });

    // Create a real backup through the same preload API the UI uses.
    const backup = await page.evaluate(() => window.cyberNotesAPI.backupNow());
    assert(backup && backup.ok === true && typeof backup.file === 'string', `backup:now failed: ${JSON.stringify(backup)}`);
    assert(backup.file.endsWith('.json'), `Expected a unified JSON backup, got ${backup.file}`);

    // The file on disk must carry portable references and the embedded images.
    const backupPath = path.join(dataDir, 'backups', backup.file);
    assert(fs.existsSync(backupPath), `Backup file was not written at ${backupPath}`);
    const payload = JSON.parse(fs.readFileSync(backupPath, 'utf-8'));
    assert(payload.version === 2, `Expected backup version 2, got ${payload.version}`);
    assert(
      payload.settings && payload.settings.bg_image === `images/${LEGACY_IMAGE_NAME}`,
      `Expected portable bg_image in the backup, got ${JSON.stringify(payload.settings)}`,
    );
    assert(
      payload.images && payload.images[LEGACY_IMAGE_NAME] && payload.images[IMAGE_NAME],
      `Expected both attached images embedded in the backup, got keys ${Object.keys(payload.images || {})}`,
    );
    const backedUpNote = payload.notes.find(note => note.id === NOTE_ID);
    assert(
      backedUpNote && backedUpNote.title === EDITED_TITLE && backedUpNote.content.includes(`images/${IMAGE_NAME}`),
      `Expected the backed-up note to hold the edited title and portable image ref, got ${JSON.stringify(backedUpNote)}`,
    );

    // Mutate the note (removing the image from its content), clear the
    // background image and delete both files from disk.
    await titleInput.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.type(MUTATED_TITLE);
    const editor = page.locator('.ProseMirror').first();
    await editor.waitFor({ state: 'visible', timeout: 15_000 });
    await editor.locator('p', { hasText: 'Seeded body' }).click();
    await page.keyboard.press('Control+A');
    await page.keyboard.type(MUTATED_BODY);
    await waitForNote(
      dataDir,
      note => note.title === MUTATED_TITLE && note.content.includes(MUTATED_BODY) && !note.content.includes(IMAGE_NAME),
      'the post-backup note mutation',
    );

    const cleared = await page.evaluate(() => window.cyberNotesAPI.setSetting('bg_image', ''));
    assert(cleared === true, `Could not clear bg_image: ${JSON.stringify(cleared)}`);
    fs.rmSync(path.join(imagesDir, IMAGE_NAME), { force: true });
    fs.rmSync(path.join(imagesDir, LEGACY_IMAGE_NAME), { force: true });
    const mutatedDb = runDb('read', { dbPath, noteId: NOTE_ID, legacyNoteId: LEGACY_NOTE_ID });
    assert(mutatedDb.bgImage === '', `Expected bg_image to be cleared, got ${JSON.stringify(mutatedDb.bgImage)}`);

    await page.reload();
    await page.locator('.sidebar-glass').waitFor({ state: 'visible', timeout: 30_000 });
    assert(
      await page.locator('.app-bg-layer img').count() === 0,
      'Expected the cleared background image to be gone after reload',
    );

    // Restore the backup created before the mutation, then reload the renderer
    // (the Settings dialog does the same after a successful restore).
    const restored = await page.evaluate((entry) => window.cyberNotesAPI.restoreBackup(entry), backup.file);
    assert(restored && restored.ok === true, `backup:restore failed: ${JSON.stringify(restored)}`);
    await page.reload();
    await page.locator('.sidebar-glass').waitFor({ state: 'visible', timeout: 30_000 });
    await configureWindow(app);

    // Background image must be re-materialized and decode again.
    const backgroundImg = page.locator('.app-bg-layer img').first();
    await backgroundImg.waitFor({ state: 'attached', timeout: 15_000 });
    const backgroundState = await waitForImageLoaded(backgroundImg, 'restored background image');
    assert(
      backgroundState.src.includes(`cybernotes-image://images/${LEGACY_IMAGE_NAME}`),
      `Expected the restored background image to use the app image scheme, got ${backgroundState.src}`,
    );

    // The restored note must keep its pre-mutation title and attached image.
    await page.getByRole('button', { name: new RegExp(`^${FOLDER_NAME}`) }).click();
    await noteItem.waitFor({ state: 'visible', timeout: 15_000 });
    await noteItem.click();
    const restoredTitleInput = page.locator('.title-input');
    await restoredTitleInput.waitFor({ state: 'visible', timeout: 15_000 });
    const restoredTitle = await restoredTitleInput.inputValue();
    assert(restoredTitle === EDITED_TITLE, `Expected restored title ${JSON.stringify(EDITED_TITLE)}, got ${JSON.stringify(restoredTitle)}`);
    const editorImage = page.locator('.ProseMirror img.editor-image').first();
    await editorImage.waitFor({ state: 'attached', timeout: 15_000 });
    const editorState = await waitForImageLoaded(editorImage, 'restored note editor image');
    assert(
      editorState.src.includes(`cybernotes-image://images/${IMAGE_NAME}`),
      `Expected the restored editor image to use the app image scheme, got ${editorState.src}`,
    );
  } catch (error) {
    await captureFailureScreenshot(page, 'backup-restore');
    throw error;
  } finally {
    await app.close();
  }

  // Closed-database checks: the backup content replaced the mutation and the
  // deleted image files were materialized again from the embedded map.
  const { note, bgImage } = runDb('read', { dbPath, noteId: NOTE_ID, legacyNoteId: LEGACY_NOTE_ID });
  assert(note, `Note ${NOTE_ID} disappeared after restore`);
  assert(note.title === EDITED_TITLE, `Expected restored title ${JSON.stringify(EDITED_TITLE)}, got ${JSON.stringify(note.title)}`);
  assert(note.content.includes(`cybernotes-image://images/${IMAGE_NAME}`), `Expected restored content to reference the image, got ${JSON.stringify(note.content)}`);
  assert(bgImage === `cybernotes-image://images/${LEGACY_IMAGE_NAME}`, `Expected restored bg_image to use the app scheme, got ${JSON.stringify(bgImage)}`);
  for (const name of [IMAGE_NAME, LEGACY_IMAGE_NAME]) {
    assert(fs.existsSync(path.join(imagesDir, name)), `Expected restore to re-materialize ${name} in ${imagesDir}`);
  }
}

async function waitForToastPage(app) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const toastPage = app.windows().find(candidate => !candidate.isClosed() && candidate.url().includes('toast.html'));
    if (toastPage) return toastPage;
    await delay(100);
  }
  throw new Error('The lock keys toast window did not appear');
}

function windowsMouse(action, values = {}) {
  const args = ['-NoProfile', '-NonInteractive', '-File', path.join(ROOT, 'scripts', 'windows-native-mouse.ps1'), '-Action', action];
  for (const [key, value] of Object.entries(values)) args.push(`-${key}`, String(value));
  const result = spawnSync('pwsh.exe', args, { encoding: 'utf8', windowsHide: true, timeout: 15_000 });
  if (result.error || result.status !== 0) {
    throw new Error(`Native mouse helper failed (PowerShell 7 and an unlocked Windows desktop are required): ${result.error?.message || result.stderr || result.stdout}`);
  }
  return JSON.parse(result.stdout.trim());
}

async function startForegroundSentinel() {
  const child = spawn('pwsh.exe', ['-NoProfile', '-NonInteractive', '-File', path.join(ROOT, 'scripts', 'windows-native-mouse.ps1'), '-Action', 'sentinel'], { windowsHide: true });
  let diagnostic = '';
  child.stderr.on('data', chunk => { diagnostic = (diagnostic + chunk).slice(-4000); });
  child.on('error', error => { diagnostic = error.message; });
  child.stdin.on('error', error => { diagnostic = error.message; });
  const exited = new Promise(resolve => child.once('exit', resolve));
  const reader = createInterface({ input: child.stdout });
  const lines = reader[Symbol.asyncIterator]();
  const reply = async () => {
    let timer;
    try {
      const line = await Promise.race([
        lines.next(),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`Foreground sentinel timed out: ${diagnostic}`)), 15_000); }),
      ]);
      assert(!line.done, `Foreground sentinel exited: ${diagnostic}`);
      const message = JSON.parse(line.value);
      assert(!message.error, `Native Windows input failed: ${message.error}`);
      return message;
    } finally { clearTimeout(timer); }
  };
  try {
    const info = await reply();
    const request = async (action, values = {}) => {
      child.stdin.write(`${JSON.stringify({ action, ...values })}\n`);
      return reply();
    };
    return {
      ...info,
      request,
      async focus() {
        const state = await request('focus');
        assert(state.foreground === info.handle, 'Expected the separate sentinel process in the foreground');
      },
      async close() {
        child.stdin.end('close\n');
        let timer;
        try {
          const code = await Promise.race([exited, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Foreground sentinel did not exit')), 5000); })]);
          assert(code === 0, `Foreground sentinel failed during cleanup: ${diagnostic}`);
        } finally {
          clearTimeout(timer);
          if (child.exitCode === null) child.kill();
          reader.close();
        }
      },
    };
  } catch (error) {
    child.kill();
    reader.close();
    throw error;
  }
}

async function verifyNativeToastClicks(app, page, toastPage) {
  assert(process.platform === 'win32', 'Native toast regression requires Windows');
  const main = await app.evaluate(({ BrowserWindow }, url) => {
    const win = BrowserWindow.getAllWindows().find(candidate => candidate.webContents.getURL() === url);
    if (!win) throw new Error('Main test window not found');
    const handle = win.getNativeWindowHandle();
    return { id: win.id, handle: Number(handle.length === 8 ? handle.readBigUInt64LE() : handle.readUInt32LE()), process: process.pid };
  }, page.url());
  const originalCursor = windowsMouse('snapshot');
  const sentinel = await startForegroundSentinel();
  let failure = null;
  try {
    assert(sentinel.process !== main.process, 'Foreground sentinel must run outside the Electron process');
    await toastPage.evaluate(() => {
      window.__nativeToastEvents = [];
      for (const type of ['mousedown', 'mouseup', 'click']) {
        document.addEventListener(type, event => {
          window.__nativeToastEvents.push({ type, trusted: event.isTrusted });
        }, true);
      }
    });
    // No locator.click(), hover(), bringToFront() or native activation of the
    // toast: the OS must deliver the first mouse-down to an inactive overlay.
    for (const [index, selector] of ['#title', '#title', '#settingsBtn'].entries()) {
      await sentinel.focus();
      await toastPage.evaluate(() => { window.__nativeToastEvents = []; });
      await page.evaluate(async () => {
        await window.cyberNotesAPI.previewLockKeyToast('caps', true);
      });
      await toastPage.locator('#card.is-visible').waitFor({ state: 'visible', timeout: 10_000 });
      const rect = await toastPage.locator(selector).boundingBox();
      assert(rect, `Missing native click target ${selector}`);
      const target = await app.evaluate(({ BrowserWindow, screen }, local) => {
        const win = BrowserWindow.getAllWindows().find(candidate => candidate.webContents.getURL().includes('toast.html'));
        if (!win) throw new Error('Toast test window not found');
        const handle = win.getNativeWindowHandle();
        const bounds = win.getContentBounds();
        const zoom = win.webContents.getZoomFactor();
        const point = screen.dipToScreenPoint({ x: Math.round(bounds.x + local.x * zoom), y: Math.round(bounds.y + local.y * zoom) });
        return { TargetWindow: Number(handle.length === 8 ? handle.readBigUInt64LE() : handle.readUInt32LE()), TargetProcess: process.pid, X: point.x, Y: point.y };
      }, { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
      await sentinel.request('move', target);
      await toastPage.locator('#card.is-hovered').waitFor({ state: 'visible', timeout: 5_000 });
      const input = await sentinel.request('click', { ...target, ForegroundWindow: sentinel.handle });
      assert(input.sent === 2, 'Expected Windows to accept both native mouse inputs');
      const hidden = await (async () => {
        const deadline = Date.now() + 5_000;
        while (Date.now() < deadline) {
          const visible = await app.evaluate(({ BrowserWindow }) => {
            const win = BrowserWindow.getAllWindows().find(candidate => candidate.webContents.getURL().includes('toast.html'));
            return !!win && win.isVisible();
          });
          if (!visible) return true;
          await delay(50);
        }
        return false;
      })();
      const events = await toastPage.evaluate(() => window.__nativeToastEvents);
      assert(hidden, `Native toast click ${index + 1} (${selector}) did not dismiss the inactive toast; events=${JSON.stringify(events)}`);
      assert(
        ['mousedown', 'mouseup', 'click'].every(type => events.some(event => event.type === type && event.trusted)),
        `Expected trusted DOM events from Windows input, got ${JSON.stringify(events)}`,
      );
      if (selector === '#settingsBtn') {
        await page.locator('[data-setting-id="caps-lock-toast"].settings-target-highlight').waitFor({ state: 'visible', timeout: 10_000 });
        assert((await page.locator('.settings-nav-btn.active').textContent()) === 'Lock keys', 'Native gear click should open the Lock keys settings');
      }
      console.log(`Native toast click ${index + 1}/3 passed: ${selector}, separate foreground process preserved until mouse-down`);
    }
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    const cleanupErrors = [];
    try { await sentinel.close(); } catch (error) { cleanupErrors.push(error); }
    try {
      windowsMouse('move', { TargetWindow: main.handle, TargetProcess: main.process, X: originalCursor.x, Y: originalCursor.y });
    } catch (error) { cleanupErrors.push(error); }
    if (cleanupErrors.length) {
      if (!failure) throw new AggregateError(cleanupErrors, 'Native input cleanup failed');
      console.warn('Cleanup after native input failure:', cleanupErrors);
    }
  }
}

async function verifyNativeToastOnly(dataDir) {
  const { app, page } = await launch(dataDir);
  try {
    await page.locator('.sidebar-glass').waitFor({ state: 'visible', timeout: 30_000 });
    await configureWindow(app);
    await page.evaluate(async () => {
      await window.cyberNotesAPI.setSetting('caps_lock_toast_duration_ms', '0');
      await window.cyberNotesAPI.previewLockKeyToast('caps', true);
    });
    const toastPage = await waitForToastPage(app);
    await toastPage.locator('#card.is-visible').waitFor({ state: 'visible', timeout: 10_000 });
    await verifyNativeToastClicks(app, page, toastPage);
  } catch (error) {
    await captureFailureScreenshot(page, 'native-toast');
    throw error;
  } finally {
    await app.close();
  }
}

// Launch 5: lock keys toast overlay. Settings > Lock keys exposes the toast card,
// previewing shows the overlay window, and the gear button on the toast reopens
// Settings > Lock keys focused on the toast card.
async function verifyLockToast(dataDir) {
  const dbPath = path.join(dataDir, 'cybernotes.db');
  const { app, page } = await launch(dataDir);
  try {
    await page.locator('.sidebar-glass').waitFor({ state: 'visible', timeout: 30_000 });
    await configureWindow(app);

    // settings:set normalizes toast values (canonical key order, clamped opacity).
    const normalized = await page.evaluate(async () => {
      await window.cyberNotesAPI.setSetting('caps_lock_toast_keys', 'scroll, caps, scroll');
      await window.cyberNotesAPI.setSetting('caps_lock_toast_opacity', '999');
      await window.cyberNotesAPI.setSetting('caps_lock_toast_hide_fullscreen', 'nonsense');
      return window.cyberNotesAPI.getSettings([
        'caps_lock_toast_keys',
        'caps_lock_toast_opacity',
        'caps_lock_toast_hide_fullscreen',
      ]);
    });
    assert(
      normalized.caps_lock_toast_keys === '["caps","scroll"]',
      `Expected canonical toast keys, got ${JSON.stringify(normalized.caps_lock_toast_keys)}`,
    );
    assert(
      normalized.caps_lock_toast_opacity === '100',
      `Expected clamped toast opacity, got ${JSON.stringify(normalized.caps_lock_toast_opacity)}`,
    );
    assert(
      normalized.caps_lock_toast_hide_fullscreen === 'true',
      `Expected fullscreen toast preference to fall back to true, got ${JSON.stringify(normalized.caps_lock_toast_hide_fullscreen)}`,
    );
    // Restore defaults and keep the preview on screen long enough to click it.
    await page.evaluate(async () => {
      await window.cyberNotesAPI.setSetting('caps_lock_toast_keys', '["caps","num","scroll"]');
      await window.cyberNotesAPI.setSetting('caps_lock_toast_opacity', '80');
      await window.cyberNotesAPI.setSetting('caps_lock_toast_duration_ms', '10000');
    });

    // Open Settings from the title bar and switch to the Lock keys tab.
    await page.getByRole('button', { name: 'General settings (Ctrl+,)' }).click();
    const lockKeysNav = page.locator('.settings-nav-btn', { hasText: 'Lock keys' });
    await lockKeysNav.waitFor({ state: 'visible', timeout: 10_000 });
    await lockKeysNav.click();
    const toastCard = page.locator('[data-setting-id="caps-lock-toast"]');
    await toastCard.waitFor({ state: 'visible', timeout: 10_000 });
    assert(
      await toastCard.locator('.settings-anchor-cell').count() === 8,
      'Expected the 3×3 anchor grid with 8 predefined anchors',
    );
    assert(
      await toastCard.locator('.settings-anchor-cell.is-active').count() === 1,
      'Expected exactly one active toast anchor',
    );
    const anchorTarget = toastCard.locator('.settings-anchor-target');
    await anchorTarget.waitFor({ state: 'visible', timeout: 10_000 });
    assert(
      (await anchorTarget.textContent() || '').startsWith('Editing: '),
      `Expected the settings card to name the target monitor, got ${JSON.stringify(await anchorTarget.textContent())}`,
    );

    // Choosing a corner saves it for the target monitor only.
    await toastCard.locator('.settings-anchor-cell[aria-label="Bottom left"]').click();
    await toastCard.locator('.settings-anchor-cell.is-active[aria-label="Bottom left"]').waitFor({ state: 'visible', timeout: 10_000 });
    const anchorMapRaw = await page.evaluate(() => window.cyberNotesAPI.getSetting('caps_lock_toast_anchors'));
    const anchorMap = JSON.parse(anchorMapRaw || '{}');
    assert(
      Object.values(anchorMap).includes('bottom-left'),
      `Expected the target monitor anchor to persist, got ${JSON.stringify(anchorMap)}`,
    );
    // Selecting an anchor previews the toast at the new location right away.
    let anchorPreviewVisible = false;
    const anchorPreviewDeadline = Date.now() + 3000;
    while (Date.now() < anchorPreviewDeadline) {
      const visible = await app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows().find(candidate => !candidate.isDestroyed() && candidate.webContents.getURL().includes('toast.html'));
        return !!win && win.isVisible();
      });
      if (visible) { anchorPreviewVisible = true; break; }
      await delay(50);
    }
    assert(anchorPreviewVisible, 'Expected selecting a toast anchor to preview the toast at the new location');

    // Changing the target monitor also previews the toast at its new position.
    const toastWindowVisibleState = async () => app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find(candidate => !candidate.isDestroyed() && candidate.webContents.getURL().includes('toast.html'));
      return !!win && win.isVisible();
    });
    const waitForToastWindowState = async (expected) => {
      const deadline = Date.now() + 4000;
      while (Date.now() < deadline) {
        if (await toastWindowVisibleState() === expected) return true;
        await delay(50);
      }
      return false;
    };
    assert(
      await waitForToastWindowState(false),
      'Expected the anchor preview to hide before changing the toast monitor',
    );
    const monitorTrigger = toastCard.locator('button[role="combobox"][aria-label^="Monitor"]');
    await monitorTrigger.click();
    await page.locator('[role="option"]', { hasText: 'Primary monitor' }).click();
    assert(
      await waitForToastWindowState(true),
      'Expected changing the toast monitor to preview the toast on the new monitor',
    );
    await page.evaluate(() => window.cyberNotesAPI.setSetting('caps_lock_toast_monitor', 'cursor'));

    // The sound card has a master toggle that hides its controls when muted.
    const soundCard = page.locator('[data-setting-id="lock-keys-sound"]');
    await soundCard.waitFor({ state: 'visible', timeout: 10_000 });
    assert(
      await soundCard.locator('.settings-option-row').count() === 3,
      'Expected the sound card to show its toggle plus preset and scope rows',
    );
    await soundCard.locator('label.settings-option-row').first().click();
    await soundCard.locator('.settings-option-row').nth(1).waitFor({ state: 'detached', timeout: 5_000 });
    assert(
      await soundCard.locator('.settings-option-row').count() === 1,
      'Expected the sound controls to hide when the sound is disabled',
    );
    await soundCard.locator('label.settings-option-row').first().click();
    await soundCard.locator('.settings-option-row').nth(2).waitFor({ state: 'visible', timeout: 5_000 });
    assert(
      await page.evaluate(() => window.cyberNotesAPI.getSetting('caps_lock_sound_enabled')) === 'true',
      'Expected re-enabling the sound to persist',
    );

    // Preview the toast from the card button.
    await toastCard.locator('.settings-lock-toast-preview').click();
    const toastPage = await waitForToastPage(app);
    await toastPage.locator('#card.is-visible').waitFor({ state: 'visible', timeout: 10_000 });
    const toastTitle = await toastPage.locator('#title').textContent();
    const toastState = await toastPage.locator('#statePill').textContent();
    assert(toastTitle === 'Caps Lock', `Expected the toast title Caps Lock, got ${JSON.stringify(toastTitle)}`);
    assert(toastState === 'On', `Expected the toast state On, got ${JSON.stringify(toastState)}`);
    const toastWindowVisible = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find(candidate => !candidate.isDestroyed() && candidate.webContents.getURL().includes('toast.html'));
      return !!win && win.isVisible();
    });
    assert(toastWindowVisible, 'Expected the lock key toast window to be visible');
    const toastStoleFocus = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find(candidate => !candidate.isDestroyed() && candidate.webContents.getURL().includes('toast.html'));
      return !!win && win.isFocused();
    });
    assert(!toastStoleFocus, 'Expected showing the toast to preserve the foreground window focus');


    // Close Settings, then use the gear button on the toast to come back to the
    // toast card in the Lock keys tab.
    await page.keyboard.press('Escape');
    await page.locator('.settings-content').waitFor({ state: 'detached', timeout: 10_000 });
    await toastPage.locator('#settingsBtn').click();
    const highlighted = page.locator('[data-setting-id="caps-lock-toast"].settings-target-highlight');
    await highlighted.waitFor({ state: 'visible', timeout: 10_000 });
    assert(
      await page.locator('.settings-content').isVisible(),
      'Expected the gear button to open Settings',
    );
    assert(
      (await page.locator('.settings-nav-btn.active').textContent()) === 'Lock keys',
      'Expected the gear button to open the Lock keys tab',
    );
    const toastHidden = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find(candidate => !candidate.isDestroyed() && candidate.webContents.getURL().includes('toast.html'));
      return !win || !win.isVisible();
    });
    assert(toastHidden, 'Expected the toast window to hide after opening Settings');

    // Persistent duration: the toast stays on screen until its close button is
    // pressed, and the settings persist the 0 duration.
    await page.evaluate(async () => {
      await window.cyberNotesAPI.setSetting('caps_lock_toast_duration_ms', '0');
    });
    await page.locator('.settings-lock-toast-preview').click();
    await toastPage.locator('#card.is-visible').waitFor({ state: 'visible', timeout: 10_000 });
    assert(await toastPage.locator('#closeBtn').isVisible(), 'Expected the close button on a persistent toast');
    await delay(2800);
    assert(await toastPage.locator('#card.is-visible').isVisible(), 'Expected the persistent toast to stay visible');
    await toastPage.locator('#closeBtn').click();
    const persistentToastHidden = await (async () => {
      const deadline = Date.now() + 10_000;
      while (Date.now() < deadline) {
        const hidden = await app.evaluate(({ BrowserWindow }) => {
          const win = BrowserWindow.getAllWindows().find(candidate => !candidate.isDestroyed() && candidate.webContents.getURL().includes('toast.html'));
          return !win || !win.isVisible();
        });
        if (hidden) return true;
        await delay(100);
      }
      return false;
    })();
    assert(persistentToastHidden, 'Expected the close button to dismiss the persistent toast');

    // Timed toasts reveal the close button on hover so they can be dismissed
    // before their duration elapses.
    await page.mouse.move(600, 40);
    await toastPage.mouse.move(2, 2);
    await page.evaluate(async () => {
      await window.cyberNotesAPI.setSetting('caps_lock_toast_duration_ms', '5000');
      await window.cyberNotesAPI.previewLockKeyToast('caps', true);
    });
    await toastPage.locator('#card.is-visible').waitFor({ state: 'visible', timeout: 10_000 });
    let timedCloseStyle = { opacity: '', pointerEvents: '' };
    const timedCloseDeadline = Date.now() + 2_000;
    while (Date.now() < timedCloseDeadline) {
      timedCloseStyle = await toastPage.locator('#closeBtn').evaluate((el) => {
        const style = getComputedStyle(el);
        return { opacity: style.opacity, pointerEvents: style.pointerEvents };
      });
      if (timedCloseStyle.opacity === '0' && timedCloseStyle.pointerEvents === 'none') break;
      await delay(50);
    }
    assert(
      timedCloseStyle.opacity === '0' && timedCloseStyle.pointerEvents === 'none',
      `Expected the close button to stay hidden until hover on a timed toast, got ${JSON.stringify(timedCloseStyle)}`,
    );
    await toastPage.locator('#card').hover();
    await toastPage.waitForFunction(() => {
      const btn = document.getElementById('closeBtn');
      if (!btn) return false;
      const style = getComputedStyle(btn);
      return style.opacity === '1' && style.pointerEvents === 'auto';
    }, null, { timeout: 5_000 });
    await toastPage.locator('#closeBtn').click();
    const timedToastHidden = await (async () => {
      const deadline = Date.now() + 10_000;
      while (Date.now() < deadline) {
        const hidden = await app.evaluate(({ BrowserWindow }) => {
          const win = BrowserWindow.getAllWindows().find(candidate => !candidate.isDestroyed() && candidate.webContents.getURL().includes('toast.html'));
          return !win || !win.isVisible();
        });
        if (hidden) return true;
        await delay(100);
      }
      return false;
    })();
    assert(timedToastHidden, 'Expected the close button to dismiss a timed toast');

    // Hovering pauses a timed toast and leaving resumes only the remaining time.
    await page.mouse.move(600, 40);
    await toastPage.mouse.move(2, 2);
    await page.evaluate(async () => {
      await window.cyberNotesAPI.setSetting('caps_lock_toast_duration_ms', '4000');
      await window.cyberNotesAPI.previewLockKeyToast('caps', true);
    });
    await toastPage.locator('#card.is-visible').waitFor({ state: 'visible', timeout: 10_000 });
    await delay(2500);
    await toastPage.locator('#card').hover();
    await delay(2200);
    assert(
      await toastPage.locator('#card.is-visible').isVisible(),
      'Expected the timed toast to stay visible while hovered past its duration',
    );
    await toastPage.mouse.move(2, 2);
    const resumeStart = Date.now();
    let hoverResumeHidden = false;
    while (Date.now() - resumeStart < 3000) {
      const hidden = await app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows().find(candidate => !candidate.isDestroyed() && candidate.webContents.getURL().includes('toast.html'));
        return !win || !win.isVisible();
      });
      if (hidden) { hoverResumeHidden = true; break; }
      await delay(50);
    }
    assert(hoverResumeHidden, 'Expected the timed toast to hide after leaving with the remaining time');

    // CDP clicks do not exercise Windows WM_MOUSEACTIVATE. Check the native
    // activation policy too: focusable:false lets Chromium eat the mouse-down
    // of a real desktop click, even though locator.click() still passes.
    const toastAcceptsNativeActivation = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find(candidate => !candidate.isDestroyed() && candidate.webContents.getURL().includes('toast.html'));
      return !!win && win.isFocusable();
    });
    assert(toastAcceptsNativeActivation, 'Expected the toast to accept native click activation');

    // Clicking the toast body dismisses it, including persistent toasts.
    await page.evaluate(async () => {
      await window.cyberNotesAPI.setSetting('caps_lock_toast_duration_ms', '0');
      await window.cyberNotesAPI.previewLockKeyToast('num', true);
    });
    await toastPage.locator('#card.is-visible').waitFor({ state: 'visible', timeout: 10_000 });
    await toastPage.locator('#card').hover();
    await toastPage.locator('#title').click();
    const clickDismissHidden = await (async () => {
      const deadline = Date.now() + 10_000;
      while (Date.now() < deadline) {
        const hidden = await app.evaluate(({ BrowserWindow }) => {
          const win = BrowserWindow.getAllWindows().find(candidate => !candidate.isDestroyed() && candidate.webContents.getURL().includes('toast.html'));
          return !win || !win.isVisible();
        });
        if (hidden) return true;
        await delay(100);
      }
      return false;
    })();
    assert(clickDismissHidden, 'Expected clicking the toast body to dismiss it');
    // A second appearance after a body-click dismissal must stay dismissable.
    await page.evaluate(async () => {
      await window.cyberNotesAPI.previewLockKeyToast('scroll', true);
    });
    await toastPage.locator('#card.is-visible').waitFor({ state: 'visible', timeout: 10_000 });
    await toastPage.locator('#card').hover();
    await toastPage.locator('#title').click();
    const secondClickDismissHidden = await (async () => {
      const deadline = Date.now() + 10_000;
      while (Date.now() < deadline) {
        const hidden = await app.evaluate(({ BrowserWindow }) => {
          const win = BrowserWindow.getAllWindows().find(candidate => !candidate.isDestroyed() && candidate.webContents.getURL().includes('toast.html'));
          return !win || !win.isVisible();
        });
        if (hidden) return true;
        await delay(100);
      }
      return false;
    })();
    assert(secondClickDismissHidden, 'Expected clicking the toast body to dismiss it on a later appearance');
    // Insert preview renders its own glyph and localized title.
    await page.evaluate(async () => {
      await window.cyberNotesAPI.previewLockKeyToast('insert', true);
    });
    await toastPage.locator('#card.is-visible').waitFor({ state: 'visible', timeout: 10_000 });
    assert(
      (await toastPage.locator('#title').textContent()) === 'Insert',
      `Expected the toast title Insert, got ${JSON.stringify(await toastPage.locator('#title').textContent())}`,
    );
    assert(
      (await toastPage.locator('#iconGlyph').textContent()) === 'INS',
      `Expected the INS glyph, got ${JSON.stringify(await toastPage.locator('#iconGlyph').textContent())}`,
    );
    await toastPage.locator('#closeBtn').click();
    await page.evaluate(async () => {
      await window.cyberNotesAPI.setSetting('caps_lock_toast_duration_ms', '0');
    });
    await page.keyboard.press('Escape');
    await page.locator('.settings-content').waitFor({ state: 'detached', timeout: 10_000 });

    // Clicking the INS badge in the editor injects a real Insert press, so the
    // watcher must raise the toast with the INS glyph.
    const insBadge = page.locator('.kb-badge', { hasText: 'INS' });
    if (await insBadge.count() === 0) {
      await page.locator('.note-item').first().click();
    }
    await insBadge.first().waitFor({ state: 'visible', timeout: 10_000 });
    await page.evaluate(async () => {
      await window.cyberNotesAPI.setSetting('caps_lock_toast_keys', '["caps","num","scroll","insert"]');
    });
    await insBadge.first().click();
    await toastPage.locator('#card.is-visible').waitFor({ state: 'visible', timeout: 10_000 });
    assert(
      (await toastPage.locator('#title').textContent()) === 'Insert',
      `Expected the INS badge click to show the Insert toast, got ${JSON.stringify(await toastPage.locator('#title').textContent())}`,
    );
    assert(
      (await toastPage.locator('#iconGlyph').textContent()) === 'INS',
      `Expected the INS glyph after clicking the badge, got ${JSON.stringify(await toastPage.locator('#iconGlyph').textContent())}`,
    );
    await toastPage.locator('#closeBtn').click();
    await page.evaluate(async () => {
      await window.cyberNotesAPI.setSetting('caps_lock_toast_keys', '["caps","num","scroll"]');
    });
    await verifyNativeToastClicks(app, page, toastPage);
  } catch (error) {
    await captureFailureScreenshot(page, 'lock-toast');
    throw error;
  } finally {
    await app.close();
  }

  // Closed-database checks: the normalized toast settings were persisted.
  const { settings } = runDb('read', {
    dbPath,
    noteId: NOTE_ID,
    settingKeys: ['caps_lock_toast_keys', 'caps_lock_toast_opacity', 'caps_lock_toast_duration_ms', 'caps_lock_toast_hide_fullscreen', 'caps_lock_toast_anchors'],
  });
  assert(settings.caps_lock_toast_keys === '["caps","num","scroll"]', `Expected persisted toast keys, got ${JSON.stringify(settings.caps_lock_toast_keys)}`);
  assert(settings.caps_lock_toast_opacity === '80', `Expected persisted toast opacity, got ${JSON.stringify(settings.caps_lock_toast_opacity)}`);
  assert(settings.caps_lock_toast_duration_ms === '0', `Expected persisted persistent toast duration, got ${JSON.stringify(settings.caps_lock_toast_duration_ms)}`);
  assert(settings.caps_lock_toast_hide_fullscreen === 'true', `Expected persisted fullscreen toast preference, got ${JSON.stringify(settings.caps_lock_toast_hide_fullscreen)}`);
  assert(
    Object.values(JSON.parse(settings.caps_lock_toast_anchors || '{}')).includes('bottom-left'),
    `Expected persisted per-monitor toast anchor, got ${JSON.stringify(settings.caps_lock_toast_anchors)}`,
  );
}

// Launch 6: long tab titles scroll on hover while the setting is on, and stop
// scrolling once it is turned off from Settings > Appearance.
async function verifyTabMarquee(dataDir) {
  const dbPath = path.join(dataDir, 'cybernotes.db');
  runDb('seed', {
    dbPath,
    notes: [{
      id: MARQUEE_NOTE_ID,
      title: MARQUEE_TITLE,
      content: '<p>Marquee body</p>',
      preview: 'Marquee body',
      thumb: '',
    }],
    settings: {
      remember_last_note: 'true',
      open_note_ids: MARQUEE_NOTE_ID,
      last_note_id: MARQUEE_NOTE_ID,
      tabs_width_mode: 'normal',
      tabs_marquee_enabled: 'true',
      autosave_enabled: 'true',
      close_to_tray: 'false',
      minimize_to_tray: 'false',
    },
  });
  const { app, page } = await launch(dataDir);
  try {
    await page.locator('.sidebar-glass').waitFor({ state: 'visible', timeout: 30_000 });
    await configureWindow(app);
    const tab = page.locator(`.editor-tab[data-note-id="${MARQUEE_NOTE_ID}"]`);
    await tab.waitFor({ state: 'visible', timeout: 15_000 });
    // The title must actually overflow its tab, otherwise no marquee can start.
    const overflow = await tab.locator('.editor-tab-title').evaluate((container) => {
      const span = container.querySelector('.editor-tab-title-text');
      return span ? span.scrollWidth - container.clientWidth : 0;
    });
    assert(overflow > 2, `Expected the long tab title to overflow its tab, got ${overflow}px`);
    await tab.hover();
    await page.waitForFunction((id) => {
      const tabEl = document.querySelector(`.editor-tab[data-note-id="${id}"]`);
      const title = tabEl?.querySelector('.editor-tab-title');
      const span = tabEl?.querySelector('.editor-tab-title-text');
      return !!title?.classList.contains('has-marquee') && !!span?.classList.contains('is-marquee');
    }, MARQUEE_NOTE_ID, { timeout: 5_000 });

    // Turning the setting off from Settings > Appearance stops the marquee.
    await page.getByRole('button', { name: 'General settings (Ctrl+,)' }).click();
    const appearanceNav = page.locator('.settings-nav-btn', { hasText: 'Appearance' });
    await appearanceNav.waitFor({ state: 'visible', timeout: 10_000 });
    await appearanceNav.click();
    const marqueeRow = page.locator('label.settings-option-row', { hasText: 'Tab title scroll' });
    await marqueeRow.waitFor({ state: 'visible', timeout: 10_000 });
    await marqueeRow.click();
    await page.keyboard.press('Escape');
    await page.locator('.settings-content').waitFor({ state: 'detached', timeout: 10_000 });
    assert(
      await page.evaluate(() => window.cyberNotesAPI.getSetting('tabs_marquee_enabled')) === 'false',
      'Expected turning off the tab title scroll setting to persist',
    );
    await page.mouse.move(10, 400);
    await tab.hover();
    await delay(300);
    const marqueeClasses = await tab.evaluate((tabEl) => ({
      title: tabEl.querySelector('.editor-tab-title')?.classList.contains('has-marquee') ?? false,
      text: tabEl.querySelector('.editor-tab-title-text')?.classList.contains('is-marquee') ?? false,
    }));
    assert(
      !marqueeClasses.title && !marqueeClasses.text,
      `Expected no marquee when the setting is off, got ${JSON.stringify(marqueeClasses)}`,
    );
  } catch (error) {
    await captureFailureScreenshot(page, 'tab-marquee');
    throw error;
  } finally {
    await app.close();
  }
  // Leave the throwaway profile tidy for any later inspection.
  runDb('seed', {
    dbPath,
    notes: [],
    settings: {
      tabs_marquee_enabled: 'true',
      remember_last_note: 'false',
      open_note_ids: '',
      last_note_id: '',
    },
  });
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
    console.log('1/7 first launch: schema + onboarding');
    await createProfile(dataDir);
    console.log('2/7 seeding real rows with better-sqlite3');
    seedRows(dataDir);
    // Run just the native regression when iterating locally. CI runs every
    // phase, including the same native checks, without this argument.
    if (process.argv.includes('--native-toast-only')) {
      await verifyNativeToastOnly(dataDir);
      console.log('E2E PASS: native Windows toast input');
      return;
    }
    console.log('3/7 relaunch: images, migration, pin, edit, trash, restore and verify persistence');
    await exerciseFlow(dataDir);
    console.log('4/7 relaunch on an http renderer origin: attached images still load');
    await verifyDevOriginImages(dataDir);
    console.log('5/7 relaunch: create backup, mutate note and background, restore and verify');
    await verifyBackupRestoreCycle(dataDir);
    console.log('6/7 relaunch: preview the lock keys toast and open Settings from its gear button');
    await verifyLockToast(dataDir);
    console.log('7/7 relaunch: long tab title marquee on hover and its settings toggle');
    await verifyTabMarquee(dataDir);
    console.log('E2E PASS: attached images load in both origins, legacy URLs migrated, pin/edit/trash/restore persisted, backup/restore round-trips images and background, the lock keys toast previews and opens its settings card, and the tab title marquee follows its setting');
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
