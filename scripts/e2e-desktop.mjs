// Desktop end-to-end check for CyberNotes.
//
// It launches Electron against a throwaway profile, drives the UI through
// Chromium, and verifies persisted results in SQLite. The toast phase also
// exercises Windows SendInput without activating the overlay beforehand.
//
// Determinism comes from nine phases:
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
//   8. Relaunch and check the tray pin tip layout matrix across six languages
//      and three themes, plus animation sync and alignment.
//   9. Relaunch and check the tray and in-app More menu Help flyout layout
//      matrices across six languages and three themes, keeping every label
//      unclipped.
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

// The preview cycles through keys and can restart its entrance animation; a
// failed wait should report what the toast renderer and window were doing
// instead of only the Playwright timeout.
async function waitForToastCard(toastPage, app, label, timeout = 10_000) {
  try {
    await toastPage.locator('#card.is-visible').waitFor({ state: 'visible', timeout });
  } catch (error) {
    const renderer = await toastPage.evaluate(() => ({
      cardClass: document.getElementById('card')?.className ?? null,
      title: document.getElementById('title')?.textContent ?? null,
      state: document.getElementById('statePill')?.textContent ?? null,
      animations: document.documentElement.dataset.animations ?? null,
    })).catch((stateError) => ({ error: stateError.message }));
    const native = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((candidate) => !candidate.isDestroyed() && candidate.webContents.getURL().includes('toast.html'));
      return win ? { visible: win.isVisible(), bounds: win.getBounds() } : null;
    }).catch((winError) => ({ error: winError.message }));
    throw new Error(`${label}: toast card did not become visible: ${JSON.stringify({ renderer, native, cause: error.message })}`);
  }
}

// Windows can drop the first setIgnoreMouseEvents(false) call in the same tick
// as showInactive(), so main repeats it 80 ms after showing the toast. The
// entrance animation also moves the card for 220 ms. Native clicks need both
// to finish before reading the target rect or checking hit-testing.
async function waitForToastSettled(toastPage, app, label) {
  await waitForToastCard(toastPage, app, label);
  await toastPage.waitForFunction(() => {
    const card = document.getElementById('card');
    if (!card) return false;
    const transform = getComputedStyle(card).transform;
    const matrix = new DOMMatrixReadOnly(transform === 'none' ? undefined : transform);
    return Math.abs(matrix.a - 1) < 0.001 && Math.abs(matrix.d - 1) < 0.001 && Math.abs(matrix.e) < 0.001 && Math.abs(matrix.f) < 0.001;
  }, null, { timeout: 2_000 });
  await delay(100);
}

