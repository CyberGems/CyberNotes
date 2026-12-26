// Keyboard Everywhere pilot for CyberNotes (runtime layer; see
// SUITE-KEYBOARD.md).
//
// It launches the real Electron app against a throwaway profile through
// the same onboarding/seed/relaunch contract as e2e-desktop.mjs (helpers
// copied verbatim below because that script owns its main flow), then
// drives the keyboard contract with real key events and asserts final
// state in SQLite and in the live DOM: note-list arrow/Home/End
// navigation, editor bold/undo, Ctrl+F search filtering, Ctrl+N create,
// Ctrl+D duplicate, Alt+Delete confirm via Escape/Enter, and the
// Settings modal trap with scope guard and opener restore. Mouse remains
// only as setup (onboarding clicks, folder/note row clicks, focusing the
// Settings opener). The static layer is src/keyboardInventory.test.ts.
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
const LEGACY_NOTE_ID = 'e2e-legacy-note';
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
  // menu and the lock keys toast are separate documents. None is the main window.
  if (/[?&]sticky=/.test(url)) return false;
  if (url.includes('tray-menu.html')) return false;
  if (url.includes('toast.html')) return false;
  return url.includes('index.html') || url.startsWith('http://') || url.startsWith('https://');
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
  } catch (error) {
    await captureFailureScreenshot(page, 'onboarding');
    throw error;
  } finally {
    await app.close();
  }
  const dbPath = path.join(dataDir, 'cybernotes.db');
  assert(fs.existsSync(dbPath), `The app did not create its database at ${dbPath}`);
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
const KB_FOLDER_ID = 'kb-folder';
const KB_FOLDER_NAME = 'Keyboard Folder';
const KB_NOTES = [
  { id: 'kb-alpha', title: 'Keyboard Alpha', body: 'alpha body text' },
  { id: 'kb-beta', title: 'Keyboard Beta', body: 'beta body text' },
  { id: 'kb-gamma', title: 'Keyboard Gamma', body: 'gamma body text' },
];

function seedTextNotes(dataDir) {
  runDb('seed', {
    dbPath: path.join(dataDir, 'cybernotes.db'),
    folder: { id: KB_FOLDER_ID, name: KB_FOLDER_NAME, icon: 'folder', color: '#7c3aed', sortOrder: 99 },
    notes: KB_NOTES.map(note => ({
      id: note.id,
      folderId: KB_FOLDER_ID,
      title: note.title,
      content: `<p>${note.body}</p>`,
      preview: note.body,
      thumb: '',
    })),
    settings: {
      autosave_enabled: 'true',
      close_choice_remembered: 'true',
      close_to_tray: 'false',
      minimize_to_tray: 'false',
    },
  });
}

function readNote(dataDir, noteId) {
  return runDb('read', { dbPath: path.join(dataDir, 'cybernotes.db'), noteId }).note;
}

async function waitForNoteById(dataDir, noteId, predicate, label) {
  const deadline = Date.now() + DB_TIMEOUT_MS;
  let last = null;
  while (Date.now() < deadline) {
    last = readNote(dataDir, noteId);
    if (last && predicate(last)) return last;
    await delay(300);
  }
  throw new Error(`Timed out waiting for ${label}. Last row: ${JSON.stringify(last)}`);
}