async function mainNativeWindow(app, page) {
  return app.evaluate(({ BrowserWindow }, url) => {
    const win = BrowserWindow.getAllWindows().find(candidate => candidate.webContents.getURL() === url);
    if (!win) throw new Error('Main test window not found');
    const handle = win.getNativeWindowHandle();
    return { id: win.id, handle: Number(handle.length === 8 ? handle.readBigUInt64LE() : handle.readUInt32LE()), process: process.pid };
  }, page.url());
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
  const main = await mainNativeWindow(app, page);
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
    const focusSentinel = async () => {
      for (let attempt = 0; ; attempt++) {
        try {
          await sentinel.focus();
          return;
        } catch (error) {
          // The shared desktop can move the pointer or briefly cover the
          // fixture; no click was sent, so refocusing is safe.
          if (attempt >= 2 || !/not over the expected|Native click did not focus the test-owned foreground sentinel/.test(error.message)) throw error;
          await delay(80);
        }
      }
    };
    for (const [index, selector] of ['#title', '#title', '#settingsBtn'].entries()) {
      await focusSentinel();
      await toastPage.evaluate(() => { window.__nativeToastEvents = []; });
      await page.evaluate(async () => {
        await window.cyberNotesAPI.previewLockKeyToast('caps', true);
      });
      await waitForToastSettled(toastPage, app, 'native toast click');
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
      let input = null;
      for (let attempt = 0; ; attempt++) {
        await sentinel.request('move', target);
        await toastPage.locator('#card.is-hovered').waitFor({ state: 'visible', timeout: 5_000 });
        try {
          input = await sentinel.request('click', { ...target, ForegroundWindow: sentinel.handle });
          break;
        } catch (error) {
          // Windows can drop the first hit-test toggle issued in the same tick
          // as showInactive(), and another desktop pointer move can land before
          // the check. Click() validates before sending input, so re-aiming is
          // safe as long as the toast is still on screen.
          const cursorFailure = /not over the expected/.test(error.message);
          if (attempt >= 2 || !cursorFailure) {
            if (cursorFailure) {
              const windows = await app.evaluate(({ BrowserWindow, screen }) => BrowserWindow.getAllWindows().map(win => {
                const handle = win.getNativeWindowHandle();
                return {
                  id: win.id,
                  url: win.webContents.getURL().split('/').pop(),
                  handle: handle.length === 8 ? Number(handle.readBigUInt64LE()) : Number(handle.readUInt32LE()),
                  visible: win.isVisible(),
                  bounds: win.getContentBounds(),
                };
              }).concat([{ cursor: screen.getCursorScreenPoint() }])).catch(() => null);
              throw new Error(`${error.message} [target=${JSON.stringify(target)} windows=${JSON.stringify(windows)}]`);
            }
            throw error;
          }
          await delay(80);
        }
      }
      assert(input.sent === 3, 'Expected Windows to accept the mouse move and both native mouse inputs');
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
    await waitForToastCard(toastPage, app, 'native toast preview');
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
  let parkedCursor = null;
  try {
    await page.locator('.sidebar-glass').waitFor({ state: 'visible', timeout: 30_000 });
    await configureWindow(app);
    // The toast pauses its countdown while the real OS pointer is over the
    // card, so an idle cursor resting on the anchor area can hold a preview
    // open indefinitely. Park it in the middle of its current display (same
    // display, so "cursor monitor" still resolves to the same screen) and
    // restore it when the checks finish.
    if (process.platform === 'win32') {
      const main = await mainNativeWindow(app, page);
      const saved = windowsMouse('snapshot');
      parkedCursor = { main, saved };
      const safePoint = await app.evaluate(({ screen }) => {
        const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
        return screen.dipToScreenPoint({
          x: Math.round(display.workArea.x + display.workArea.width / 2),
          y: Math.round(display.workArea.y + display.workArea.height / 2),
        });
      });
      windowsMouse('move', { TargetWindow: main.handle, TargetProcess: main.process, X: safePoint.x, Y: safePoint.y });
    }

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
    await soundCard.locator('button.settings-option-row').first().click();
    await soundCard.locator('.settings-option-row').nth(1).waitFor({ state: 'detached', timeout: 5_000 });
    assert(
      await soundCard.locator('.settings-option-row').count() === 1,
      'Expected the sound controls to hide when the sound is disabled',
    );
    await soundCard.locator('button.settings-option-row').first().click();
    await soundCard.locator('.settings-option-row').nth(2).waitFor({ state: 'visible', timeout: 5_000 });
    assert(
      await page.evaluate(() => window.cyberNotesAPI.getSetting('caps_lock_sound_enabled')) === 'true',
      'Expected re-enabling the sound to persist',
    );

    // Preview the toast from the card button.
    await toastCard.locator('.settings-lock-toast-preview').click();
    const toastPage = await waitForToastPage(app);
    await waitForToastCard(toastPage, app, 'initial preview');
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
    await waitForToastCard(toastPage, app, 'persistent preview');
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
    await waitForToastCard(toastPage, app, 'timed preview');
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
    await waitForToastCard(toastPage, app, 'hover preview');
    await delay(2500);
    await toastPage.locator('#card').hover();
    await toastPage.locator('#card.is-hovered').waitFor({ state: 'visible', timeout: 2_000 });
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
    await waitForToastCard(toastPage, app, 'body click preview');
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
    await waitForToastCard(toastPage, app, 'second body click preview');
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
    await waitForToastCard(toastPage, app, 'insert preview');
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
    await waitForToastCard(toastPage, app, 'INS badge toast');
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
    if (parkedCursor) {
      try {
        windowsMouse('move', {
          TargetWindow: parkedCursor.main.handle,
          TargetProcess: parkedCursor.main.process,
          X: parkedCursor.saved.x,
          Y: parkedCursor.saved.y,
        });
      } catch (error) {
        console.warn('Could not restore the cursor after lock toast checks:', error.message);
      }
    }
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
    const marqueeRow = page.locator('button.settings-option-row', { hasText: 'Tab title scroll' });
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

// Phase 8: standalone tray pin tip layout matrix (all shipped languages x all
// three suite themes) plus deterministic animation sync and alignment checks.
async function verifyTrayPinTipLayoutAndAnimation(dataDir, shotsDir = null) {
  const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'languages.json'), 'utf8'));
  const locales = Object.keys(registry.languages);
  const themes = ['cyber-dark', 'graphite', 'light'];
  if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });

  const { app, page } = await launch(dataDir);
  let tipPage = null;
  try {
    await page.locator('.sidebar-glass').waitFor({ state: 'visible', timeout: 30_000 });
    await page.evaluate(() => window.cyberNotesAPI.showTrayPinTip());
    tipPage = await trayPinTipPage(app);
    await tipPage.locator('.tray-pin-card').waitFor({ state: 'visible', timeout: 15_000 });

    for (const theme of themes) {
      for (const lang of locales) {
        await page.evaluate(
          ({ nextLang, nextTheme }) => Promise.all([
            window.cyberNotesAPI.setSetting('theme', nextTheme),
            window.cyberNotesAPI.setSetting('language', nextLang),
          ]),
          { nextLang: lang, nextTheme: theme },
        );

        const deadline = Date.now() + 10_000;
        let state = null;
        while (Date.now() < deadline) {
          state = await tipPage.evaluate(() => {
            const card = document.querySelector('.tray-pin-card');
            if (!card) return null;
            const rect = card.getBoundingClientRect();
            return {
              lang: document.documentElement.lang,
              theme: document.documentElement.dataset.theme,
              cardHeight: rect.height,
              innerHeight: window.innerHeight,
            };
          });
          if (
            state
            && state.lang === lang
            && state.theme === theme
            && state.innerHeight >= Math.ceil(state.cardHeight) + 18
          ) {
            break;
          }
          await delay(80);
        }
        assert(
          state && state.lang === lang && state.theme === theme,
          `Tray pin tip did not apply theme=${theme} lang=${lang}; last state: ${JSON.stringify(state)}`,
        );
        // Let the window settle after ResizeObserver adjusts its height.
        await delay(120);

        const layout = await tipPage.evaluate(() => {
          const card = document.querySelector('.tray-pin-card');
          const icon = document.querySelector('.tray-pin-brand-icon');
          const title = document.getElementById('tray-pin-title');
          const cancelBtn = document.querySelector('.modal-action-btn.is-cancel');
          const saveBtn = document.querySelector('.modal-action-btn.is-save');
          const stage = document.querySelector('.tray-pin-anim-stage');
          const cardRect = card.getBoundingClientRect();
          const iconRect = icon.getBoundingClientRect();
          const cancelRect = cancelBtn.getBoundingClientRect();
          const saveRect = saveBtn.getBoundingClientRect();
          return {
            viewportW: window.innerWidth,
            viewportH: window.innerHeight,
            docScrollW: document.documentElement.scrollWidth,
            cardRect: { left: cardRect.left, top: cardRect.top, right: cardRect.right, bottom: cardRect.bottom, width: cardRect.width, height: cardRect.height },
            iconW: iconRect.width,
            iconH: iconRect.height,
            titleText: title.textContent || '',
            titleScrollW: title.scrollWidth,
            titleClientW: title.clientWidth,
            hasHero: document.querySelectorAll('.tray-pin-hero').length,
            hasSteps: document.querySelectorAll('.tray-pin-steps').length,
            hasModalKey: document.querySelectorAll('.modal-key').length,
            cancelRect: { left: cancelRect.left, top: cancelRect.top, right: cancelRect.right, bottom: cancelRect.bottom },
            saveRect: { left: saveRect.left, top: saveRect.top, right: saveRect.right, bottom: saveRect.bottom },
            cancelScrollW: cancelBtn.scrollWidth,
            cancelClientW: cancelBtn.clientWidth,
            saveScrollW: saveBtn.scrollWidth,
            saveClientW: saveBtn.clientWidth,
            cardBg: getComputedStyle(card).backgroundColor,
            stageBg: getComputedStyle(stage).backgroundColor,
          };
        });

        const tag = `[${theme}/${lang}]`;
        assert(layout.iconW >= 24 && layout.iconH >= 24, `${tag} BrandIcon too small: ${layout.iconW}x${layout.iconH}`);
        assert(layout.titleText.includes('CyberNotes'), `${tag} Title must name CyberNotes, got "${layout.titleText}"`);
        assert(layout.titleScrollW <= layout.titleClientW + 1, `${tag} Title clipped horizontally (${layout.titleScrollW} > ${layout.titleClientW})`);
        assert(layout.hasHero === 0 && layout.hasSteps === 0 && layout.hasModalKey === 0, `${tag} Unexpected legacy markup (hero=${layout.hasHero}, steps=${layout.hasSteps}, modalKey=${layout.hasModalKey})`);
        assert(Math.abs(layout.cancelRect.top - layout.saveRect.top) <= 2, `${tag} Footer buttons wrapped onto two rows (${layout.cancelRect.top} vs ${layout.saveRect.top})`);
        assert(layout.cancelRect.right <= layout.saveRect.left, `${tag} Footer buttons overlap (${layout.cancelRect.right} > ${layout.saveRect.left})`);
        assert(layout.cancelRect.left >= layout.cardRect.left + 8 && layout.saveRect.right <= layout.cardRect.right - 8, `${tag} Footer buttons overflow card (${JSON.stringify({ cancel: layout.cancelRect, save: layout.saveRect, card: layout.cardRect })})`);
        assert(layout.cancelScrollW <= layout.cancelClientW + 1, `${tag} Cancel button label clipped (${layout.cancelScrollW} > ${layout.cancelClientW})`);
        assert(layout.saveScrollW <= layout.saveClientW + 1, `${tag} Save button label clipped (${layout.saveScrollW} > ${layout.saveClientW})`);
        assert(layout.cardRect.right <= layout.viewportW + 1 && layout.cardRect.bottom <= layout.viewportH + 1, `${tag} Card overflows viewport (${JSON.stringify({ card: layout.cardRect, vw: layout.viewportW, vh: layout.viewportH })})`);
        assert(layout.docScrollW <= layout.viewportW, `${tag} Document overflows horizontally (${layout.docScrollW} > ${layout.viewportW})`);
        if (theme === 'light') {
          assert(layout.cardBg !== layout.stageBg, `${tag} Light theme stage background should contrast with card (${layout.stageBg} === ${layout.cardBg})`);
        }

        if (shotsDir && ['de', 'fr', 'es'].includes(lang)) {
          await tipPage.screenshot({ path: path.join(shotsDir, `tray-pin-${theme}-${lang}.png`) });
        }
      }
    }

    // Animation sync & pixel alignment check in cyber-dark / en.
    await page.evaluate(() => Promise.all([
      window.cyberNotesAPI.setSetting('theme', 'cyber-dark'),
      window.cyberNotesAPI.setSetting('language', 'en'),
    ]));
    await tipPage.waitForFunction(
      () => document.documentElement.lang === 'en' && document.documentElement.dataset.theme === 'cyber-dark',
      { timeout: 10_000 },
    );
    await waitForImageLoaded(tipPage.locator('.tray-pin-anim-source-icon img'), 'tray-pin-source-icon');
    await waitForImageLoaded(tipPage.locator('.tray-pin-anim-drag-icon img'), 'tray-pin-drag-icon');

    const sampleAt = async (ms) => tipPage.evaluate(async (timeMs) => {
      const stage = document.querySelector('.tray-pin-anim-stage');
      const animations = document.getAnimations({ subtree: true })
        .filter((anim) => anim.effect && anim.effect.target && stage.contains(anim.effect.target));
      for (const anim of animations) {
        anim.pause();
        anim.currentTime = timeMs;
      }
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const box = (sel) => {
        const el = document.querySelector(sel);
        const r = el.getBoundingClientRect();
        return {
          opacity: parseFloat(getComputedStyle(el).opacity),
          left: r.left,
          top: r.top,
          width: r.width,
          height: r.height,
        };
      };
      return {
        animationCount: animations.length,
        flyout: box('.tray-pin-anim-flyout'),
        sourceCell: box('.tray-pin-anim-source-cell'),
        sourceIcon: box('.tray-pin-anim-source-icon'),
        sourceGhost: box('.tray-pin-anim-source-ghost'),
        dragIcon: box('.tray-pin-anim-drag-icon'),
        slotTarget: box('.tray-pin-anim-slot-target'),
      };
    }, ms);

    const assertRectClose = (actual, expected, tolerance, label) => {
      for (const key of ['left', 'top', 'width', 'height']) {
        const diff = Math.abs(actual[key] - expected[key]);
        assert(diff <= tolerance, `${label} ${key} mismatch: actual=${actual[key].toFixed(2)}, expected=${expected[key].toFixed(2)}, diff=${diff.toFixed(2)} > ${tolerance}`);
      }
    };

    // 14% (728 ms): flyout is opening and the source icon is already visible inside it.
    const at14 = await sampleAt(728);
    assert(at14.animationCount > 0, 'Expected active CSS animations inside .tray-pin-anim-stage');
    assert(at14.flyout.opacity > 0.1, `At 14%, expected flyout opening (opacity > 0.1), got ${at14.flyout.opacity}`);
    assert(at14.sourceIcon.opacity >= 0.99, `At 14%, expected source icon visible with flyout (opacity >= 0.99), got ${at14.sourceIcon.opacity}`);
    if (shotsDir) await tipPage.screenshot({ path: path.join(shotsDir, 'anim-14pct.png') });

    // 25% (1300 ms): flyout fully open before pickup.
    const at25 = await sampleAt(1300);
    assert(at25.flyout.opacity >= 0.99, `At 25%, expected flyout opaque, got ${at25.flyout.opacity}`);
    assert(at25.sourceIcon.opacity >= 0.99, `At 25%, expected source icon opaque, got ${at25.sourceIcon.opacity}`);
    assert(at25.sourceGhost.opacity === 0, `At 25%, expected source ghost hidden, got ${at25.sourceGhost.opacity}`);
    assert(at25.dragIcon.opacity === 0, `At 25%, expected drag icon hidden, got ${at25.dragIcon.opacity}`);
    assertRectClose(at25.sourceIcon, at25.sourceCell, 0.5, 'At 25% sourceIcon vs sourceCell');
    if (shotsDir) await tipPage.screenshot({ path: path.join(shotsDir, 'anim-25pct.png') });

    // 33% (1716 ms): exact pickup handoff aligned on the source cell.
    const at33 = await sampleAt(1716);
    assert(at33.dragIcon.opacity >= 0.99, `At 33%, expected drag icon visible, got ${at33.dragIcon.opacity}`);
    assertRectClose(at33.dragIcon, at33.sourceCell, 1, 'At 33% dragIcon vs sourceCell');
    if (shotsDir) await tipPage.screenshot({ path: path.join(shotsDir, 'anim-33pct.png') });

    // 70% (3640 ms): icon landed cleanly in the taskbar slot.
    const at70 = await sampleAt(3640);
    assert(at70.dragIcon.opacity >= 0.99, `At 70%, expected drag icon landed and visible, got ${at70.dragIcon.opacity}`);
    assertRectClose(at70.dragIcon, at70.slotTarget, 1, 'At 70% dragIcon vs slotTarget');
    if (shotsDir) await tipPage.screenshot({ path: path.join(shotsDir, 'anim-70pct.png') });

    // Dispatch keydown directly because dismissing destroys the BrowserWindow
    // before Playwright's keyboard.press can finish sending keyup.
    await tipPage.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    await waitForWindowClosed(app, 'tray-pin-tip.html');
  } catch (error) {
    await captureFailureScreenshot(tipPage || page, 'tray-pin-tip');
    throw error;
  } finally {
    await app.close();
  }
}