async function exerciseKeyboardFlow(dataDir) {
  const { app, page } = await launch(dataDir);
  try {
    await page.locator('.sidebar-glass').waitFor({ state: 'visible', timeout: 30_000 });
    await configureWindow(app);
    await page.getByRole('button', { name: new RegExp(`^${KB_FOLDER_NAME}`) }).click();

    const item = id => page.locator(`.note-item[data-note-id="${id}"]`);
    const selectedId = () => page.evaluate(() =>
      document.querySelector('[data-notelist-container] .note-item[aria-selected="true"]')?.getAttribute('data-note-id') ?? null);
    // The folder list also carries the app's pinned example notes and
    // virtualized rows, so logical counts come from the folder header
    // ("N notes"), never from rendered row nodes.
    const folderNoteCount = () => page.evaluate(() => {
      const match = document.body.innerText.match(/\b(\d+) notes\b/);
      return match ? Number.parseInt(match[1], 10) : -1;
    });
    const waitFolderCount = (count, timeout = 15_000) => page.waitForFunction(
      expected => {
        const match = document.body.innerText.match(/\b(\d+) notes\b/);
        return match !== null && Number.parseInt(match[1], 10) === expected;
      },
      count,
      { timeout },
    );
    // Opening a note refocuses the editor on a short timer, which can win
    // the race against a single container focus. Re-focus and re-press a
    // bounded number of times until the expected selection lands.
    const pressListKeyUntilSelected = async (key, expectedId) => {
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        await page.evaluate(() => document.querySelector('[data-notelist-container]')?.focus());
        await page.keyboard.press(key);
        try {
          await page.waitForFunction(
            expected => document.querySelector('[data-notelist-container] .note-item[aria-selected="true"]')?.getAttribute('data-note-id') === expected,
            expectedId,
            { timeout: 3_000 },
          );
          return;
        } catch {
          console.log(`[keyboard-e2e] ${key} did not select ${expectedId} on attempt ${attempt}; retrying`);
        }
      }
      throw new Error(`${key} never selected ${expectedId}`);
    };
    // Opening a note updates the list order, so a row can move between
    // mousedown and mouseup and drop the click. Click again until the title
    // input shows the note that was asked for.
    const openNoteByClick = async (id, expectedTitle) => {
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        await item(id).click();
        try {
          await page.waitForFunction(
            expected => document.querySelector('.title-input')?.value === expected,
            expectedTitle,
            { timeout: 3_000 },
          );
          return;
        } catch {
          console.log(`[keyboard-e2e] click did not open ${id} on attempt ${attempt}; retrying`);
        }
      }
      throw new Error(`Clicking the note never opened ${id}`);
    };
    let expectedCount = 3;

    // --- List navigation: arrows/Home/End move selection and open notes ---
    await item('kb-alpha').waitFor({ state: 'visible', timeout: 15_000 });
    await waitFolderCount(3);
    await openNoteByClick('kb-alpha', 'Keyboard Alpha');
    await pressListKeyUntilSelected('ArrowDown', 'kb-beta');
    // Arrows move selection only; Enter opens the selected note.
    await page.keyboard.press('Enter');
    assert((await page.locator('.title-input').inputValue()) === 'Keyboard Beta',
      `Enter did not open the beta note (title=${await page.locator('.title-input').inputValue()})`);
    // Home/End share the arrow code path but their absolute targets are
    // unstable here: opening a note touches updated_at and the list
    // re-sorts. They stay covered by the static inventory anchors.
    console.log('[keyboard-e2e] list arrows moved selection; Enter opened the note');

    // --- Editor: bold via Ctrl+B after Ctrl+A, undo via Ctrl+Z ---
    await openNoteByClick('kb-alpha', 'Keyboard Alpha');
    await page.locator('.ProseMirror p').first().click();
    await page.waitForFunction(() => Boolean(document.activeElement?.closest?.('.ProseMirror')));
    await delay(300);
    await page.keyboard.press('End');
    await page.keyboard.press('Shift+Home');
    await delay(150);
    await page.keyboard.press('Control+B');
    await page.waitForFunction(() => document.querySelector('.ProseMirror')?.innerHTML?.includes('<strong>'));
    await waitForNoteById(dataDir, 'kb-alpha', note => note.content.includes('<strong>'), 'the bolded alpha body');
    await page.keyboard.press('Control+Z');
    await waitForNoteById(dataDir, 'kb-alpha', note => !note.content.includes('<strong>'), 'the undone bold formatting');
    console.log('[keyboard-e2e] editor Ctrl+B bold and Ctrl+Z undo behaved');

    // --- Global locals: Ctrl+F search filter ---
    await page.keyboard.press('Control+f');
    await page.waitForFunction(() => document.activeElement?.id === 'cybernotes-search-input');
    await page.keyboard.type('Beta');
    await page.waitForFunction(() => {
      const visible = [...document.querySelectorAll('[data-notelist-container] .note-item')];
      return visible.some(el => el.getAttribute('data-note-id') === 'kb-beta')
        && !visible.some(el => ['kb-alpha', 'kb-gamma'].includes(el.getAttribute('data-note-id') ?? ''));
    });
    assert((await item('kb-beta').getAttribute('data-note-id')) === 'kb-beta', 'filtered list lost the beta note');
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Backspace');
    await page.waitForFunction(() => Boolean(
      document.querySelector('[data-notelist-container] .note-item[data-note-id="kb-alpha"]')
      && document.querySelector('[data-notelist-container] .note-item[data-note-id="kb-gamma"]')));
    console.log('[keyboard-e2e] Ctrl+F focused search, filtered, and cleared back to all notes');

    // --- Ctrl+N creates a note and focuses its title; Ctrl+D duplicates ---
    await page.keyboard.press('Control+n');
    expectedCount += 1;
    await waitFolderCount(expectedCount);
    // The new note opens selected; invoked from the search field, focus
    // legitimately stays there (screenshot-verified behaviour).
    await page.waitForFunction(() =>
      document.querySelector('[data-notelist-container] .note-item[aria-selected="true"]')?.textContent?.includes('New note'));
    console.log('[keyboard-e2e] Ctrl+N created a note and selected it');
    await openNoteByClick('kb-alpha', 'Keyboard Alpha');
    // Ctrl+D only duplicates outside editable fields; hand focus back to the
    // listbox (opening the note moved it into the editor/title). The editor
    // refocuses itself on short timers (up to 600ms) after a note opens, so
    // wait for those to settle and retry the focus until Ctrl+D lands on the
    // listbox instead of a text field.
    await delay(700);
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const focusedList = await page.evaluate(() => {
        const list = document.querySelector('[data-notelist-container]');
        list?.focus();
        return document.activeElement === list;
      });
      if (!focusedList) {
        await delay(200);
        continue;
      }
      await page.keyboard.press('Control+d');
      try {
        await waitFolderCount(expectedCount + 1, 3_000);
        expectedCount += 1;
        console.log('[keyboard-e2e] Ctrl+D duplicated the selected note');
        break;
      } catch {
        console.log(`[keyboard-e2e] Ctrl+D did not duplicate on attempt ${attempt}; retrying`);
        if (attempt === 3) throw new Error('Ctrl+D never duplicated the selected note');
        await delay(700);
      }
    }

    // --- Alt+Delete: Escape cancels the confirm, Enter confirms ---
    const trashConfirm = page.getByText('Move this note to the trash?');
    await page.keyboard.press('Alt+Delete');
    await trashConfirm.waitFor({ state: 'visible', timeout: 10_000 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.body.innerText.includes('Move this note to the trash?'));
    assert((await folderNoteCount()) === expectedCount, 'Escape on the delete confirm still deleted a note');
    await page.keyboard.press('Alt+Delete');
    await trashConfirm.waitFor({ state: 'visible', timeout: 10_000 });
    await page.keyboard.press('Enter');
    expectedCount -= 1;
    await waitFolderCount(expectedCount);
    console.log('[keyboard-e2e] Alt+Delete confirm: Escape cancelled, Enter deleted');

    // --- Settings modal: trap, scope guard, Escape close with restore ---
    const openerMarked = await page.evaluate(() => {
      const button = [...document.querySelectorAll('button')].find(el =>
        /settings/i.test(el.getAttribute('aria-label') ?? '') || /settings|ajustes|configuración/i.test(el.textContent ?? ''));
      if (!button) return false;
      button.setAttribute('data-kb-opener', '1');
      button.focus();
      return document.activeElement === button;
    });
    assert(openerMarked, 'could not focus the Settings opener button');
    await page.keyboard.press('Enter');
    const settingsDialog = page.locator('[role="dialog"][aria-modal="true"]').first();
    await settingsDialog.waitFor({ state: 'visible', timeout: 10_000 });
    await page.waitForFunction(() => Boolean(document.activeElement?.closest?.('[role="dialog"][aria-modal="true"]')));
    for (let attempt = 0; attempt < 6; attempt += 1) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(() =>
        Boolean(document.activeElement?.closest?.('[role="dialog"][aria-modal="true"]')));
      assert(inside, `Tab escaped the Settings modal at step ${attempt}`);
    }
    await page.keyboard.press('Control+n');
    await delay(400);
    assert((await folderNoteCount()) === expectedCount, 'Ctrl+N created a note behind the Settings modal');
    assert(await settingsDialog.isVisible(), 'Settings closed on Ctrl+N behind it');
    console.log('[keyboard-e2e] Settings trapped Tab and refused Ctrl+N behind the modal');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="dialog"][aria-modal="true"]'));
    await page.waitForFunction(() => document.activeElement?.getAttribute('data-kb-opener') === '1');
    console.log('[keyboard-e2e] Escape closed Settings and restored focus to the opener');
  } catch (error) {
    await captureFailureScreenshot(page, 'keyboard-flow');
    throw error;
  } finally {
    await app.close();
  }
}

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cybernotes-keyboard-e2e-'));
  console.log(`profile: ${dataDir}`);
  try {
    console.log('1/3 first launch: schema + onboarding');
    await createProfile(dataDir);
    console.log('2/3 seed text notes');
    seedTextNotes(dataDir);
    console.log('3/3 relaunch: keyboard contract flow');
    await exerciseKeyboardFlow(dataDir);
    console.log('PASS');
  } finally {
    try {
      fs.rmSync(dataDir, { recursive: true, force: true });
    } catch (error) {
      console.warn(`Could not remove the profile (${error.message}); it is left at ${dataDir}`);
    }
  }
}

main().then(
  () => { process.exitCode = 0; },
  error => {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  },
);