// Phase 9: Help layout matrices (all shipped languages x all three suite
// themes). The tray flyout runs in a hidden BrowserWindow with the real
// tray-menu HTML/CSS/JS and preload, fed the same localized state shape the
// main process sends; the in-app More menu Help flyout runs in the real main
// renderer. A future translation that outgrows either flyout fails here instead
// of shipping clipped.
const MORE_HELP_KINDS = [
  'row', 'sep',
  'row', 'row', 'row', 'row', 'row', 'row',
  'sep',
  'row', 'row',
  'sep',
  'row',
  'sep',
  'row', 'row',
];

async function assertMoreHelpLayout(page, theme, lang, locale) {
  const expectedLabels = [
    locale.main.setPassword,
    locale.shortcuts.title,
    locale.titleBar.onlineDocumentation,
    locale.titleBar.frequentlyAskedQuestions,
    locale.titleBar.changelog,
    locale.main.reportIssue,
    locale.about.copyDiagnostics,
    locale.titleBar.starOnGitHub,
    locale.titleBar.website,
    locale.titleBar.keepVisibleInSystemTray,
    locale.main.checkForUpdates,
    locale.main.aboutCyberNotes,
  ];

  await page.evaluate(() => {
    const trigger = document.querySelector('button[aria-haspopup="menu"]');
    if (!trigger) throw new Error('The title bar More menu button is missing');
    trigger.click();
  });
  await page.waitForFunction(() => (
    Boolean(document.querySelector('.more-menu:not(.more-menu-flyout):not([data-caps-badge-menu])'))
    && Boolean(document.querySelector('.more-menu-section-toggle[data-section="help"]'))
  ), null, { timeout: 5_000 });
  await page.evaluate(() => {
    document.querySelector('.more-menu-section-toggle[data-section="help"]').click();
  });
  await page.waitForFunction(() => {
    const panel = document.querySelector('.more-menu-flyout-help');
    return Boolean(panel) && panel.querySelectorAll(':scope > button.menu-item').length === 12;
  }, null, { timeout: 5_000 });
  await delay(160);

  const measured = await page.evaluate(() => {
    const menu = document.querySelector('.more-menu:not(.more-menu-flyout):not([data-caps-badge-menu])');
    const panel = document.querySelector('.more-menu-flyout-help');
    const pr = panel.getBoundingClientRect();
    const mr = menu?.getBoundingClientRect() ?? null;
    const rows = [...panel.querySelectorAll(':scope > button.menu-item')];
    return {
      panel: { left: pr.left, top: pr.top, right: pr.right, bottom: pr.bottom, width: pr.width, height: pr.height },
      menu: mr ? { left: mr.left, top: mr.top, right: mr.right, bottom: mr.bottom } : null,
      viewportW: window.innerWidth,
      viewportH: window.innerHeight,
      docScrollW: document.documentElement.scrollWidth,
      scrollWidth: panel.scrollWidth,
      clientWidth: panel.clientWidth,
      inlineWidth: panel.style.width,
      kinds: [...panel.children].map((child) => {
        if (child.matches('button.menu-item')) return 'row';
        if (child.tagName === 'DIV') return 'sep';
        return child.tagName.toLowerCase();
      }),
      labels: rows.map((row) => (
        row.querySelector(':scope > span:not(.more-menu-shortcut)')?.textContent
      )),
      rows: rows.map((row) => {
        const label = row.querySelector(':scope > span:not(.more-menu-shortcut)');
        if (!label) throw new Error('Help row is missing its label');
        const style = getComputedStyle(label);
        const sr = label.getBoundingClientRect();
        const rr = row.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(label);
        const shortcut = row.querySelector(':scope > .more-menu-shortcut');
        const shortcutRect = shortcut?.getBoundingClientRect() ?? null;
        const svg = row.querySelector(':scope > svg');
        return {
          text: label.textContent,
          whiteSpace: style.whiteSpace,
          textOverflow: style.textOverflow,
          overflow: style.overflow,
          right: sr.right,
          rowRight: rr.right,
          scrollWidth: label.scrollWidth,
          clientWidth: label.clientWidth,
          textWidth: Math.ceil(range.getBoundingClientRect().width),
          rowScrollWidth: row.scrollWidth,
          rowClientWidth: row.clientWidth,
          shortcut: shortcut?.textContent ?? null,
          shortcutRight: shortcutRect?.right ?? null,
          iconClass: svg?.getAttribute('class') ?? '',
          iconHtml: svg?.innerHTML ?? '',
        };
      }),
    };
  });

  const tag = `[more-help ${theme}/${lang}]`;
  assert(Math.round(measured.panel.width) === 340,
    `${tag} flyout width ${measured.panel.width}, expected 340`);
  assert(measured.inlineWidth === '340px',
    `${tag} flyout inline width ${JSON.stringify(measured.inlineWidth)}, expected "340px"`);
  assert(JSON.stringify(measured.kinds) === JSON.stringify(MORE_HELP_KINDS),
    `${tag} row/separator layout ${JSON.stringify(measured.kinds)} !== ${JSON.stringify(MORE_HELP_KINDS)}`);
  assert(measured.scrollWidth <= measured.clientWidth + 1,
    `${tag} flyout overflows horizontally (${measured.scrollWidth} > ${measured.clientWidth})`);
  assert(measured.docScrollW <= measured.viewportW,
    `${tag} document overflows horizontally (${measured.docScrollW} > ${measured.viewportW})`);
  assert(measured.panel.left >= 0 && measured.panel.right <= measured.viewportW + 1,
    `${tag} flyout outside viewport horizontally: ${JSON.stringify({ panel: measured.panel, viewportW: measured.viewportW })}`);
  assert(measured.panel.top >= 0 && measured.panel.bottom <= measured.viewportH + 1,
    `${tag} flyout outside viewport vertically: ${JSON.stringify({ panel: measured.panel, viewportH: measured.viewportH })}`);
  assert(measured.menu, `${tag} More menu was not found beside the flyout`);
  assert(
    measured.panel.right <= measured.menu.left + 1 || measured.panel.left >= measured.menu.right - 1,
    `${tag} flyout overlaps its menu instead of opening beside it: ${JSON.stringify({ panel: measured.panel, menu: measured.menu })}`,
  );
  assert(JSON.stringify(measured.labels) === JSON.stringify(expectedLabels),
    `${tag} labels ${JSON.stringify(measured.labels)} !== ${JSON.stringify(expectedLabels)}`);
  measured.rows.forEach((row, index) => {
    const rowTag = `${tag} row ${index + 1} "${row.text}"`;
    assert(row.whiteSpace === 'nowrap', `${rowTag} whiteSpace ${row.whiteSpace}`);
    assert(row.textOverflow === 'clip', `${rowTag} textOverflow ${row.textOverflow}`);
    assert(row.overflow === 'visible', `${rowTag} overflow ${row.overflow}`);
    assert(row.scrollWidth <= row.clientWidth + 1,
      `${rowTag} clipped (${row.scrollWidth} > ${row.clientWidth})`);
    assert(row.textWidth <= row.clientWidth + 1,
      `${rowTag} text width ${row.textWidth} exceeds ${row.clientWidth}`);
    assert(row.rowScrollWidth <= row.rowClientWidth + 1,
      `${rowTag} button overflows horizontally (${row.rowScrollWidth} > ${row.rowClientWidth})`);
    assert(row.right <= measured.panel.right - 4,
      `${rowTag} overflows the flyout (${row.right} > ${measured.panel.right - 4})`);
    assert(row.rowRight <= measured.panel.right + 0.5,
      `${rowTag} button overflows the flyout (${row.rowRight} > ${measured.panel.right})`);
    if (row.shortcutRight !== null) {
      assert(row.shortcutRight <= measured.panel.right - 4,
        `${rowTag} shortcut chip overflows the flyout (${row.shortcutRight} > ${measured.panel.right - 4})`);
    }
  });
  const shortcuts = measured.rows.find((row) => row.text === locale.shortcuts.title);
  assert(shortcuts && shortcuts.shortcut === 'Ctrl+/',
    `${tag} Keyboard shortcuts row lost its Ctrl+/ chip: ${JSON.stringify(shortcuts?.shortcut)}`);
  const website = measured.rows.find((row) => row.text === locale.titleBar.website);
  assert(website && website.iconClass.includes('lucide-gem') && !website.iconClass.includes('lucide-globe'),
    `${tag} website row does not use the suite diamond: ${JSON.stringify(website?.iconClass)}`);
  assert(website.iconHtml.includes('<path'),
    `${tag} website row diamond has no rendered path: ${JSON.stringify(website?.iconHtml)}`);
}

async function verifyHelpLayoutMatrices(dataDir, { tray = true, more = true } = {}) {
  const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'languages.json'), 'utf8'));
  const locales = Object.keys(registry.languages);
  const themes = ['cyber-dark', 'graphite', 'light'];
  const catalogs = Object.fromEntries(locales.map((lang) => [
    lang,
    JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'locales', `${lang}.json`), 'utf8')),
  ]));

  const buildState = (locale, lang, theme, themeVars) => ({
    version: '1.21.0',
    head: 'CyberNotes v1.21.0',
    theme,
    themeVars,
    lang,
    flyoutSide: 'left',
    verticalAlign: 'bottom',
    visible: true,
    canLock: false,
    stickyCount: 0,
    anyStickyVisible: false,
    showLabel: locale.main.hideCyberNotes,
    newStickyLabel: locale.main.newFloatingNote,
    toggleStickyLabel: locale.main.showFloatingNotes,
    lockLabel: locale.main.lock,
    settingsLabel: locale.main.settings,
    aboutLabel: locale.main.aboutCyberNotes,
    starLabel: locale.titleBar.starOnGitHub,
    exitLabel: locale.main.exit,
    shortcut: 'Alt+Shift+N',
    stickyShortcut: '',
    suite: {
      label: locale.main.moreFromCyberGems,
      viewAllLabel: locale.main.moreDetailsOnline,
      apps: [],
    },
    help: {
      label: locale.main.help,
      backLabel: locale.main.back,
      setPasswordLabel: locale.main.setPassword,
      pinLabel: locale.main.keepVisibleInTray,
      shortcutsLabel: locale.shortcuts.title,
      docsLabel: locale.main.onlineDocumentation,
      faqLabel: locale.main.faq,
      changelogLabel: locale.main.changelog,
      reportIssueLabel: locale.main.reportIssue,
      copyDiagnosticsLabel: locale.about.copyDiagnostics,
      websiteLabel: locale.main.website,
      donateLabel: locale.main.donate,
      aboutLabel: locale.main.aboutCyberNotes,
      updatesLabel: locale.main.checkForUpdates,
    },
    resetView: true,
    prepareReveal: false,
  });

  const { app, page } = await launch(dataDir);
  let trayPage = null;
  try {
    await page.locator('.sidebar-glass').waitFor({ state: 'visible', timeout: 30_000 });
    await configureWindow(app);

    if (tray) {
      await app.evaluate(async ({ BrowserWindow }, opts) => {
        const win = new BrowserWindow({
          width: 716,
          height: 660,
          show: false,
          frame: false,
          transparent: true,
          hasShadow: false,
          resizable: false,
          skipTaskbar: true,
          alwaysOnTop: false,
          paintWhenInitiallyHidden: true,
          backgroundColor: '#00000000',
          webPreferences: {
            preload: opts.preload,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        });
        globalThis.__cyberNotesE2eTrayWin = win;
        await win.loadFile(opts.html);
      }, {
        preload: path.join(ROOT, 'dist', 'tray-preload.js'),
        html: path.join(ROOT, 'dist', 'tray-menu.html'),
      });

      const windowDeadline = Date.now() + 15_000;
      while (Date.now() < windowDeadline) {
        trayPage = app.windows().find((candidate) => !candidate.isClosed() && candidate.url().includes('tray-menu.html'));
        if (trayPage) break;
        await delay(80);
      }
      assert(trayPage, 'The tray Help layout window did not appear');
      await trayPage.locator('#card').waitFor({ state: 'attached', timeout: 10_000 });
    }

    for (const theme of themes) {
      for (const lang of locales) {
        const locale = catalogs[lang];
        await page.evaluate(
          ({ nextLang, nextTheme }) => Promise.all([
            window.cyberNotesAPI.setSetting('theme', nextTheme),
            window.cyberNotesAPI.setSetting('language', nextLang),
          ]),
          { nextLang: lang, nextTheme: theme },
        );
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.locator('.sidebar-glass').waitFor({ state: 'visible', timeout: 30_000 });
        await page.waitForFunction(
          ({ nextLang, nextTheme }) => (
            Boolean(window.cyberNotesAPI)
            && document.documentElement.dataset.theme === nextTheme
            && document.documentElement.lang === nextLang
            && Boolean(document.querySelector('button[aria-haspopup="menu"]'))
          ),
          { nextLang: lang, nextTheme: theme },
          { timeout: 15_000 },
        );
        if (more) await assertMoreHelpLayout(page, theme, lang, locale);
        if (!tray) continue;

        const themeVars = await page.evaluate(() => {
          const style = document.documentElement.style;
          const vars = {};
          for (let index = 0; index < style.length; index += 1) {
            const name = style[index];
            if (name.startsWith('--')) vars[name] = style.getPropertyValue(name);
          }
          return vars;
        });
        const expected = [
          locale.main.setPassword,
          locale.shortcuts.title,
          locale.main.onlineDocumentation,
          locale.main.faq,
          locale.main.changelog,
          locale.main.reportIssue,
          locale.about.copyDiagnostics,
          locale.titleBar.starOnGitHub,
          locale.main.website,
          locale.main.donate,
          locale.main.keepVisibleInTray,
          locale.main.checkForUpdates,
          locale.main.aboutCyberNotes,
        ];

        await app.evaluate(({ BrowserWindow }, nextState) => {
          const win = globalThis.__cyberNotesE2eTrayWin;
          win.webContents.send('tray-menu-state', nextState);
          win.webContents.send('tray-menu-show');
        }, buildState(locale, lang, theme, themeVars));

        await trayPage.waitForFunction(({ nextTheme, helpLabel }) => (
          document.documentElement.dataset.theme === nextTheme
          && document.querySelector('[data-flyout="help"] .label')?.textContent === helpLabel
        ), { nextTheme: theme, helpLabel: locale.main.help }, { timeout: 10_000 });
        await trayPage.evaluate(() => {
          document.querySelector('[data-flyout="help"]')
            .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        });
        await trayPage.waitForFunction(
          () => document.querySelector('#flyoutHelp')?.classList.contains('is-open'),
          null,
          { timeout: 5_000 },
        );
        await delay(160);

        const measured = await trayPage.evaluate(() => {
          const flyout = document.querySelector('#flyoutHelp');
          const fr = flyout.getBoundingClientRect();
          const rows = [...flyout.querySelectorAll('button.item')];
          return {
            flyout: { left: fr.left, top: fr.top, right: fr.right, bottom: fr.bottom, width: fr.width, height: fr.height },
            viewportW: window.innerWidth,
            viewportH: window.innerHeight,
            docScrollW: document.documentElement.scrollWidth,
            scrollWidth: flyout.scrollWidth,
            clientWidth: flyout.clientWidth,
            dividerCount: flyout.querySelectorAll('.submenu-divider').length,
            labels: rows.map((row) => row.querySelector('.label')?.textContent),
            rows: rows.map((row) => {
              const span = row.querySelector('.label');
              const style = getComputedStyle(span);
              const sr = span.getBoundingClientRect();
              const rr = row.getBoundingClientRect();
              const range = document.createRange();
              range.selectNodeContents(span);
              return {
                text: span.textContent,
                whiteSpace: style.whiteSpace,
                textOverflow: style.textOverflow,
                overflow: style.overflow,
                right: sr.right,
                rowRight: rr.right,
                scrollWidth: span.scrollWidth,
                clientWidth: span.clientWidth,
                textWidth: Math.ceil(range.getBoundingClientRect().width),
                iconHtml: row.querySelector('.icon')?.innerHTML ?? '',
              };
            }),
          };
        });

        const tag = `[tray-help ${theme}/${lang}]`;
        assert(Math.round(measured.flyout.width) === 360, `${tag} flyout width ${measured.flyout.width}, expected 360`);
        assert(measured.dividerCount === 4, `${tag} divider count ${measured.dividerCount}, expected 4`);
        assert(measured.scrollWidth <= measured.clientWidth + 1, `${tag} flyout overflows horizontally (${measured.scrollWidth} > ${measured.clientWidth})`);
        assert(measured.docScrollW <= measured.viewportW, `${tag} document overflows horizontally (${measured.docScrollW} > ${measured.viewportW})`);
        assert(measured.flyout.left >= 0 && measured.flyout.right <= measured.viewportW + 1,
          `${tag} flyout outside viewport horizontally: ${JSON.stringify({ flyout: measured.flyout, viewportW: measured.viewportW })}`);
        assert(measured.flyout.top >= 0 && measured.flyout.bottom <= measured.viewportH + 1,
          `${tag} flyout outside viewport vertically: ${JSON.stringify({ flyout: measured.flyout, viewportH: measured.viewportH })}`);
        assert(JSON.stringify(measured.labels) === JSON.stringify(expected),
          `${tag} labels ${JSON.stringify(measured.labels)} !== ${JSON.stringify(expected)}`);
        measured.rows.forEach((row, index) => {
          assert(row.whiteSpace === 'nowrap', `${tag} row ${index + 1} whiteSpace ${row.whiteSpace}`);
          assert(row.textOverflow === 'clip', `${tag} row ${index + 1} textOverflow ${row.textOverflow}`);
          assert(row.overflow === 'visible', `${tag} row ${index + 1} overflow ${row.overflow}`);
          assert(row.scrollWidth <= row.clientWidth + 1,
            `${tag} row ${index + 1} "${row.text}" clipped (${row.scrollWidth} > ${row.clientWidth})`);
          assert(row.textWidth <= row.clientWidth + 1,
            `${tag} row ${index + 1} "${row.text}" text width ${row.textWidth} exceeds ${row.clientWidth}`);
          assert(row.right <= measured.flyout.right - 4,
            `${tag} row ${index + 1} "${row.text}" overflows the card (${row.right} > ${measured.flyout.right - 4})`);
          assert(row.rowRight <= measured.flyout.right - 3,
            `${tag} row ${index + 1} "${row.text}" button overflows the card`);
        });
        const website = measured.rows.find((row) => row.text === locale.main.website);
        assert(website && website.iconHtml.includes('M6 3h12') && !website.iconHtml.includes('M2 12h20'),
          `${tag} website row does not use the suite diamond: ${JSON.stringify(website?.iconHtml)}`);
      }
    }
  } catch (error) {
    await captureFailureScreenshot(page, 'help-layout-main');
    if (trayPage) await captureFailureScreenshot(trayPage, 'tray-help');
    throw error;
  } finally {
    await app.close();
  }
}

async function main() {
  const entry = path.join(ROOT, 'dist-electron', 'main.js');
  if (!fs.existsSync(entry)) {
    throw new Error(`Missing build output ${entry}. Run "npm run build" first.`);
  }

  const shotsArg = process.argv.find((arg) => arg.startsWith('--tray-pin-shots='));
  const shotsDir = shotsArg ? shotsArg.slice('--tray-pin-shots='.length) : null;

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cybernotes-e2e-'));
  console.log(`E2E profile: ${dataDir}`);
  let failure = null;
  try {
    console.log('1/9 first launch: schema + onboarding');
    await createProfile(dataDir);
    if (process.argv.includes('--tray-pin-only')) {
      await verifyTrayPinTipLayoutAndAnimation(dataDir, shotsDir);
      console.log('E2E PASS: tray pin tip layout (6 locales x 3 themes) and animation sync/alignment');
      return;
    }
    if (process.argv.includes('--tray-help-only')) {
      await verifyHelpLayoutMatrices(dataDir, { more: false });
      console.log('E2E PASS: tray Help layout (6 locales x 3 themes) without clipped labels');
      return;
    }
    if (process.argv.includes('--more-help-only')) {
      await verifyHelpLayoutMatrices(dataDir, { tray: false });
      console.log('E2E PASS: More menu Help layout (6 locales x 3 themes) without clipped labels');
      return;
    }
    console.log('2/9 seeding real rows with better-sqlite3');
    seedRows(dataDir);
    // Run just the native regression when iterating locally. CI runs every
    // phase, including the same native checks, without this argument.
    if (process.argv.includes('--native-toast-only')) {
      await verifyNativeToastOnly(dataDir);
      console.log('E2E PASS: native Windows toast input');
      return;
    }
    if (process.argv.includes('--lock-toast-only')) {
      await verifyLockToast(dataDir);
      console.log('E2E PASS: lock keys toast');
      return;
    }
    console.log('3/9 relaunch: images, migration, pin, edit, trash, restore and verify persistence');
    await exerciseFlow(dataDir);
    console.log('4/9 relaunch on an http renderer origin: attached images still load');
    await verifyDevOriginImages(dataDir);
    console.log('5/9 relaunch: create backup, mutate note and background, restore and verify');
    await verifyBackupRestoreCycle(dataDir);
    console.log('6/9 relaunch: preview the lock keys toast and open Settings from its gear button');
    await verifyLockToast(dataDir);
    console.log('7/9 relaunch: long tab title marquee on hover and its settings toggle');
    await verifyTabMarquee(dataDir);
    console.log('8/9 relaunch: tray pin tip layout (6 locales x 3 themes) and animation sync/alignment');
    await verifyTrayPinTipLayoutAndAnimation(dataDir, shotsDir);
    console.log('9/9 relaunch: tray and More menu Help layout (6 locales x 3 themes) without clipped labels');
    await verifyHelpLayoutMatrices(dataDir);
    console.log('E2E PASS: attached images load in both origins, legacy URLs migrated, pin/edit/trash/restore persisted, backup/restore round-trips images and background, the lock keys toast previews and opens its settings card, the tab title marquee follows its setting, the tray pin tip fits all 6 locales x 3 themes with synced animation, and the tray and More menu Help flyouts fit all 6 locales x 3 themes without clipped labels');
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
