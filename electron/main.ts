import { Vault, wrap, unwrap, imageBytes, encodeBackup, decodeBackup } from './vault';
import { createGitHubStarAction } from './github-star';
import { app, BrowserWindow, ipcMain, dialog, shell, Tray, session, screen, clipboard, nativeImage, net, globalShortcut, protocol } from 'electron';

import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import { fileURLToPath, pathToFileURL } from 'url';
import { createRequire } from 'module';
import { exec, spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import { initUpdater, setAutoUpdate, stopUpdater } from './updater';
import { initLogger, writeLog, logRendererError } from './logger';
import { DEFAULT_STICKY_COLOR, DEFAULT_STICKY_OPACITY, STICKY_BACKGROUNDS, STICKY_COLOR_IDS, asStickyColorId, normalizeStickyOpacity, type StickyColorId } from '../shared/sticky';
import { extractThumbFromContent } from '../shared/notes';
import { preferredAppLanguage } from '../shared/lang';
import { TRANSLATIONS, resolveLanguage, isSupportedLanguage, type Language } from '../src/languages';
import { ACCENTS, getThemeVars, normalizeThemeId, resolveStoredColorIntensity } from '../src/themes';
import { parseBackupHours, parseBackupKeep, isBackupDue, backupEntryName, isBackupEntry, isBackupFile, selectBackupsToPrune, MIGRATION_BACKUP_PREFIX, DEFAULT_MIGRATION_BACKUP_KEEP, selectMigrationBackupsToPrune } from '../shared/backup';
import { DATA_FOLDER_NAME, LEGACY_DATA_FOLDER_NAME, DATA_MIGRATION_MARKER, isPristineSeedProfile, buildFileUrlRewrite } from '../shared/dataFolder';
import { formatTrayTooltip } from './tray-tooltip';
import { TRAY_PIN_TIP_DEFAULT_HEIGHT, TRAY_PIN_TIP_WIDTH, computeTrayPinTipBounds, resolveTrayPinTipHeight, shouldRememberDismissal, shouldShowAutomaticPinTip } from './trayPinTip';
import { getFactoryNotes } from '../shared/factoryNotes';
import { DEFAULT_HIDDEN_TOOLBAR_IDS } from '../shared/toolbarDefaults';
import { fitWindowToWorkArea, isVisiblyMaximized, needsPlacementCorrection } from './windowState';
import { isOnboardingTestProfile } from './testProfile';
import { TEST_PROFILE_CLEANUP_SCRIPT } from './testProfileCleanup';
import { LockKeysWorker } from './lockKeys';
import { LockKeyWatcher } from './lockKeyWatcher';
import { computeToastBounds, formatToastDisplayLabel, isLockKeyId, isPointInsideToastCard, isToastActive, LOCK_KEY_IDS, parseBooleanSetting, parseLockToastSettings, parseToastAnchor, parseToastDurationMs, parseToastMonitor, parseToastOpacity, parseToastEnabled, parseToastKeys, resolveToastAnchor, serializeToastAnchorMap, serializeToastKeys, TOAST_DURATION_PERSISTENT_MS, TOAST_WINDOW_HEIGHT, TOAST_WINDOW_WIDTH, type LockKeyChange, type LockKeyId, type RectLike, type ToastMonitor } from '../shared/toast';
import { applyWindowsSnapFallback } from './windowGestures';
import { createAttemptThrottle, PASSWORD_THROTTLE, RECOVERY_THROTTLE } from './authThrottle';
import { foldSearchText } from './noteSearch';
import { runPagedNoteSearch } from './noteSearchRunner';
import { writeJsonChunks } from './exportJson';
import { IMAGE_SCHEME, IMAGE_SCHEME_PREFIX, fromPortableImageRefs, hasLegacyImageUrls, normalizeImportedImageValue, parseImageUrl, toImageSchemeUrls, toPortableImageRefs } from './imageUrls';
import { formatDiagnosticReport } from '../shared/diagnostics';
import { toImageBuffer, normalizeNoteTimestamps, parseFolderInput, parseStickyConfigInput } from './ipcValidation';
import { formatRecoveryCode, normalizeRecoveryCode, randomByteSource } from './recoveryCode';
import { PRINT_WINDOW_WEB_PREFERENCES, withPrintContentSecurityPolicy } from './printDocument';

const starRepository = createGitHubStarAction(() => shell.openExternal('https://github.com/CyberGems/CyberNotes'));
ipcMain.handle('github:star', () => starRepository());

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// ─── Nombre de la aplicación (carpeta de datos en AppData) ────────────────
// El directorio userData se deriva del nombre de la app. package.json ya
// declara name/productName = "CyberNotes", pero lo fijamos aquí de forma
// explícita para que la carpeta de datos no dependa de cómo empaquete el
// builder ni de qué campo lea cada versión de Electron.
app.setName('CyberNotes');

// ─── Detectar si estamos en dev o producción ───────────────────────────────
const isDev = !app.isPackaged;
// Vite supplies this URL only to the Electron process it starts. A direct
// `electron .` launch uses the built renderer instead of a nonexistent server.
const useDevRenderer = isDev && Boolean(process.env.VITE_DEV_SERVER_URL);

// Attached images are always served through the privileged local scheme
// cybernotes-image://images/<name>, both in development (http origin) and in
// the packaged app (file origin). The scheme must be declared before
// app.whenReady().
protocol.registerSchemesAsPrivileged([
  {
    scheme: IMAGE_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

function getDevRendererUrl(query?: Record<string, string>): string {
  const raw = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5273';
  const match = raw.match(/^(https?):\/\/([^:/]+)(?::(\d+))?/i);
  const url = new URL(`${match?.[1] || 'http'}://${match?.[2] || 'localhost'}:${match?.[3] || '5273'}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }
  }
  return url.toString();
}

// Icon path resolution (window icon)
let iconPath = path.join(__dirname, '..', 'public', 'icon.png');
if (!isDev) {
  iconPath = path.join(app.getAppPath(), 'dist', 'icon.png');
}
if (!fs.existsSync(iconPath)) {
  const fallbackIcon = path.join(isDev ? path.join(__dirname, '..', 'public') : path.join(app.getAppPath(), 'dist'), 'icon.ico');
  if (fs.existsSync(fallbackIcon)) iconPath = fallbackIcon;
}

// Tray icon path — ICO kept for fallback, but crisp rendering uses PNG resized to tray DPI (see getTrayIcon)
let trayIconPath = path.join(
  isDev ? path.join(__dirname, '..', 'public') : path.join(app.getAppPath(), 'dist'),
  isDev ? 'icon-dev.ico' : 'icon.ico'
);
if (!fs.existsSync(trayIconPath)) {
  trayIconPath = iconPath;
}

function getTrayIcon(): string | Electron.NativeImage {
  try {
    const pngPath = isDev
      ? path.join(__dirname, '..', 'public', 'icon-dev.png')
      : path.join(app.getAppPath(), 'dist', 'icon.png');
    if (fs.existsSync(pngPath)) {
      let scale = 1;
      try { scale = screen.getPrimaryDisplay()?.scaleFactor || 1; } catch { scale = 1; }
      let size = 16;
      if (scale >= 2) size = 32;
      else if (scale >= 1.5) size = 24;
      else if (scale >= 1.25) size = 20;
      else size = 16;
      const img = nativeImage.createFromPath(pngPath);
      if (!img.isEmpty()) {
        const resized = img.resize({ width: size, height: size, quality: 'best' });
        if (!resized.isEmpty()) return resized;
      }
    }
  } catch { /* fallback to ICO */ }
  return trayIconPath;
}

// ─── bcrypt (pure JS, no nativo) ──────────────────────────────────────────
const bcrypt = require('bcryptjs');

// ─── Paths de datos ────────────────────────────────────────────────────────
// Gancho de pruebas/CI: redirige el perfil completo (BD, imágenes, backups)
// para correr la app aislada del perfil real. También permite fumar la app
// junto a una instalación de producción sin pelear por el single-instance.
if (process.env.CYBERNOTES_USER_DATA_DIR) {
  app.setPath('userData', path.resolve(process.env.CYBERNOTES_USER_DATA_DIR));
  app.setName('CyberNotes Media');
} else if (isOnboardingTestProfile({
  isDev,
  hasEnvironmentOverride: false,
  freshStart: useDevRenderer && process.env.CYBERNOTES_TEST_ONBOARDING === '1',
  requestedProfile: app.commandLine.hasSwitch('user-data-dir') ? path.resolve(app.commandLine.getSwitchValue('user-data-dir')) : '',
  onboardingProfile: path.resolve(app.getAppPath(), '.onboarding-test'),
})) {
  // Keep the named test profile's existing files untouched. A new directory
  // gives each launch its own database, browser storage, and other state.
  const temporaryProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'cybernotes-onboarding-test-'));
  app.setPath('userData', temporaryProfile);
  app.setPath('sessionData', temporaryProfile);
  app.once('quit', () => {
    const cleanup = spawn(process.execPath, ['-e', TEST_PROFILE_CLEANUP_SCRIPT, '--', temporaryProfile, String(process.pid), os.tmpdir()], {
      detached: true,
      windowsHide: true,
      stdio: 'ignore',
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    });
    cleanup.on('error', error => console.error('Could not start test profile cleanup:', error));
    cleanup.unref();
  });
}
const userDataPath = app.getPath('userData');
const dbPath = path.join(userDataPath, 'cybernotes.db');
const imagesPath = path.join(userDataPath, 'images');
const vault = new Vault(userDataPath, require('better-sqlite3'), path.join(
  app.isPackaged ? path.join(process.resourcesPath, 'sqlcipher') : path.join(app.getAppPath(), 'node_modules/.cybernotes-sqlcipher/runtime'),
  'better_sqlite3.node',
));

function readImage(file: string) {
  const bytes = fs.readFileSync(file);
  if (!vault.meta) return bytes;
  if (!vault.key) throw Error('Locked');
  return imageBytes(vault.key, path.basename(file), bytes, false);
}

function writeImage(file: string, bytes: Buffer) {
  if (vault.meta && !vault.key) throw Error('Locked');
  fs.writeFileSync(file, vault.key ? imageBytes(vault.key, path.basename(file), bytes, true) : bytes);
}

const DEFAULT_BACKUPS_DIR = path.join(userDataPath, 'backups');

// ─── Imágenes adjuntas: esquema cybernotes-image ───────────────────────────
// The database and the renderer share one canonical reference:
// cybernotes-image://images/<name>. Attached files stay in userData/images and
// the main process serves them through a privileged local scheme, so the
// renderer can load them from any origin (dev http:// or packaged file://).
// Rows written by older versions still hold absolute file:///…/images/<name>
// references; migrateImageUrlsToScheme() rewrites them once at startup after
// keeping a safety copy of the database.
const IMAGE_URL_MIGRATION_FLAG = 'image_scheme_migrated';
const MIGRATION_BACKUPS_DIR = 'migration-backups';

async function backupDatabaseBeforeImageMigration(): Promise<void> {
  const dir = path.join(userDataPath, MIGRATION_BACKUPS_DIR);
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = path.join(dir, `${MIGRATION_BACKUP_PREFIX}${stamp}.db`);
  try {
    if (vault.meta) {
      const checkpoint = db.pragma('wal_checkpoint(TRUNCATE)')[0];
      if (checkpoint.busy) throw Error('Database busy');
      fs.copyFileSync(dbPath, dest, fs.constants.COPYFILE_EXCL);
      return;
    }
    await db.backup(dest);
    return;
  } catch (err) {
    if (vault.meta) throw err;
    writeLog('warn', `[images] db.backup() failed before image URL migration, copying the database file: ${err instanceof Error ? err.message : String(err)}`);
  }
  db.pragma('wal_checkpoint(TRUNCATE)');
  fs.copyFileSync(dbPath, dest);
}

/** Keeps only the newest safety copies left by the image URL migration. */
function pruneMigrationBackups(): void {
  const dir = path.join(userDataPath, MIGRATION_BACKUPS_DIR);
  if (!fs.existsSync(dir)) return;
  try {
    for (const old of selectMigrationBackupsToPrune(fs.readdirSync(dir), DEFAULT_MIGRATION_BACKUP_KEEP)) {
      try {
        fs.unlinkSync(path.join(dir, old));
      } catch {
        /* conserva la copia */
      }
    }
  } catch (err) {
    writeLog('warn', `[images] migration backup prune failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function migrateImageUrlsToScheme(): Promise<void> {
  if (!db) return;
  const flag = queryGet('SELECT value FROM settings WHERE key = ?', [IMAGE_URL_MIGRATION_FLAG]);
  if (flag?.value === 'true') return;
  const legacyLike = '%file:///%images/%';
  const targets: Array<{ table: string; pk: string; cols: string[] }> = [
    { table: 'notes', pk: 'id', cols: ['content', 'preview', 'thumb'] },
    { table: 'note_revisions', pk: 'id', cols: ['content'] },
    { table: 'note_drafts', pk: 'note_id', cols: ['content'] },
  ];
  type RowUpdate = { table: string; pk: string; id: any; cols: string[]; values: string[] };
  const updates: RowUpdate[] = [];
  for (const target of targets) {
    const where = target.cols.map(col => `${col} LIKE ?`).join(' OR ');
    const rows = queryAll(
      `SELECT ${target.pk} AS pk, ${target.cols.join(', ')} FROM ${target.table} WHERE ${where}`,
      target.cols.map(() => legacyLike),
    );
    for (const row of rows) {
      const cols: string[] = [];
      const values: string[] = [];
      for (const col of target.cols) {
        const value = row[col];
        if (typeof value !== 'string' || !hasLegacyImageUrls(value)) continue;
        const next = toImageSchemeUrls(value);
        if (next === value) continue;
        cols.push(col);
        values.push(next);
      }
      if (cols.length > 0) updates.push({ table: target.table, pk: target.pk, id: row.pk, cols, values });
    }
  }
  let nextBgImage: string | null = null;
  const bgRow = queryGet('SELECT value FROM settings WHERE key = ? AND value LIKE ?', ['bg_image', legacyLike]);
  if (bgRow && typeof bgRow.value === 'string' && hasLegacyImageUrls(bgRow.value)) {
    const next = toImageSchemeUrls(bgRow.value);
    if (next !== bgRow.value) nextBgImage = next;
  }
  if (updates.length === 0 && nextBgImage === null) {
    runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [IMAGE_URL_MIGRATION_FLAG, 'true']);
    return;
  }

  // Never rewrite stored rows without a safety copy of the database first.
  await backupDatabaseBeforeImageMigration();

  const tx = db.transaction(() => {
    for (const update of updates) {
      const sets = update.cols.map(col => `${col} = ?`).join(', ');
      db.prepare(`UPDATE ${update.table} SET ${sets} WHERE ${update.pk} = ?`).run(...update.values, update.id);
    }
    if (nextBgImage !== null) {
      runQuery("UPDATE settings SET value = ? WHERE key = 'bg_image'", [nextBgImage]);
    }
    runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [IMAGE_URL_MIGRATION_FLAG, 'true']);
  });
  tx();
  writeLog('info', `[images] image URL migration to ${IMAGE_SCHEME}://: rows=${updates.length}, bg_image=${nextBgImage !== null ? 1 : 0}`);
}

function registerImageProtocol(): void {
  protocol.handle(IMAGE_SCHEME, async (request) => {
    if (sessionLocked) return new Response(null, { status: 403 });
    try {
      const name = parseImageUrl(request.url);
      if (!name) return new Response('Not found', { status: 404 });
      const root = path.resolve(imagesPath);
      const filePath = path.resolve(root, name);
      if (path.dirname(filePath) !== root || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        return new Response('Not found', { status: 404 });
      }
      const response = vault.meta
        ? new Response(new Uint8Array(readImage(filePath)), { headers: {
          'Content-Type': PRINT_IMAGE_MIME[path.extname(name).slice(1).toLowerCase()] || 'application/octet-stream',
          'Cache-Control': 'no-store',
        } })
        : await net.fetch(pathToFileURL(filePath).toString());
      // If an SVG is opened directly as a document, this CSP sandbox stops
      // its scripts and remote loads; the nosniff header keeps the extension
      // from being reinterpreted.
      const headers = new Headers(response.headers);
      headers.set('X-Content-Type-Options', 'nosniff');
      headers.set('Content-Security-Policy', "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox");
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

// ─── Migración de la carpeta de datos (cyber-notes → CyberNotes) ──────────
// El directorio userData venía del package.json#name = "cyber-notes". Al
// cambiarlo a "CyberNotes" la carpeta antigua queda huérfana; su contenido se
// traslada a la nueva para que los usuarios conserven notas, imágenes y
// respaldos. Se ejecuta una vez por perfil: si el destino ya tiene datos de
// usuario no se toca nada, y si solo tiene contenido demo recién sembrado
// (arranque previo con la migración fallida) es descartado y reemplazado.
// La carpeta antigua nunca se borra: queda como respaldo si algo falla.

/** Mueve una carpeta; si está en uso (app vieja abierta), la copia. */
function moveOrCopyDir(src: string, dest: string): void {
  if (!fs.existsSync(src)) return;
  try {
    if (!fs.existsSync(dest)) {
      fs.renameSync(src, dest);
      return;
    }
    // Destino existente y vacío: renombrar encima es seguro e instantáneo.
    if (fs.readdirSync(dest).length === 0) {
      fs.rmdirSync(dest);
      fs.renameSync(src, dest);
      return;
    }
  } catch { /* en uso o multi-volumen: copiar */ }
  fs.cpSync(src, dest, { recursive: true, force: true });
}

function copyDirMerge(src: string, dest: string): void {
  if (!fs.existsSync(src)) return;
  try {
    fs.cpSync(src, dest, { recursive: true, force: true });
  } catch { /* la continuidad de estos archivos no es crítica */ }
}

/** Snapshot consistente de la BD legacy (tolera la app antigua abierta en WAL). */
async function backupLegacyDatabase(legacyDb: string, targetDb: string): Promise<void> {
  const Database = require('better-sqlite3');
  let src: any = null;
  try {
    src = new Database(legacyDb);
    src.pragma('busy_timeout = 5000');
    await src.backup(targetDb);
    return;
  } catch (err) {
    writeLog('warn', `[migration] db.backup() falló, se copia el archivo directamente: ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    try { src?.close(); } catch { /* ignore */ }
  }
  // Último recurso: copia directa de db+wal+shm (unidad de un solo bloque).
  for (const suffix of ['', '-wal', '-shm']) {
    const from = legacyDb + suffix;
    if (fs.existsSync(from)) fs.copyFileSync(from, targetDb + suffix);
  }
}

/** Reescribe las URLs file:/// que apuntaban a la carpeta antigua. */
function rewriteLegacyFileUrls(legacyDir: string): void {
  const { from, to } = buildFileUrlRewrite(legacyDir, userDataPath);
  const targets: Array<[string, string]> = [
    ['notes', 'content'],
    ['notes', 'thumb'],
    ['note_revisions', 'content'],
    ['note_drafts', 'content'],
  ];
  const Database = require('better-sqlite3');
  const migratedDb = new Database(dbPath);
  try {
    migratedDb.pragma('busy_timeout = 5000');
    let rows = 0;
    for (const [table, col] of targets) {
      const row = migratedDb.prepare(`SELECT COUNT(*) AS c FROM ${table} WHERE ${col} LIKE ?`).get(`%${from}%`);
      if (!row?.c) continue;
      migratedDb.prepare(`UPDATE ${table} SET ${col} = REPLACE(${col}, ?, ?) WHERE ${col} LIKE ?`).run(from, to, `%${from}%`);
      rows += row.c;
    }
    // Respaldo personalizado apuntando a la carpeta vieja: vuelve al default.
    const legacyBackupsPosix = path.join(legacyDir, 'backups').replace(/\\/g, '/').toLowerCase();
    migratedDb.prepare("DELETE FROM settings WHERE key = 'backup_folder' AND LOWER(REPLACE(value, '\\', '/')) = ?").run(legacyBackupsPosix);
    if (rows > 0) {
      writeLog('info', `[migration] Reescritas ${rows} fila(s) con URLs de la carpeta antigua`);
    }
  } finally {
    migratedDb.close();
  }
}

async function migrateLegacyDataFolder(): Promise<void> {
  // Solo aplica con el perfil predeterminado: con CYBERNOTES_USER_DATA_DIR
  // (pruebas/CI) la ruta vieja sería la del usuario real y no se toca.
  if (process.env.CYBERNOTES_USER_DATA_DIR) return;
  if (userDataPath !== path.join(app.getPath('appData'), DATA_FOLDER_NAME)) return;
  const legacyDir = path.join(app.getPath('appData'), LEGACY_DATA_FOLDER_NAME);
  if (!fs.existsSync(legacyDir) || fs.existsSync(path.join(userDataPath, DATA_MIGRATION_MARKER))) return;
  const legacyDb = path.join(legacyDir, 'cybernotes.db');
  if (!fs.existsSync(legacyDb)) return;

  try {
    // El destino puede existir vacío (renombre fallido en un arranque previo)
    // o con contenido demo recién sembrado. En ambos casos los datos reales
    // están en la carpeta legacy y deben ganar; si el destino ya guarda notas
    // de usuario, no se toca nada y se avisa dónde quedó la carpeta antigua.
    let replaceTarget = false;
    if (fs.existsSync(dbPath)) {
      const Database = require('better-sqlite3');
      let probe: any = null;
      try {
        probe = new Database(dbPath);
        const ids: string[] = probe.prepare('SELECT id FROM notes').all().map((r: any) => r.id);
        replaceTarget = isPristineSeedProfile(ids);
      } catch (probeErr) {
        // BD ilegible en destino: no se arriesga nada; el aviso queda en el log.
        writeLog('warn', `[migration] No se pudo leer el perfil destino para decidir la migración: ${probeErr instanceof Error ? probeErr.message : String(probeErr)}`);
      } finally {
        try { probe?.close(); } catch { /* ignore */ }
      }
      if (!replaceTarget) {
        writeLog('warn', `[migration] ${LEGACY_DATA_FOLDER_NAME} tiene datos pero ${DATA_FOLDER_NAME} ya guarda un perfil con notas; nada se movió. Carpeta antigua conservada en: ${legacyDir}`);
        return;
      }
    }

    if (replaceTarget) {
      // Perfil demo: descartar su BD y sus imágenes/respaldos vacíos para
      // que la migración entre en una carpeta limpia.
      for (const suffix of ['', '-wal', '-shm']) {
        try { fs.rmSync(dbPath + suffix, { force: true }); } catch { /* ignore */ }
      }
      try { fs.rmSync(imagesPath, { recursive: true, force: true }); } catch { /* ignore */ }
      try { fs.rmSync(DEFAULT_BACKUPS_DIR, { recursive: true, force: true }); } catch { /* ignore */ }
    }

    // Imágenes y respaldos: renombrar (instantáneo, mismo volumen) y, si la
    // carpeta está en uso, copiar. Logs y diccionarios: solo continuidad.
    moveOrCopyDir(path.join(legacyDir, 'images'), imagesPath);
    moveOrCopyDir(path.join(legacyDir, 'backups'), DEFAULT_BACKUPS_DIR);
    copyDirMerge(path.join(legacyDir, 'logs'), path.join(userDataPath, 'logs'));
    copyDirMerge(path.join(legacyDir, 'Dictionaries'), path.join(userDataPath, 'Dictionaries'));
    for (const name of ['.updaterId', 'Custom Dictionary.txt', 'Custom Dictionary.txt.backup']) {
      const src = path.join(legacyDir, name);
      const dest = path.join(userDataPath, name);
      if (fs.existsSync(src) && !fs.existsSync(dest)) {
        try { fs.copyFileSync(src, dest); } catch { /* ignore */ }
      }
    }

    await backupLegacyDatabase(legacyDb, dbPath);
    rewriteLegacyFileUrls(legacyDir);
    fs.writeFileSync(path.join(userDataPath, DATA_MIGRATION_MARKER), new Date().toISOString());
    writeLog('info', `[migration] Datos migrados de ${legacyDir} a ${userDataPath}`);
  } catch (err) {
    // La migración jamás impide el arranque: si falla, el perfil nuevo queda
    // como esté y los datos siguen intactos en la carpeta antigua.
    writeLog('error', `[migration] Falló la migración de datos: ${err instanceof Error ? err.stack || err.message : String(err)}`);
  }
}

/**
 * Carpeta destino de los respaldos automáticos. Por defecto userData/backups,
 * personalizable con el ajuste backup_folder (ruta absoluta). Se lee en cada
 * uso: cambiar el ajuste en Ajustes aplica al siguiente respaldo sin reinicio.
 */
function getBackupsDir(): string {
  try {
    const row = queryGet("SELECT value FROM settings WHERE key = 'backup_folder'");
    const custom = typeof row?.value === 'string' ? row.value.trim() : '';
    if (custom && path.isAbsolute(custom)) return custom;
  } catch {
    /* BD no lista (arranque temprano): usar el default */
  }
  return DEFAULT_BACKUPS_DIR;
}
initLogger(userDataPath);

// ─── uuid ─────────────────────────────────────────────────────────────────
const { v4: uuidv4 } = require('uuid');

// ─── SQLite (better-sqlite3, archivo nativo con WAL) ─────────────────────
// Persistencia incremental: cada transacción escribe solo las páginas sucias
// al archivo. Sustituye a sql.js, que re-serializaba la base completa en cada
// guardado y bloqueaba el proceso principal mientras trabajaba el editor.
let db: any = null;

/** Columnas ligeras para listados (sin content HTML completo). */
const NOTE_META_COLS = 'id, folder_id, title, preview, thumb, pinned, created_at, updated_at, deleted_at';
const TRASH_RETENTION_DAYS = 30;

function assertSqlIdentifier(identifier: string): void {
  if (!/^[a-z_][a-z0-9_]*$/.test(identifier)) throw new Error(`Unsafe SQL identifier: ${identifier}`);
}

function ensureColumn(table: string, column: string, typeSql: string) {
  // Table and column names are identifiers and cannot be bound as parameters;
  // keep them restricted to internal snake_case literals.
  assertSqlIdentifier(table);
  assertSqlIdentifier(column);
  const cols = queryAll(`PRAGMA table_info(${table})`);
  if (!cols.some((c: any) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${typeSql}`);
  }
}

// ─── Migración única: imágenes base64 → archivos en images/ ──────────────
// El HTML de notas y revisiones podía incrustar imágenes como data:URL
// base64 (pegado directo en el editor). Eso inflaba la base: cada imagen se
// duplicaba en cada snapshot de revisión. Esta pasada extrae cada imagen a
// images/ (deduplicada por hash SHA-1 del binario) y deja solo la URL file:.
const BASE64_IMAGE_RE = /data:image\/([a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)/g;

function sniffImageExt(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return 'gif';
  if (buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return 'webp';
  const head = buf.slice(0, 200).toString('utf8').trim().toLowerCase();
  if (head.startsWith('<svg') || head.startsWith('<?xml')) return 'svg';
  return null;
}

function migrateBase64ImagesToFiles(): void {
  if (!db) return;
  const flag = queryGet("SELECT value FROM settings WHERE key = 'base64_images_migrated'");
  if (flag?.value === 'true') return;
  if (!fs.existsSync(imagesPath)) fs.mkdirSync(imagesPath, { recursive: true });

  const fileUrlFor = new Map<string, string>();
  const REJECTED = '\u0000rejected';
  let filesWritten = 0;

  const toFileUrl = (dataUrl: string): string | null => {
    const cached = fileUrlFor.get(dataUrl);
    if (cached !== undefined) return cached === REJECTED ? null : cached;
    const m = /^data:image\/([a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!m) {
      fileUrlFor.set(dataUrl, REJECTED);
      return null;
    }
    let buf: Buffer;
    try {
      buf = Buffer.from(m[2], 'base64');
    } catch {
      fileUrlFor.set(dataUrl, REJECTED);
      return null;
    }
    const ext = sniffImageExt(buf);
    if (!ext || buf.length === 0 || buf.length > IMAGE_MAX_BYTES) {
      fileUrlFor.set(dataUrl, REJECTED);
      return null;
    }
    const hash = crypto.createHash('sha1').update(buf).digest('hex');
    const dest = path.join(imagesPath, `${hash}.${ext}`);
    if (!fs.existsSync(dest)) {
      writeImage(dest, buf);
      filesWritten++;
    }
    const url = `${IMAGE_SCHEME_PREFIX}${path.basename(dest)}`;
    fileUrlFor.set(dataUrl, url);
    return url;
  };

  const migrateColumn = (table: string, pkCol: string, col: string): number => {
    const rows = queryAll(`SELECT ${pkCol} AS pk, ${col} AS val FROM ${table} WHERE ${col} LIKE '%data:image/%'`);
    const updates: Array<{ pk: any; next: string }> = [];
    for (const row of rows) {
      const val: string = row.val ?? '';
      if (!val.includes('data:image/')) continue;
      const next = val.replace(BASE64_IMAGE_RE, (full: string) => toFileUrl(full) ?? full);
      if (next !== val) updates.push({ pk: row.pk, next });
    }
    if (updates.length > 0) {
      const tx = db.transaction((batch: Array<{ pk: any; next: string }>) => {
        for (const u of batch) {
          db.prepare(`UPDATE ${table} SET ${col} = ? WHERE ${pkCol} = ?`).run(u.next, u.pk);
        }
      });
      tx(updates);
    }
    return updates.length;
  };

  const notesUpdated = migrateColumn('notes', 'id', 'content');
  const notesThumbs = migrateColumn('notes', 'id', 'thumb');
  const revisionsUpdated = migrateColumn('note_revisions', 'id', 'content');
  const draftsUpdated = migrateColumn('note_drafts', 'note_id', 'content');

  runQuery("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", ['base64_images_migrated', 'true']);
  if (notesUpdated + notesThumbs + revisionsUpdated + draftsUpdated > 0) {
    // Reclama el espacio liberado por los blobs embebidos (una sola vez).
    db.exec('VACUUM');
  }
  writeLog('info', `[images] base64 migration: notes=${notesUpdated} thumbs=${notesThumbs} revisions=${revisionsUpdated} drafts=${draftsUpdated}, files=${filesWritten}`);
}

async function initDatabase() {
  // better-sqlite3 abre (o crea) el archivo directamente; el esquema y las
  // migraciones de columnas se ejecutan igual que antes.
  const Database = require('better-sqlite3');
  const isNewProfile = !fs.existsSync(dbPath);
  const sealed = vault.meta && !vault.key;
  db = sealed ? new Database(':memory:') : vault.key ? vault.open(vault.key) : new Database(dbPath);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  // NORMAL en WAL: durable ante caída de la app; el único riesgo de pérdida
  // es un corte de luz en el preciso instante de un checkpoint (aceptable,
  // el auto-backup cubre el resto).
  db.pragma('synchronous = NORMAL');
  db.pragma('busy_timeout = 3000');
  db.pragma('cache_size = -8000');
  try {
    // Full startup integrity check; a broken database is logged instead of
    // surfacing later as cryptic query failures.
    const check = db.pragma('integrity_check') as Array<Record<string, string>>;
    const result = check?.[0] ? Object.values(check[0])[0] : 'ok';
    if (result !== 'ok') writeLog('error', `[db] integrity_check: ${JSON.stringify(check).slice(0, 1000)}`);
  } catch (err) {
    writeLog('warn', `[db] integrity_check failed to run: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Crear tablas si no existen
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS folders (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      icon       TEXT DEFAULT '📁',
      color      TEXT DEFAULT '#7c3aed',
      sort_order INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notes (
      id         TEXT PRIMARY KEY,
      folder_id  TEXT,
      title      TEXT NOT NULL DEFAULT 'Nueva nota',
      content    TEXT NOT NULL DEFAULT '',
      preview    TEXT DEFAULT '',
      thumb      TEXT DEFAULT '',
      pinned     INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS note_drafts (
      note_id         TEXT PRIMARY KEY REFERENCES notes(id) ON DELETE CASCADE,
      title           TEXT NOT NULL,
      content         TEXT NOT NULL,
      base_updated_at TEXT NOT NULL,
      updated_at      TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sticky_notes (
      note_id     TEXT PRIMARY KEY REFERENCES notes(id) ON DELETE CASCADE,
      x           INTEGER,
      y           INTEGER,
      width       INTEGER DEFAULT 320,
      height      INTEGER DEFAULT 360,
      pinned_top  INTEGER DEFAULT 1,
      color       TEXT DEFAULT 'electric-blue',
      opacity     REAL DEFAULT 1,
      is_open     INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS usage_days (
      day   TEXT PRIMARY KEY,
      opens INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS note_revisions (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      note_id    TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
      title      TEXT NOT NULL DEFAULT '',
      content    TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_note_revisions_note ON note_revisions (note_id, id DESC);

    CREATE TABLE IF NOT EXISTS access_log (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      event      TEXT NOT NULL,
      detail     TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_access_log_created ON access_log (created_at DESC);
  `);

  if (sealed && vault.meta) {
    // Only appearance preferences are available before authentication.
    for (const [key, value] of Object.entries({ language: vault.meta.language, theme: vault.meta.theme, auth_method: 'password' })) {
      runQuery('INSERT INTO settings (key, value) VALUES (?, ?)', [key, value]);
    }
    return;
  }
  // A missing preference in an existing profile means the legacy selection,
  // not consent to replace it with today's defaults.
  if (isNewProfile) {
    runQuery('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', ['toolbar_hidden_ids', JSON.stringify(DEFAULT_HIDDEN_TOOLBAR_IDS)]);
    runQuery('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', ['onboarding_pending', 'true']);
    let systemLanguages: string[] = [];
    try { systemLanguages = app.getPreferredSystemLanguages(); } catch { /* use English */ }
    runQuery('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', ['language', preferredAppLanguage(systemLanguages)]);
  }

  // Migración: DBs antiguas sin columnas nuevas o sticky_notes
  ensureColumn('notes', 'thumb', "TEXT DEFAULT ''");
  ensureColumn('notes', 'deleted_at', 'TEXT');
  ensureColumn('sticky_notes', 'pinned_top', "INTEGER DEFAULT 1");
  ensureColumn('sticky_notes', 'color', "TEXT DEFAULT 'electric-blue'");
  ensureColumn('sticky_notes', 'opacity', "REAL DEFAULT 1");
  ensureColumn('sticky_notes', 'zoom', 'REAL DEFAULT 1.0');
  ensureColumn('sticky_notes', 'is_open', "INTEGER DEFAULT 1");
  // Older profiles predate the foreign keys declared above; remove rows that
  // can no longer belong to any note so foreign_key_check stays clean.
  runQueryBatch([
    { sql: 'DELETE FROM note_drafts WHERE note_id NOT IN (SELECT id FROM notes)' },
    { sql: 'DELETE FROM sticky_notes WHERE note_id NOT IN (SELECT id FROM notes)' },
    { sql: 'DELETE FROM note_revisions WHERE note_id NOT IN (SELECT id FROM notes)' },
  ]);
  try {
    const fkIssues = db.pragma('foreign_key_check');
    if (Array.isArray(fkIssues) && fkIssues.length > 0) {
      writeLog('warn', `[db] foreign_key_check: ${JSON.stringify(fkIssues).slice(0, 1000)}`);
    }
  } catch (err) {
    writeLog('warn', `[db] foreign_key_check failed to run: ${err instanceof Error ? err.message : String(err)}`);
  }
  purgeOldTrash();

  // Rellenar miniaturas de notas existentes (una sola vez / solo filas vacías)
  backfillNoteThumbs();

  // Factory notes are created after a new user chooses their language.
  // Existing and deliberately emptied profiles are never reseeded here.

  // Migración única: imágenes base64 embebidas → archivos en images/
  try {
    migrateBase64ImagesToFiles();
  } catch (err) {
    writeLog('error', `base64 image migration failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Migración única: referencias file:///…/images/<name> → esquema de la app
  try {
    await migrateImageUrlsToScheme();
  } catch (err) {
    writeLog('error', `image URL migration failed: ${err instanceof Error ? err.message : String(err)}`);
  }
  pruneMigrationBackups();
  pruneImportBackups();

  // Carpeta de imágenes
  if (!fs.existsSync(imagesPath)) {
    fs.mkdirSync(imagesPath, { recursive: true });
  }
}

function seedInitialDemoContent() {
  const langVal = queryGet('SELECT value FROM settings WHERE key = ?', ['language']);
  // The first profile is seeded before the renderer applies the stored value,
  // so resolve from it and fall back to the OS locale.
  const language: Language = langVal ? resolveLanguage(langVal.value) : resolveLanguage(app.getLocale());
  const now = new Date().toISOString();
  // INSERT OR IGNORE also makes an explicit restoration safe for existing notes.
  db.transaction(() => {
    for (const [id, name, icon, color, order] of [
      ['folder-getting-started', TRANSLATIONS[language].main.gettingStartedFolder, 'rocket', '#7c3aed', 0],
      ['folder-cybergems', 'CyberGems Suite', 'layers', '#06b6d4', 1],
    ]) {
      runQuery('INSERT OR IGNORE INTO folders (id, name, icon, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)', [id, name, icon, color, order, now]);
    }
    for (const note of getFactoryNotes(language)) {
      if (queryGet('SELECT id FROM notes WHERE id = ?', [note.id])) continue;
      runQuery('INSERT INTO notes (id, folder_id, title, content, preview, thumb, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [note.id, note.folderId, note.title, note.content, note.preview, '', note.pinned, now, now]);
      if (note.floating) {
        runQuery('INSERT INTO sticky_notes (note_id, x, y, width, height, pinned_top, color, opacity, is_open) VALUES (?, NULL, NULL, 340, 400, 1, ?, ?, 1)', [note.id, DEFAULT_STICKY_COLOR, DEFAULT_STICKY_OPACITY]);
      }
    }
    runQuery('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', ['open_note_ids', JSON.stringify(['welcome-note', 'quickstart-note', 'cybergems-suite-note'])]);
    runQuery('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', ['last_note_id', 'welcome-note']);
  })();
}

/** Backfill de thumb sin re-guardar cada nota en el editor. */
function backfillNoteThumbs() {
  if (!db) return;
  const rows = queryAll(
    `SELECT id, content FROM notes
     WHERE (thumb IS NULL OR thumb = '')
       AND content IS NOT NULL AND content != ''
       AND (content LIKE '%<img%' OR content LIKE '%"type":"image"%' OR content LIKE '%"type": "image"%')`
  );
  if (rows.length === 0) return;

  let updated = 0;
  for (const row of rows) {
    const thumb = extractThumbFromContent(row.content);
    if (!thumb) continue;
    db.prepare('UPDATE notes SET thumb = ? WHERE id = ?').run(thumb, row.id);
    updated++;
  }
  if (updated > 0) {
    console.log(`[CyberNotes] Backfilled thumbs for ${updated} note(s)`);
  }
}

// ─── Helper: query → array de objetos ─────────────────────────────────────
// Caché de prepared statements: better-sqlite3 reutiliza el compilado, lo que
// abarata los handlers calientes (settings, autosave, drafts).
const stmtCache = new Map<string, any>();
function cachedStmt(sql: string): any {
  let stmt = stmtCache.get(sql);
  if (!stmt) {
    stmt = db.prepare(sql);
    stmtCache.set(sql, stmt);
  }
  return stmt;
}

function queryAll(sql: string, params: any[] = []): any[] {
  if (!db) throw new Error('Base de datos no inicializada');
  return cachedStmt(sql).all(...params);
}

function queryGet(sql: string, params: any[] = []): any | null {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

/** Ejecuta SQL en el archivo (WAL persiste automáticamente; no hay flush manual). */
function runQuery(sql: string, params: any[] = []) {
  if (!db) throw new Error('Base de datos no inicializada');
  cachedStmt(sql).run(...params);
}

/** Varias mutaciones en una sola transacción atómica. */
const runQueryBatchTx = (ops: Array<{ sql: string; params?: any[] }>) => {
  for (const op of ops) {
    cachedStmt(op.sql).run(...(op.params ?? []));
  }
};
function runQueryBatch(ops: Array<{ sql: string; params?: any[] }>) {
  if (!db) throw new Error('Base de datos no inicializada');
  db.transaction(runQueryBatchTx)(ops);
}

function purgeOldTrash(): void {
  const cutoff = new Date(Date.now() - TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const expired = queryAll('SELECT id FROM notes WHERE deleted_at IS NOT NULL AND deleted_at < ?', [cutoff]);
  if (expired.length === 0) return;

  const ops = expired.flatMap((row: any) => [
    { sql: 'DELETE FROM sticky_notes WHERE note_id = ?', params: [row.id] },
    { sql: 'DELETE FROM note_drafts WHERE note_id = ?', params: [row.id] },
    { sql: 'DELETE FROM note_revisions WHERE note_id = ?', params: [row.id] },
    { sql: 'DELETE FROM notes WHERE id = ? AND deleted_at IS NOT NULL', params: [row.id] },
  ]);
  runQueryBatch(ops);
  console.log(`[CyberNotes] Purged ${expired.length} expired trash note(s)`);
}

// ─── Estadísticas de uso (100% locales, opcionales) ─────────────────────────
// Un renglón por día con aperturas. Todo lo demás (rachas, totales, palabras)
// se deriva al consultar. Si el usuario lo desactiva, no se registra nada.
function localDayString(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function isUsageStatsEnabled(): boolean {
  try {
    const row = queryGet('SELECT value FROM settings WHERE key = ?', ['usage_stats_enabled']);
    return !row || row.value !== 'false';
  } catch {
    return true;
  }
}

function recordAppOpen(): void {
  try {
    if (!db || !isUsageStatsEnabled()) return;
    const day = localDayString(new Date());
    // INSERT + UPDATE separados (compatible con cualquier SQLite, sin UPSERT).
    runQuery('INSERT OR IGNORE INTO usage_days (day, opens) VALUES (?, 0)', [day]);
    runQuery('UPDATE usage_days SET opens = opens + 1 WHERE day = ?', [day]);
  } catch {
    /* nunca romper el arranque por estadísticas */
  }
}

function recordUnlock(): void {
  try {
    if (!db || !isUsageStatsEnabled()) return;
    incrementUsageCounter('unlock_count');
  } catch {
    /* nunca romper el desbloqueo por estadísticas */
  }
}

const USAGE_TOTAL_KEYS = [
  'unlock_count', 'notes_created_total', 'stickies_created_total', 'words_written_total',
] as const;
const FIRST_OPEN_KEY = 'usage_first_open';

/** Persist the first open date apart from the purgeable counters so a statistics
 *  reset never turns "In use since" into a dash. Existing profiles inherit the
 *  earliest recorded usage day. */
function ensureFirstOpen(): void {
  try {
    if (!db || queryGet('SELECT value FROM settings WHERE key = ?', [FIRST_OPEN_KEY])) return;
    const row = queryGet('SELECT MIN(day) AS day FROM usage_days') as { day: string | null } | undefined;
    const day = row?.day && /^\d{4}-\d{2}-\d{2}$/.test(row.day) ? row.day : localDayString(new Date());
    runQuery('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [FIRST_OPEN_KEY, day]);
  } catch {
    /* statistics must never break startup */
  }
}

/** Atomic increment of a cumulative counter (single SQL UPDATE, no read-modify-write race). */
function incrementUsageCounter(key: string, delta = 1): void {
  try {
    if (!db || !isUsageStatsEnabled() || delta <= 0) return;
    runQuery('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [key, '0']);
    runQuery('UPDATE settings SET value = CAST(CAST(value AS INTEGER) + ? AS TEXT) WHERE key = ?', [delta, key]);
  } catch {
    /* statistics must never break note creation or editing */
  }
}

/** One-time baseline for existing installations: current words in all notes. */
function ensureWordsWrittenBaseline(): void {
  try {
    if (!db || !isUsageStatsEnabled()) return;
    if (queryGet('SELECT value FROM settings WHERE key = ?', ['words_written_baseline_done'])) return;
    const rows = queryAll('SELECT content FROM notes') as { content: string }[];
    const total = rows.reduce((acc, n) => acc + stripHtmlToWords(n.content).length, 0);
    runQueryBatch([
      { sql: 'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', params: ['words_written_total', String(total)] },
      { sql: 'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', params: ['words_written_baseline_done', '1'] },
    ]);
  } catch {
    /* statistics must never break startup */
  }
}

// ─── Registro de accesos (mínimo: últimos 50 eventos de bloqueo) ────────────
// Desbloqueos OK/fallidos, bloqueos automáticos y cambios de clave. Solo
// metadatos (sin secretos); un fallo de log jamás rompe el flujo de auth.
const ACCESS_LOG_KEEP = 50;

function isAccessLogEnabled(): boolean {
  try {
    if (!db) return true;
    const row = queryGet('SELECT value FROM settings WHERE key = ?', ['access_log_enabled']);
    return !row || row.value !== 'false';
  } catch {
    return true;
  }
}

function recordAccessEvent(event: string, detail = ''): void {
  try {
    if (!db || !isAccessLogEnabled()) return;
    runQuery('INSERT INTO access_log (event, detail, created_at) VALUES (?, ?, ?)', [
      event,
      detail.slice(0, 120),
      new Date().toISOString(),
    ]);
    runQuery('DELETE FROM access_log WHERE id NOT IN (SELECT id FROM access_log ORDER BY id DESC LIMIT ?)', [
      ACCESS_LOG_KEEP,
    ]);
  } catch {
    /* logging must never break auth */
  }
}

function stripHtmlToWords(html: unknown): string[] {
  if (typeof html !== 'string' || !html) return [];
  const noImages = html.replace(/<img\b[^>]*>/gi, ' ');
  const text = noImages.replace(/<[^>]*>/g, ' ');
  return text.split(/\s+/).filter(Boolean);
}

function computeUsageStats() {
  const dayRows = queryAll('SELECT day, opens FROM usage_days ORDER BY day ASC') as { day: string; opens: number }[];
  const days = dayRows.map((r) => r.day);
  const daySet = new Set(days);
  const totalOpens = dayRows.reduce((acc, r) => acc + (Number(r.opens) || 0), 0);

  const toDate = (dayStr: string) => {
    const [y, m, d] = dayStr.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  };
  const todayStr = localDayString(new Date());
  const stepBack = (dayStr: string) => {
    const d = toDate(dayStr);
    d.setDate(d.getDate() - 1);
    return localDayString(d);
  };

  let currentStreak = 0;
  let cursor = daySet.has(todayStr) ? todayStr : stepBack(todayStr);
  while (daySet.has(cursor)) {
    currentStreak++;
    cursor = stepBack(cursor);
  }

  let longestStreak = 0;
  let run = 0;
  let prev = '';
  for (const day of days) {
    if (prev) {
      const expected = toDate(prev);
      expected.setDate(expected.getDate() + 1);
      run = localDayString(expected) === day ? run + 1 : 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prev = day;
  }

  const totalValue = (key: string) => {
    const row = queryGet('SELECT value FROM settings WHERE key = ?', [key]);
    return row ? Math.max(0, Number(row.value) || 0) : 0;
  };

  const firstOpenRow = queryGet('SELECT value FROM settings WHERE key = ?', [FIRST_OPEN_KEY]);
  const storedFirstOpen = typeof firstOpenRow?.value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(firstOpenRow.value)
    ? firstOpenRow.value
    : null;

  return {
    firstOpen: storedFirstOpen ?? (days.length > 0 ? days[0] : null),
    totalOpens,
    activeDays: days.length,
    currentStreak,
    longestStreak,
    totalUnlocks: totalValue('unlock_count'),
    createdTotal: totalValue('notes_created_total'),
    stickiesTotal: totalValue('stickies_created_total'),
    wordsWrittenTotal: totalValue('words_written_total'),
  };
}

// ─── Ventana y Tray ────────────────────────────────────────────────────────
let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
// True while the Alt key is down. Windows turns Alt+F4 into a native close
// before the F4 keydown reaches the webContents listener, so the close handler
// needs it to tell an explicit quit from the X.
let altHeld = false;
/** True while the UI should show LockScreen (password session). */
let sessionLocked = true;
let sessionEpoch = 0;
let draftFlushUntil = 0;
function markLocked() {
  if (!sessionLocked) {
    sessionEpoch++;
    draftFlushUntil = Date.now() + 3000;
  }
  sessionLocked = true;
  if (vault.key) {
    const epoch = sessionEpoch;
    setTimeout(() => {
      if (sessionLocked && vault.key && sessionEpoch === epoch) void sealSession();
    }, 3000);
  }
}

async function sealSession() {
  if (!vault.key) return;
  for (const win of stickyWindows.values()) if (!win.isDestroyed()) win.destroy();
  stickyWindows.clear();
  stickyNotesHiddenByLock.clear();
  startupStickiesPending = true;
  stmtCache.clear();
  db.close();
  vault.forget();
  await initDatabase();
}

async function openSession(key: Buffer) {
  if (vault.key) { key.fill(0); return; }
  stmtCache.clear();
  db.close();
  vault.key = key;
  try {
    await initDatabase();
    applySpellSettings();
    registerToggleHotkey();
    startAutoBackupWatcher();
  } catch (error) {
    if (db?.open) db.close();
    stmtCache.clear();
    vault.forget();
    await initDatabase();
    throw error;
  }
}

const handleUnlocked: typeof ipcMain.handle = (channel, handler) => {
  ipcMain.handle(channel, (event, ...args) => {
    if (sessionLocked) {
      // Allow the editor's final draft flush during a main-initiated lock.
      if (channel !== 'drafts:save' || event.sender !== mainWindow?.webContents ||
          args[1] !== true || Date.now() >= draftFlushUntil) throw new Error('Session locked');
    }
    return handler(event, ...args);
  });
};
/** Wall-clock last user activity — survives Chromium timer throttling while hidden. */
let lastActivityAt = Date.now();
let idleLockInterval: ReturnType<typeof setInterval> | null = null;

function hasPasswordHash(): boolean {
  return !!vault.meta || !!queryGet('SELECT value FROM settings WHERE key = ?', ['password_hash']);
}

function getAutoLockMs(): number {
  const row = queryGet('SELECT value FROM settings WHERE key = ?', ['auto_lock_minutes']);
  const mins = row ? parseInt(row.value, 10) : 0;
  return Number.isFinite(mins) && mins > 0 ? mins * 60 * 1000 : 0;
}

function idleExceeded(): boolean {
  const ms = getAutoLockMs();
  if (ms <= 0) return false;
  return Date.now() - lastActivityAt >= ms;
}

function shouldLockBeforeShow(): boolean {
  if (!hasPasswordHash()) return false;
  return sessionLocked || idleExceeded();
}

function getStickyLockAction(): 'hide' | 'shield' {
  const value = queryGet('SELECT value FROM settings WHERE key = ?', ['sticky_lock_action'])?.value;
  return value === 'shield' ? 'shield' : 'hide';
}

function requestRendererLock(): void {
  if (!hasPasswordHash()) return;
  markLocked();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('session:force-lock');
  }
  lockStickyWindows();
  updateTrayMenu();
}

let startupStickiesPending = true;
function restoreStartupStickies(): void {
  if (!startupStickiesPending) return;
  startupStickiesPending = false;
  const restoreSticky = queryGet('SELECT value FROM settings WHERE key = ?', ['sticky_restore_on_startup']);
  if (!restoreSticky || restoreSticky.value === 'true') {
    const openStickies = queryAll('SELECT note_id FROM sticky_notes WHERE is_open = 1');
    for (const row of openStickies) {
      const noteExists = queryGet('SELECT id FROM notes WHERE id = ? AND deleted_at IS NULL', [row.note_id]);
      if (noteExists) {
        openStickyNote(row.note_id, false, false);
      } else {
        runQuery('DELETE FROM sticky_notes WHERE note_id = ?', [row.note_id]);
      }
    }
  }
}

function handleSessionUnlocked(): void {
  sessionLocked = false;
  restoreStartupStickies();
  for (const noteId of stickyNotesHiddenByLock) {
    const win = stickyWindows.get(noteId);
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.showInactive();
    }
  }
  stickyNotesHiddenByLock.clear();
  stickyWindows.forEach((win) => {
    if (!win.isDestroyed()) {
      win.webContents.send('session:shield-disable');
    }
  });
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()) {
    mainWindow.focus();
    mainWindow.webContents.focus();
  }
  updateTrayMenu();
}

function startIdleLockWatcher(): void {
  if (idleLockInterval) clearInterval(idleLockInterval);
  // While in tray, Chromium often freezes renderer timers — enforce lock on wall clock.
  idleLockInterval = setInterval(() => {
    if (sessionLocked) return;
    if (!hasPasswordHash()) return;
    if (!idleExceeded()) return;
    recordAccessEvent('auto_lock');
    requestRendererLock();
  }, 5_000);
}

// ─── Respaldo automatico programado ─────────────────────────────────────
// Copia cybernotes.db a userData/backups cada N horas y conserva las M
// mas recientes. Activado por defecto: un backup que no existe no protege.
let autoBackupTimer: ReturnType<typeof setInterval> | null = null;
let autoBackupInFlight: Promise<{ ok: boolean; file?: string }> | null = null;

function getAutoBackupConfig(): { enabled: boolean; hours: number; keep: number } {
  const enabledRow = queryGet('SELECT value FROM settings WHERE key = ?', ['auto_backup_enabled']);
  const hoursRow = queryGet('SELECT value FROM settings WHERE key = ?', ['auto_backup_hours']);
  const keepRow = queryGet('SELECT value FROM settings WHERE key = ?', ['auto_backup_keep']);
  return {
    enabled: enabledRow ? enabledRow.value === 'true' : true,
    hours: parseBackupHours(hoursRow?.value),
    keep: parseBackupKeep(keepRow?.value),
  };
}

function runAutoBackup(reason: 'schedule' | 'startup' | 'manual'): Promise<{ ok: boolean; file?: string }> {
  if (vault.meta && !vault.key) return Promise.resolve({ ok: false });
  if (autoBackupInFlight) return autoBackupInFlight;
  const run = performAutoBackup(reason).finally(() => {
    if (autoBackupInFlight === run) autoBackupInFlight = null;
  });
  autoBackupInFlight = run;
  return run;
}

async function performAutoBackup(reason: 'schedule' | 'startup' | 'manual'): Promise<{ ok: boolean; file?: string }> {
  if (!db) return { ok: false };
  // Respaldo unificado: un archivo JSON v2 autocontenido (notas, carpetas,
  // uso e imágenes embebidas). Mismo formato que el export manual: portable
  // entre equipos y restaurable desde Ajustes.
  let dest: string | null = null;
  let tmpDest: string | null = null;
  try {
    const backupsDir = getBackupsDir();
    fs.mkdirSync(backupsDir, { recursive: true });
    const extension = vault.meta ? '.cnbak' : '.json';
    const baseName = backupEntryName(new Date()) + extension;
    // Dos respaldos en el mismo segundo: sufijo -2, -3, ... en vez de fallar.
    for (let attempt = 1; attempt < 100; attempt++) {
      const candidate = path.join(backupsDir, attempt === 1 ? baseName : `${backupEntryName(new Date())}-${attempt}${extension}`);
      if (fs.existsSync(candidate)) continue;
      dest = candidate;
      break;
    }
    if (!dest) throw new Error('no usable backup file name');
    // Escritura en dos pasos: nunca dejar un .json a medias tras un fallo.
    tmpDest = path.join(backupsDir, `.${path.basename(dest)}.part`);
    const payload = await buildExportPayload();
    await writeExportJsonFile(tmpDest, payload);
    await fs.promises.rename(tmpDest, dest);
    tmpDest = null;

    const keep = getAutoBackupConfig().keep;
    const entries = fs.readdirSync(backupsDir);
    for (const old of selectBackupsToPrune(entries.filter(name => name.endsWith('.cnbak') === !!vault.meta), keep)) {
      try {
        const oldPath = path.join(backupsDir, old);
        if (fs.statSync(oldPath).isDirectory()) {
          fs.rmSync(oldPath, { recursive: true, force: true });
        } else {
          fs.unlinkSync(oldPath);
        }
      } catch {
        /* conserva las demas */
      }
    }

    const now = new Date().toISOString();
    runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['auto_backup_last', now]);
    const entryName = path.basename(dest);
    writeLog('info', `Auto backup (${reason}) saved as ${entryName}`);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('backup:completed', { at: now, file: entryName });
    }
    return { ok: true, file: entryName };
  } catch (err) {
    // No dejar respaldos a medio formar (disco lleno, carpeta perdida, etc.).
    if (tmpDest) {
      try { fs.rmSync(tmpDest, { force: true }); } catch { /* ignore */ }
    }
    if (dest) {
      try { fs.rmSync(dest, { force: true }); } catch { /* ignore */ }
    }
    writeLog('error', `Auto backup (${reason}) failed: ${err instanceof Error ? err.message : String(err)}`);
    return { ok: false };
  }
}

function startAutoBackupWatcher(): void {
  if (autoBackupTimer) clearInterval(autoBackupTimer);
  const check = (reason: 'schedule' | 'startup') => {
    if (vault.meta && !vault.key) return;
    const cfg = getAutoBackupConfig();
    if (!cfg.enabled) return;
    const last = queryGet('SELECT value FROM settings WHERE key = ?', ['auto_backup_last'])?.value || null;
    if (isBackupDue(last, Date.now(), cfg.hours)) runAutoBackup(reason);
  };
  // Primera revision tras el arranque: cubre equipos que estuvieron apagados.
  setTimeout(() => check('startup'), 30_000);
  autoBackupTimer = setInterval(() => check('schedule'), 60_000);
}
let hasUnsavedChanges = false;
const lockKeysWorker = new LockKeysWorker({
  spawnFn: (command, args, opts) => spawn(command, args, opts) as ChildProcessWithoutNullStreams,
});

// One global watcher feeds both the Lock keys sound (scope=global) and the
// Lock keys toast. It polls Caps/Num/Scroll and Insert and emits only real
// transitions; it also tracks whether a fullscreen window is in the foreground.
let foregroundFullscreen = false;
const lockKeyWatcher = new LockKeyWatcher({
  spawnFn: (command, args, opts) => spawn(command, args, opts) as ChildProcessWithoutNullStreams,
  pollMs: 250,
  onChange: (changes) => {
    for (const change of changes) {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('lock-key-changed', { key: change.key, active: change.active });
      }
      showLockKeyToast(change.key, change.active);
    }
  },
  onFullscreenChange: (fullscreen) => {
    foregroundFullscreen = fullscreen;
    if (fullscreen) hideToastWindow();
  },
});

function isLockKeyToastConfigured(): boolean {
  return isToastActive(
    queryGet("SELECT value FROM settings WHERE key = 'caps_lock_toast_enabled'")?.value,
    queryGet("SELECT value FROM settings WHERE key = 'caps_lock_toast_keys'")?.value,
  );
}

function syncLockKeyWatcher(): void {
  if (process.platform !== 'win32') return;
  const soundScope = queryGet("SELECT value FROM settings WHERE key = 'caps_lock_sound_scope'")?.value;
  const soundPreset = queryGet("SELECT value FROM settings WHERE key = 'caps_lock_sound'")?.value;
  const soundEnabled = queryGet("SELECT value FROM settings WHERE key = 'caps_lock_sound_enabled'")?.value;
  const soundOn = soundEnabled !== 'false' && soundPreset !== 'off';
  if ((soundScope === 'global' && soundOn) || isLockKeyToastConfigured()) lockKeyWatcher.start();
  else {
    lockKeyWatcher.stop();
    foregroundFullscreen = false;
  }
}

function restoreWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;

  const mustLock = shouldLockBeforeShow();
  if (mustLock) {
    requestRendererLock();
  } else {
    mainWindow.webContents.send('session:shield-disable');
    handleSessionUnlocked();
  }

  if (mainWindow.isMinimized()) mainWindow.restore();
  const maxVal = queryGet('SELECT value FROM settings WHERE key = ?', ['is_maximized']);
  if (maxVal?.value === 'true') {
    mainWindow.maximize();
  }
  mainWindow.show();
  mainWindow.setOpacity(1);
  mainWindow.focus();
  mainWindow.webContents.focus();
}

// ─── Sticky Notes Manager ──────────────────────────────────────────────────
const stickyWindows = new Map<string, BrowserWindow>();
const stickyNotesHiddenByLock = new Set<string>();
const stickyDragOffsets = new Map<string, {
  x: number;
  y: number;
  width: number;
  height: number;
  lastX: number;
  lastY: number;
}>();
const stickyRevealTimers = new Map<string, ReturnType<typeof setTimeout>>();
const STICKY_DEFAULT_WIDTH = 320;
const STICKY_DEFAULT_HEIGHT = 360;
const STICKY_MIN_WIDTH = 240;
const STICKY_MIN_HEIGHT = 200;
const STICKY_MAX_WIDTH = 720;
const STICKY_MAX_HEIGHT = 640;
function readNumericSetting(value: unknown, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clampStickySize(width: number, height: number, maxWidth: number, maxHeight: number) {
  return {
    width: Math.min(maxWidth, Math.max(STICKY_MIN_WIDTH, Math.round(width))),
    height: Math.min(maxHeight, Math.max(STICKY_MIN_HEIGHT, Math.round(height))),
  };
}

function applyStickyWindowChrome(win: BrowserWindow, color?: string, opacity?: number): void {
  if (win.isDestroyed()) return;
  if (color) {
    win.setBackgroundColor(STICKY_BACKGROUNDS[asStickyColorId(color)]);
  }
  if (typeof opacity === 'number' && Number.isFinite(opacity)) {
    win.setOpacity(normalizeStickyOpacity(opacity));
  }
}

function lockStickyWindows(): void {
  if (getStickyLockAction() === 'hide') {
    stickyWindows.forEach((win, noteId) => {
      if (!win.isDestroyed() && win.isVisible()) {
        win.hide();
        stickyNotesHiddenByLock.add(noteId);
      }
    });
    return;
  }

  stickyWindows.forEach((win) => {
    if (!win.isDestroyed()) {
      win.webContents.send('session:force-lock');
    }
  });
}

function notifyStickyListChanged() {
  const openIds = Array.from(stickyWindows.keys());
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('sticky:list-changed', openIds);
  }
  stickyWindows.forEach((win) => {
    if (!win.isDestroyed()) {
      win.webContents.send('sticky:list-changed', openIds);
    }
  });
  updateTrayMenu();
}

function openStickyNote(noteId: string, centerOnMainWindow = false, focusWindow = true): boolean {
  if (stickyWindows.has(noteId)) {
    const existing = stickyWindows.get(noteId);
    if (existing && !existing.isDestroyed()) {
      if (shouldLockBeforeShow()) {
        lockStickyWindows();
        return true;
      }
      if (existing.isMinimized()) existing.restore();
      if (focusWindow) {
        existing.show();
        existing.focus();
      } else {
        existing.showInactive();
        if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()) {
          mainWindow.focus();
          mainWindow.webContents.focus();
        }
      }
      return true;
    }
  }

  const noteRow = queryGet('SELECT id, title FROM notes WHERE id = ? AND deleted_at IS NULL', [noteId]);
  if (!noteRow) return false;

  const row = queryGet('SELECT * FROM sticky_notes WHERE note_id = ?', [noteId]);
  const defaultSize = getPreferredStickySize();
  const hasSavedSize = !!(row && row.width && row.height);
  let width = hasSavedSize
    ? readNumericSetting(row.width, defaultSize.width)
    : defaultSize.width;
  let height = hasSavedSize
    ? readNumericSetting(row.height, defaultSize.height)
    : defaultSize.height;
  const pinnedTop = row?.pinned_top != null ? row.pinned_top !== 0 : getPreferredStickyPinned();

  let winX: number | undefined = row && typeof row.x === 'number' ? row.x : undefined;
  let winY: number | undefined = row && typeof row.y === 'number' ? row.y : undefined;

  let validPos = false;
  let savedDisplay: Electron.Display | undefined;
  let targetDisplay: Electron.Display | undefined;
  if (winX !== undefined && winY !== undefined) {
    const matched = screen.getDisplayMatching({ x: winX, y: winY, width, height });
    savedDisplay = matched;
    const wa = matched.workArea;
    validPos = (
      winX >= wa.x &&
      winY >= wa.y &&
      winX + width <= wa.x + wa.width &&
      winY + height <= wa.y + wa.height
    );
    if (validPos) targetDisplay = matched;
  }

  if (centerOnMainWindow && mainWindow && !mainWindow.isDestroyed()) {
    // Explicit opens from CyberNotes should be rehomed to the app's monitor,
    // even when an older saved position was valid on another display.
    targetDisplay = screen.getDisplayMatching(mainWindow.getBounds());
    validPos = false;
  } else if (!targetDisplay) {
    if (savedDisplay) {
      targetDisplay = savedDisplay;
    } else {
      let cursorPos = { x: 0, y: 0 };
      try { cursorPos = screen.getCursorScreenPoint(); } catch (_) {}
      targetDisplay = screen.getDisplayNearestPoint(cursorPos) || screen.getPrimaryDisplay();
    }
  }

  const wa = targetDisplay.workArea;
  // Keep corrupted or stale bounds from expanding across the virtual desktop.
  // The native maximum also prevents a later manual resize from turning a
  // sticky note into a full-screen window.
  const maxWidth = Math.min(STICKY_MAX_WIDTH, Math.max(STICKY_MIN_WIDTH, wa.width - 32));
  const maxHeight = Math.min(STICKY_MAX_HEIGHT, Math.max(STICKY_MIN_HEIGHT, wa.height - 32));
  ({ width, height } = clampStickySize(width, height, maxWidth, maxHeight));

  const maxX = wa.x + wa.width - width - 16;
  const maxY = wa.y + wa.height - height - 16;
  if (validPos) {
    winX = Math.min(Math.max(winX!, wa.x + 16), maxX);
    winY = Math.min(Math.max(winY!, wa.y + 16), maxY);
  } else if (centerOnMainWindow) {
    winX = Math.round(wa.x + (wa.width - width) / 2);
    winY = Math.round(wa.y + (wa.height - height) / 2);
  } else if (savedDisplay === targetDisplay && winX !== undefined && winY !== undefined) {
    // Repair an old position that was partly outside its saved monitor without
    // moving it to whichever monitor currently contains the mouse pointer.
    winX = Math.min(Math.max(winX, wa.x + 16), maxX);
    winY = Math.min(Math.max(winY, wa.y + 16), maxY);
  } else {
    const offset = (stickyWindows.size * 32) % 160;
    winX = Math.min(Math.max(wa.x + wa.width - width - 40 - offset, wa.x + 20), wa.x + wa.width - width);
    winY = Math.min(Math.max(wa.y + 60 + offset, wa.y + 20), wa.y + wa.height - height);
  }

  const skipTaskbarVal = queryGet('SELECT value FROM settings WHERE key = ?', ['sticky_skip_taskbar']);
  const skipTaskbar = skipTaskbarVal ? skipTaskbarVal.value === 'true' : true;
  const stickyConfig = getStickyConfig(noteId);

  const win = new BrowserWindow({
    width,
    height,
    x: winX,
    y: winY,
    useContentSize: true,
    minWidth: STICKY_MIN_WIDTH,
    minHeight: STICKY_MIN_HEIGHT,
    frame: false,
    transparent: false,
    backgroundColor: STICKY_BACKGROUNDS[asStickyColorId(stickyConfig.color)],
    hasShadow: false,
    roundedCorners: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: pinnedTop,
    skipTaskbar,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
    show: false,
  });

  win.setHasShadow(false);
  // Setting maxWidth in the constructor can make Windows ignore the requested
  // size and open the sticky near the monitor cap. Apply limits after the
  // intended content size is set.
  win.setContentSize(width, height);
  win.setMinimumSize(STICKY_MIN_WIDTH, STICKY_MIN_HEIGHT);
  win.setMaximumSize(maxWidth, maxHeight);
  applyStickyWindowChrome(win, stickyConfig.color, stickyConfig.opacity);

  if (pinnedTop) {
    win.setAlwaysOnTop(true, 'floating');
  }

  stickyWindows.set(noteId, win);
  runQuery(
    `INSERT INTO sticky_notes (note_id, x, y, width, height, color, opacity, pinned_top, is_open, zoom)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
     ON CONFLICT(note_id) DO UPDATE SET x = excluded.x, y = excluded.y,
       width = excluded.width, height = excluded.height, is_open = 1`,
    [noteId, winX, winY, width, height, stickyConfig.color, stickyConfig.opacity, pinnedTop ? 1 : 0, stickyConfig.zoom]
  );

  let boundsTimer: ReturnType<typeof setTimeout> | null = null;

  const persistBounds = () => {
    if (win.isDestroyed()) return;
    const position = win.getBounds();
    const [contentWidth, contentHeight] = win.getContentSize();
    runQuery(
      `UPDATE sticky_notes SET x = ?, y = ?, width = ?, height = ? WHERE note_id = ?`,
      [position.x, position.y, contentWidth, contentHeight, noteId]
    );
  };
  const saveBounds = () => {
    if (win.isDestroyed()) return;
    if (boundsTimer) clearTimeout(boundsTimer);
    boundsTimer = setTimeout(() => {
      boundsTimer = null;
      persistBounds();
    }, 250);
  };

  win.on('resize', saveBounds);
  win.on('move', saveBounds);

  win.on('close', () => {
    if (boundsTimer) {
      clearTimeout(boundsTimer);
      boundsTimer = null;
      persistBounds();
    }
    stickyWindows.delete(noteId);
    stickyNotesHiddenByLock.delete(noteId);
    stickyDragOffsets.delete(noteId);
    const revealTimer = stickyRevealTimers.get(noteId);
    if (revealTimer) {
      clearTimeout(revealTimer);
      stickyRevealTimers.delete(noteId);
    }
    // Preserve the open state across an application quit. A user clicking the
    // sticky's X still dismisses it until they explicitly open it again.
    runQuery(
      'UPDATE sticky_notes SET is_open = ? WHERE note_id = ?',
      [isQuitting ? 1 : 0, noteId]
    );
    notifyStickyListChanged();
    updateTrayMenu();
  });

  let stickyWindowRevealed = false;
  const revealStickyWindow = () => {
    if (stickyWindowRevealed || win.isDestroyed()) return;
    stickyWindowRevealed = true;
    if (shouldLockBeforeShow()) {
      if (getStickyLockAction() === 'hide') {
        stickyNotesHiddenByLock.add(noteId);
        win.hide();
        notifyStickyListChanged();
        updateTrayMenu();
        return;
      }
      // The renderer also checks the initial session state, but this event keeps
      // already-loaded sticky windows in sync with a lock that happened during startup.
      win.webContents.send('session:force-lock');
    }
    win.setContentSize(width, height);
    if (focusWindow) {
      win.show();
    } else {
      win.showInactive();
      if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()) {
        mainWindow.focus();
        mainWindow.webContents.focus();
      }
    }
    notifyStickyListChanged();
    updateTrayMenu();
  };

  // Reveal as soon as the document is available. ready-to-show can wait for
  // the renderer's first fully painted frame, which makes creation feel slow.
  win.webContents.once('dom-ready', revealStickyWindow);
  win.once('ready-to-show', revealStickyWindow);

  // Mismo menú contextual del título que la ventana principal: se reenvían
  // los datos (sugerencias de ortografía) al renderer de la flotante. El
  // cuerpo conserva su propio menú (lo pinta el renderer al recibir esto).
  win.webContents.on('context-menu', (event, params) => {
    if (win.isDestroyed()) return;
    event.preventDefault();
    win.webContents.send('context-menu-data', {
      x: params.x,
      y: params.y,
      suggestions: params.dictionarySuggestions,
      misspelledWord: params.misspelledWord,
      linkURL: params.linkURL,
      imageSrc: null,
    });
  });

  // Flotantes comparten el renderer de la app y son locales: sin
  // webSecurity desactivada, y sin navegación ni ventanas nuevas (los enlaces
  // salen por el canal validado de la ventana principal).
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });

  const load = useDevRenderer
    ? win.loadURL(getDevRendererUrl({ sticky: noteId }))
    : win.loadFile(path.join(__dirname, '../dist/index.html'), {
      search: `sticky=${encodeURIComponent(noteId)}`
    });
  load.catch((error) => {
    console.error('Failed to load sticky window:', error);
  });

  return true;
}

function closeStickyNote(noteId: string): boolean {
  const win = stickyWindows.get(noteId);
  if (win && !win.isDestroyed()) {
    win.close();
    return true;
  }
  return false;
}

function revealStickyNote(noteId: string): boolean {
  if (shouldLockBeforeShow()) {
    lockStickyWindows();
    return stickyWindows.has(noteId);
  }

  const win = stickyWindows.get(noteId);
  if (!win || win.isDestroyed()) {
    return openStickyNote(noteId);
  }

  if (win.isMinimized()) win.restore();
  win.show();
  win.moveTop();

  const wasPinned = getStickyConfig(noteId).pinned_top;
  if (!wasPinned) {
    win.setAlwaysOnTop(true, 'pop-up-menu');
    const previous = stickyRevealTimers.get(noteId);
    if (previous) clearTimeout(previous);
    stickyRevealTimers.set(noteId, setTimeout(() => {
      stickyRevealTimers.delete(noteId);
      if (win.isDestroyed()) return;
      if (!getStickyConfig(noteId).pinned_top) {
        win.setAlwaysOnTop(false, 'normal');
      }
    }, 2200));
  }

  win.focus();
  if (!win.webContents.isDestroyed()) {
    win.webContents.send('sticky:attention');
  }
  return true;
}

function toggleStickyAlwaysOnTop(noteId: string): boolean {
  const win = stickyWindows.get(noteId);
  if (!win || win.isDestroyed()) return false;
  const nextVal = !win.isAlwaysOnTop();
  win.setAlwaysOnTop(nextVal, nextVal ? 'floating' : 'normal');
  runQuery('UPDATE sticky_notes SET pinned_top = ? WHERE note_id = ?', [nextVal ? 1 : 0, noteId]);
  return nextVal;
}

/** Zoom del contenido: mismo rango que la escala del editor principal. */
function clampStickyZoom(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 1.0;
  return Math.min(1.5, Math.max(0.8, Math.round(n * 100) / 100));
}

function getPreferredStickyColor(): StickyColorId {
  const value = queryGet('SELECT value FROM settings WHERE key = ?', ['sticky_default_color'])?.value;
  if (!value || value === 'random') {
    const randomIndex = Math.floor(Math.random() * STICKY_COLOR_IDS.length);
    return STICKY_COLOR_IDS[randomIndex];
  }
  return asStickyColorId(value);
}

function getPreferredStickyOpacity(): number {
  const value = queryGet('SELECT value FROM settings WHERE key = ?', ['sticky_default_opacity'])?.value;
  return normalizeStickyOpacity(value == null ? DEFAULT_STICKY_OPACITY : readNumericSetting(value, DEFAULT_STICKY_OPACITY));
}

function getPreferredStickyPinned(): boolean {
  const value = queryGet('SELECT value FROM settings WHERE key = ?', ['sticky_default_pinned'])?.value;
  return value !== 'false';
}

function getPreferredStickyZoom(): number {
  const value = queryGet('SELECT value FROM settings WHERE key = ?', ['sticky_default_zoom'])?.value;
  return clampStickyZoom(value == null ? 1.0 : readNumericSetting(value, 1.0));
}

function getPreferredStickySize(): { width: number; height: number } {
  const value = queryGet('SELECT value FROM settings WHERE key = ?', ['sticky_default_size'])?.value;
  switch (value) {
    case 'compact':
      return { width: 280, height: 300 };
    case 'large':
      return { width: 400, height: 450 };
    case 'standard':
    default:
      return { width: STICKY_DEFAULT_WIDTH, height: STICKY_DEFAULT_HEIGHT };
  }
}

function getStickyConfig(noteId: string) {
  const row = queryGet('SELECT color, opacity, pinned_top, zoom FROM sticky_notes WHERE note_id = ?', [noteId]);
  return {
    color: row?.color ? asStickyColorId(row.color) : getPreferredStickyColor(),
    opacity: row?.opacity != null ? normalizeStickyOpacity(readNumericSetting(row.opacity, DEFAULT_STICKY_OPACITY)) : getPreferredStickyOpacity(),
    pinned_top: row?.pinned_top != null ? row.pinned_top !== 0 : getPreferredStickyPinned(),
    zoom: clampStickyZoom(row?.zoom ?? getPreferredStickyZoom()),
  };
}

function saveStickyConfig(noteId: string, config: { color?: string; opacity?: number; pinned_top?: boolean; zoom?: number }) {
  const patch = parseStickyConfigInput(config);
  if (typeof noteId !== 'string' || !noteId || noteId.length > 100 || !patch) return false;
  if (!queryGet('SELECT id FROM notes WHERE id = ?', [noteId])) return false;
  const current = getStickyConfig(noteId);
  const color = patch.color !== undefined ? asStickyColorId(patch.color) : current.color;
  const opacity = normalizeStickyOpacity(patch.opacity !== undefined ? patch.opacity : current.opacity);
  const pinnedTop = patch.pinned_top !== undefined ? (patch.pinned_top ? 1 : 0) : (current.pinned_top ? 1 : 0);
  const zoom = patch.zoom !== undefined ? clampStickyZoom(patch.zoom) : current.zoom;

  db.transaction(() => {
    runQuery(
      `INSERT INTO sticky_notes (note_id, color, opacity, pinned_top, zoom, is_open)
       VALUES (?, ?, ?, ?, ?, 1)
       ON CONFLICT(note_id) DO UPDATE SET color = excluded.color, opacity = excluded.opacity, pinned_top = excluded.pinned_top, zoom = excluded.zoom`,
      [noteId, color, opacity, pinnedTop, zoom]
    );
  })();

  const win = stickyWindows.get(noteId);
  if (win && !win.isDestroyed()) {
    if (patch.pinned_top !== undefined) {
      win.setAlwaysOnTop(patch.pinned_top, patch.pinned_top ? 'floating' : 'normal');
    }
    applyStickyWindowChrome(win, color, opacity);
    win.webContents.send('sticky:config-updated', { color, opacity, pinned_top: pinnedTop !== 0, zoom });
  }
  return true;
}

function toggleAllStickyNotes(forceShow?: boolean): boolean {
  if (stickyWindows.size === 0) return false;
  if (sessionLocked && getStickyLockAction() === 'hide') {
    lockStickyWindows();
    return false;
  }
  let anyVisible = false;
  stickyWindows.forEach((win) => {
    if (!win.isDestroyed() && win.isVisible()) anyVisible = true;
  });

  const shouldShow = forceShow !== undefined ? forceShow : !anyVisible;
  stickyWindows.forEach((win, noteId) => {
    if (!win.isDestroyed()) {
      if (shouldShow) {
        if (win.isMinimized()) win.restore();
        win.show();
      } else {
        win.hide();
      }
    }
  });
  updateTrayMenu();
  return shouldShow;
}

function createAndOpenStickyNote(centerOnMainWindow = false): string {
  const langVal = queryGet('SELECT value FROM settings WHERE key = ?', ['language']);
  const language = resolveLanguage(langVal?.value);
  const newId = uuidv4();
  const now = new Date().toISOString();
  const defaultTitle = TRANSLATIONS[language].main.floatingNoteTitle;

  runQuery(
    'INSERT INTO notes (id, folder_id, title, content, preview, thumb, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [newId, null, defaultTitle, '', '', '', 0, now, now]
  );
  incrementUsageCounter('notes_created_total');
  incrementUsageCounter('stickies_created_total');

  const preferredSize = getPreferredStickySize();
  const preferredColor = getPreferredStickyColor();
  const preferredOpacity = getPreferredStickyOpacity();
  const preferredPinned = getPreferredStickyPinned() ? 1 : 0;
  const preferredZoom = getPreferredStickyZoom();

  runQuery(
    `INSERT INTO sticky_notes (note_id, width, height, color, opacity, pinned_top, is_open, zoom)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    [newId, preferredSize.width, preferredSize.height, preferredColor, preferredOpacity, preferredPinned, preferredZoom]
  );

  openStickyNote(newId, centerOnMainWindow);

  const newNote = {
    id: newId,
    folder_id: null,
    title: defaultTitle,
    preview: '',
    thumb: '',
    pinned: 0,
    created_at: now,
    updated_at: now,
  };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('note:updated', newNote);
  }

  return newId;
}

function focusMainWindowWithNote(noteId: string): void {
  restoreWindow();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('sticky:focus-note', noteId);
  }
}

const TRAY_MENU_SHADOW_PAD = 26;
const TRAY_MENU_WIDTH = 300;
const TRAY_MENU_FLYOUT_WIDTH = 360;
const TRAY_MENU_FLYOUT_GAP = 4;
const TRAY_MENU_FLYOUT_SPAN = TRAY_MENU_FLYOUT_WIDTH + TRAY_MENU_FLYOUT_GAP;
const TRAY_MENU_WINDOW_WIDTH = TRAY_MENU_WIDTH + TRAY_MENU_FLYOUT_SPAN + 2 * TRAY_MENU_SHADOW_PAD;
const TRAY_MENU_EST_HEIGHT = 220;
let trayMenuWin: BrowserWindow | null = null;
let trayMenuLoaded = false;
let trayMenuPrewarmTimer: NodeJS.Timeout | null = null;
let trayMenuAnchor: any = null;
let trayMenuHideTimer: NodeJS.Timeout | null = null;
let trayMenuShowPending = false;
let trayMenuShowFallback: NodeJS.Timeout | null = null;
let trayMenuPendingGeo: Electron.Rectangle | null = null;
let lastTrayMenuHeight = TRAY_MENU_EST_HEIGHT;
let trayMenuLastShown = 0;
let trayMenuFlyoutSide: 'left' | 'right' = 'left';
let trayMenuVerticalAlign: 'top' | 'bottom' = 'bottom';

function isWindowShown(): boolean {
  return !!(mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible());
}

const DEFAULT_TOGGLE_HOTKEY = 'Alt+Shift+N';
const DEFAULT_STICKY_TOGGLE_HOTKEY = 'Alt+Shift+F';

function resolveToggleHotkey(value?: string | null): string {
  if (value === 'disabled') return '';
  const s = value == null ? '' : String(value).trim();
  return s || DEFAULT_TOGGLE_HOTKEY;
}

function getActiveToggleHotkey(): string {
  const row = queryGet('SELECT value FROM settings WHERE key = ?', ['toggle_hotkey']);
  if (!row) {
    const legacy = queryGet('SELECT value FROM settings WHERE key = ?', ['toggle_hotkey_enabled']);
    if (legacy && legacy.value === 'false') return '';
    return DEFAULT_TOGGLE_HOTKEY;
  }
  return resolveToggleHotkey(row.value);
}

function resolveStickyToggleHotkey(value?: string | null): string {
  if (value === 'disabled') return '';
  const s = value == null ? '' : String(value).trim();
  return s || DEFAULT_STICKY_TOGGLE_HOTKEY;
}

function getActiveStickyToggleHotkey(): string {
  const row = queryGet('SELECT value FROM settings WHERE key = ?', ['sticky_toggle_hotkey']);
  if (!row) {
    const legacy = queryGet('SELECT value FROM settings WHERE key = ?', ['sticky_toggle_hotkey_enabled']);
    if (legacy && legacy.value === 'false') return '';
    return DEFAULT_STICKY_TOGGLE_HOTKEY;
  }
  return resolveStickyToggleHotkey(row.value);
}

type SuiteApp = { slug: string; name: string; site: string };
// Slug de esta app: se excluye del submenú (promociona hermanas, no a sí misma).
const SELF_SLUG = 'cybernotes';

// Submenú "Más de CyberGems": se lee de public/suite/suite.json (copia local
// generada con _Website/scripts/build-suite-json.mjs; sin red en runtime).
// Si el archivo falta, se usan estas 10 hermanas (todas menos esta app) como
// respaldo, en el mismo orden que el manifiesto canónico suite.json.
let suiteAppsCache: SuiteApp[] | null = null;
function loadSuiteApps(): SuiteApp[] {
  if (suiteAppsCache) return suiteAppsCache;
  const fallback: SuiteApp[] = [
    { slug: 'cyberclock', name: 'CyberClock', site: 'https://cybergems.org/apps/cyberclock/' },
    { slug: 'cyberfeeds', name: 'CyberFeeds', site: 'https://cybergems.org/apps/cyberfeeds/' },
    { slug: 'cyberlauncher', name: 'CyberLauncher', site: 'https://cybergems.org/apps/cyberlauncher/' },
    { slug: 'cybermanager', name: 'CyberManager', site: 'https://cybergems.org/apps/cybermanager/' },
    { slug: 'cyberpaste', name: 'CyberPaste', site: 'https://cybergems.org/apps/cyberpaste/' },
    { slug: 'cyberpdf', name: 'CyberPDF', site: 'https://cybergems.org/apps/cyberpdf/' },
    { slug: 'cybersnap', name: 'CyberSnap', site: 'https://cybergems.org/apps/cybersnap/' },
    { slug: 'cybertray', name: 'CyberTray', site: 'https://cybergems.org/apps/cybertray/' },
    { slug: 'cyberviewer', name: 'CyberViewer', site: 'https://cybergems.org/apps/cyberviewer/' },
    { slug: 'cyberwall', name: 'CyberWall', site: 'https://cybergems.org/apps/cyberwall/' },
  ];
  try {
    const candidates = [
      path.join(app.getAppPath(), 'dist', 'suite', 'suite.json'),
      path.join(__dirname, '..', 'public', 'suite', 'suite.json'),
    ];
    for (const candidate of candidates) {
      if (!fs.existsSync(candidate)) continue;
      const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
      if (Array.isArray(parsed?.apps) && parsed.apps.length > 0) {
        suiteAppsCache = (parsed.apps as any[])
          .filter((a) => a && typeof a.slug === 'string' && typeof a.name === 'string')
          .map((a) => ({
            slug: a.slug as string,
            name: String(a.name),
            site: typeof a.site === 'string' && a.site ? a.site : `https://cybergems.org/apps/${a.slug}/`,
          }));
        return suiteAppsCache;
      }
    }
  } catch { /* respaldo */ }
  suiteAppsCache = fallback;
  return suiteAppsCache;
}

function suiteIconFile(slug: string): string | undefined {
  try {
    const candidates = [
      path.join(app.getAppPath(), 'dist', 'suite', `${slug}.png`),
      path.join(__dirname, '..', 'public', 'suite', `${slug}.png`),
    ];
    if (candidates.some((c) => { try { return fs.existsSync(c); } catch { return false; } })) {
      return `suite/${slug}.png`;
    }
  } catch { /* sin icono */ }
  return undefined;
}

function readAppearanceSettings() {
  const theme = normalizeThemeId(queryGet('SELECT value FROM settings WHERE key = ?', ['theme'])?.value);
  const storedIntensity = queryGet('SELECT value FROM settings WHERE key = ?', ['colorIntensity'])?.value;
  const storedScale = queryGet('SELECT value FROM settings WHERE key = ?', ['colorIntensityVersion'])?.value;
  const intensity = resolveStoredColorIntensity(storedIntensity, storedScale);
  const language = activeLanguage();
  return { theme, vars: getThemeVars(theme, intensity, queryGet('SELECT value FROM settings WHERE key = ?', ['accent'])?.value), colorScheme: theme === 'light' ? 'light' as const : 'dark' as const, language };
}

function getVersionInfo() {
  return {
    app: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    platform: process.platform,
    arch: process.arch,
    osRelease: os.release(),
    osType: os.type(),
  };
}

function buildDiagnosticReport(): string {
  return formatDiagnosticReport(getVersionInfo(), activeLanguage());
}

function buildTrayMenuState() {
  const appearance = readAppearanceSettings();
  const trayText = TRANSLATIONS[appearance.language];
  const visible = isWindowShown();
  const activeHotkey = getActiveToggleHotkey();
  const hasPwd = hasPasswordHash();
  const canLock = hasPwd && !sessionLocked;

  const stickyCount = stickyWindows.size;
  let anyStickyVisible = false;
  stickyWindows.forEach((win) => {
    if (!win.isDestroyed() && win.isVisible()) anyStickyVisible = true;
  });

  return {
    version: app.getVersion(),
    dev: isDev,
    head: 'CyberNotes v' + app.getVersion(),
    theme: appearance.theme,
    themeVars: appearance.vars,
    lang: appearance.language,
    flyoutSide: trayMenuFlyoutSide,
    verticalAlign: trayMenuVerticalAlign,
    visible,
    canLock,
    stickyCount,
    anyStickyVisible,
    showLabel: visible ? trayText.main.hideCyberNotes : trayText.main.showCyberNotes,
    newStickyLabel: trayText.main.newFloatingNote,
    toggleStickyLabel: anyStickyVisible ? trayText.main.hideFloatingNotes : trayText.main.showFloatingNotes,
    lockLabel: trayText.main.lock,
    settingsLabel: trayText.main.settings,
    aboutLabel: trayText.main.aboutCyberNotes,
    starLabel: trayText.titleBar.starOnGitHub,
    exitLabel: trayText.main.exit,
    shortcut: activeHotkey,
    stickyShortcut: getActiveStickyToggleHotkey(),
    ...(queryGet('SELECT value FROM settings WHERE key = ?', ['show_suite_promo'])?.value !== 'false'
      ? {
          suite: {
            label: trayText.main.moreFromCyberGems,
            viewAllLabel: trayText.main.moreDetailsOnline,
            apps: loadSuiteApps()
              .filter((a) => a.slug !== SELF_SLUG)
              .map((a) => ({
              name: a.name,
              action: `suite-${a.slug}`,
              img: suiteIconFile(a.slug),
              desc: (trayText.main.suiteShort as Record<string, string>)[a.slug] || '',
            })),
          },
        }
      : {}),
    help: {
      label: trayText.main.help,
      backLabel: trayText.main.back,
      setPasswordLabel: hasPwd
        ? trayText.main.changePassword
        : trayText.main.setPassword,
      pinLabel: trayText.main.keepVisibleInTray,
      shortcutsLabel: trayText.shortcuts.title,
      docsLabel: trayText.main.onlineDocumentation,
      faqLabel: trayText.main.faq,
      changelogLabel: trayText.main.changelog,
      reportIssueLabel: trayText.main.reportIssue,
      copyDiagnosticsLabel: trayText.about.copyDiagnostics,
      websiteLabel: trayText.main.website,
      donateLabel: trayText.main.donate,
      aboutLabel: trayText.main.aboutCyberNotes,
      updatesLabel: trayText.main.checkForUpdates,
    },
  };
}

function registerGlobalShortcuts() {
  try {
    globalShortcut.unregisterAll();

    // 1. Atajo global de ventana principal
    const mainAcc = getActiveToggleHotkey();
    if (mainAcc) {
      try {
        globalShortcut.register(mainAcc, () => {
          if (!mainWindow || mainWindow.isDestroyed()) return;
          if (isWindowShown()) {
            if (hasPasswordHash()) {
              mainWindow.webContents.send('session:shield-enable');
            }
            mainWindow.hide();
          } else {
            restoreWindow();
          }
        });
      } catch (err) {
        console.error('Failed to register main window hotkey:', err);
      }
    }

    // 2. Atajo global de notas flotantes
    const stickyAcc = getActiveStickyToggleHotkey();
    if (stickyAcc) {
      try {
        globalShortcut.register(stickyAcc, () => {
          toggleAllStickyNotes();
        });
      } catch (err) {
        console.error('Failed to register sticky notes hotkey:', err);
      }
    }
  } catch (err) {
    console.error('Failed to register global shortcuts:', err);
  }
}

const registerToggleHotkey = registerGlobalShortcuts;

function trayMenuGeometry(iconBounds: any, windowW: number, windowH: number) {
  let b = (iconBounds && typeof iconBounds.x === 'number')
    ? { x: iconBounds.x, y: iconBounds.y, width: iconBounds.width || 0, height: iconBounds.height || 0 }
    : null;
  if (!b) {
    let p: any = null;
    try { p = screen.getCursorScreenPoint(); } catch (_) { p = { x: 0, y: 0 }; }
    b = { x: p.x, y: p.y, width: 0, height: 0 };
  }
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  let display: any;
  try { display = screen.getDisplayNearestPoint({ x: cx, y: cy }); }
  catch (_) { display = screen.getPrimaryDisplay(); }
  const work = (display && display.workArea) || { x: 0, y: 0, width: windowW, height: windowH };

  const gap = 4;
  const pad = TRAY_MENU_SHADOW_PAD;
  const cardW = TRAY_MENU_WIDTH;
  const cardH = Math.max(120, Math.round(windowH - 2 * pad));

  let cardX: number, cardY: number;
  const dLeft = cx - work.x;
  const dRight = (work.x + work.width) - cx;
  const dTop = cy - work.y;
  const dBottom = (work.y + work.height) - cy;

  if (dBottom <= dLeft && dBottom <= dRight && dBottom <= dTop) {
    cardX = cx - cardW / 2;
    cardY = b.y - gap - cardH;
  } else if (dTop <= dLeft && dTop <= dRight) {
    cardX = cx - cardW / 2;
    cardY = b.y + b.height + gap;
  } else if (dLeft <= dRight) {
    cardX = b.x + b.width + gap;
    cardY = cy - cardH / 2;
  } else {
    cardX = b.x - gap - cardW;
    cardY = cy - cardH / 2;
  }

  cardX = Math.min(Math.max(cardX, work.x + 4), work.x + work.width - cardW - 4);
  cardY = Math.min(Math.max(cardY, work.y + 4), work.y + work.height - cardH - 4);

  const spaceLeft = cardX - work.x;
  const spaceRight = (work.x + work.width) - (cardX + cardW);
  if (spaceLeft >= TRAY_MENU_FLYOUT_SPAN + 4) {
    trayMenuFlyoutSide = 'left';
  } else if (spaceRight >= TRAY_MENU_FLYOUT_SPAN + 4) {
    trayMenuFlyoutSide = 'right';
  } else {
    trayMenuFlyoutSide = spaceLeft >= spaceRight ? 'left' : 'right';
  }
  trayMenuVerticalAlign = cy >= work.y + work.height / 2 ? 'bottom' : 'top';

  const winX = trayMenuFlyoutSide === 'left'
    ? cardX - TRAY_MENU_FLYOUT_SPAN - pad
    : cardX - pad;

  return {
    x: Math.round(winX),
    y: Math.round(cardY - pad),
    width: TRAY_MENU_WINDOW_WIDTH,
    height: Math.round(cardH + 2 * pad),
  };
}

function ensureTrayMenuWin() {
  if (trayMenuWin && !trayMenuWin.isDestroyed()) return trayMenuWin;

  trayMenuLoaded = false;
  const trayHtml = isDev
    ? path.join(__dirname, '..', 'public', 'tray-menu.html')
    : path.join(app.getAppPath(), 'dist', 'tray-menu.html');
  const trayPreload = isDev
    ? path.join(__dirname, '..', 'public', 'tray-preload.js')
    : path.join(app.getAppPath(), 'dist', 'tray-preload.js');

  const win = new BrowserWindow({
    width: TRAY_MENU_WINDOW_WIDTH,
    height: TRAY_MENU_EST_HEIGHT,
    show: false,
    frame: false,
    thickFrame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    paintWhenInitiallyHidden: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: trayPreload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      backgroundThrottling: false,
    }
  });
  trayMenuWin = win;
  win.setAlwaysOnTop(true, 'pop-up-menu');
  // The tray menu never navigates and never opens windows: links leave
  // through the validated shell channel, and anything else is dropped.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    event.preventDefault();
    if (isSafeExternalUrl(url)) void shell.openExternal(url);
  });
  win.loadFile(trayHtml).catch((error) => {
    console.error('Failed to load the tray menu window:', error);
  });
  win.on('blur', () => {
    if (trayMenuHideTimer) return;
    if (Date.now() - trayMenuLastShown < 250) return;
    trayMenuHideTimer = setTimeout(() => {
      trayMenuHideTimer = null;
      hideTrayMenu();
    }, 120);
  });
  win.on('closed', () => {
    if (trayMenuWin === win) {
      trayMenuWin = null;
      trayMenuLoaded = false;
    }
  });
  win.webContents.once('did-finish-load', () => {
    if (trayMenuWin !== win || win.isDestroyed()) return;
    trayMenuLoaded = true;
    win.webContents.send('tray-menu-state', { ...buildTrayMenuState(), resetView: true, prepareReveal: trayMenuShowPending });
  });
  return win;
}

function schedulePrewarmTrayMenuWin() {
  if (trayMenuPrewarmTimer) { clearTimeout(trayMenuPrewarmTimer); trayMenuPrewarmTimer = null; }
  if (isQuitting || !tray) return;
  trayMenuPrewarmTimer = setTimeout(() => {
    trayMenuPrewarmTimer = null;
    if (isQuitting || !tray || trayMenuWin) return;
    try { ensureTrayMenuWin(); } catch { /* ignore */ }
  }, 80);
}

function resolveTrayAnchor(eventBounds?: any): { x: number; y: number; width: number; height: number } {
  let cursor: { x: number; y: number } | null = null;
  try { cursor = screen.getCursorScreenPoint(); } catch { cursor = null; }
  const nearCursor = (r: { x: number; y: number; width: number; height: number }): boolean => {
    if (!cursor) return true;
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    return Math.abs(cx - cursor.x) <= 80 && Math.abs(cy - cursor.y) <= 80;
  };
  if (eventBounds && typeof eventBounds.x === 'number' && (eventBounds.width || eventBounds.height)) {
    const r = { x: eventBounds.x, y: eventBounds.y, width: eventBounds.width || 0, height: eventBounds.height || 0 };
    if (nearCursor(r)) return r;
  }
  try {
    const tb = tray?.getBounds();
    if (tb && typeof tb.x === 'number' && (tb.width > 0 || tb.height > 0)) {
      const r = { x: tb.x, y: tb.y, width: tb.width, height: tb.height };
      if (nearCursor(r)) return r;
    }
  } catch { /* ignore */ }
  return cursor ? { x: cursor.x, y: cursor.y, width: 0, height: 0 } : { x: 0, y: 0, width: 0, height: 0 };
}

function boundsClose(a: Electron.Rectangle, b: Electron.Rectangle, tol = 2): boolean {
  return (
    Math.abs(a.x - b.x) <= tol &&
    Math.abs(a.y - b.y) <= tol &&
    Math.abs(a.width - b.width) <= tol &&
    Math.abs(a.height - b.height) <= tol
  );
}

function applyTrayBounds(win: BrowserWindow, geo: Electron.Rectangle): void {
  try {
    const before = win.getBounds();
    if (boundsClose(before, geo)) return;
    win.setBounds(geo, false);
    const after = win.getBounds();
    if (!boundsClose(after, geo)) {
      win.setBounds(geo, false);
    }
  } catch { /* ignore */ }
}

function revealTrayMenuWin() {
  if (!trayMenuWin || trayMenuWin.isDestroyed()) return;
  if (trayMenuShowFallback) { clearTimeout(trayMenuShowFallback); trayMenuShowFallback = null; }
  trayMenuShowPending = false;
  if (trayMenuPendingGeo) {
    applyTrayBounds(trayMenuWin, trayMenuPendingGeo);
  }
  trayMenuLastShown = Date.now();
  if (!trayMenuWin.isVisible()) {
    trayMenuWin.show();
  }
  trayMenuWin.focus();
  try {
    trayMenuWin.webContents.send('tray-menu-show');
  } catch { /* ignore */ }
}

function showTrayMenu(eventBounds?: any) {
  if (!tray) return;
  if (trayMenuHideTimer) { clearTimeout(trayMenuHideTimer); trayMenuHideTimer = null; }
  if (trayMenuPrewarmTimer) { clearTimeout(trayMenuPrewarmTimer); trayMenuPrewarmTimer = null; }
  if (trayMenuShowFallback) { clearTimeout(trayMenuShowFallback); trayMenuShowFallback = null; }

  // Never reuse a previously shown/hidden BrowserWindow: Chromium on Windows
  // suspends Viz while hidden and retains/evicts stale DirectComposition frames
  // across hide->show, causing 2nd-click flicker and cross-monitor side jumps.
  if (trayMenuWin && !trayMenuWin.isDestroyed() && trayMenuWin.isVisible()) {
    const stale = trayMenuWin;
    trayMenuWin = null;
    trayMenuLoaded = false;
    try { stale.destroy(); } catch { /* ignore */ }
  }

  trayMenuAnchor = resolveTrayAnchor(eventBounds);
  const geo = trayMenuGeometry(trayMenuAnchor, TRAY_MENU_WINDOW_WIDTH, lastTrayMenuHeight || TRAY_MENU_EST_HEIGHT);
  const w = ensureTrayMenuWin();
  if (!w || w.isDestroyed()) return;

  applyTrayBounds(w, geo);
  trayMenuPendingGeo = geo;

  trayMenuShowPending = true;
  trayMenuShowFallback = setTimeout(() => {
    trayMenuShowFallback = null;
    if (trayMenuShowPending) revealTrayMenuWin();
  }, 450);

  if (trayMenuLoaded) {
    w.webContents.send('tray-menu-state', { ...buildTrayMenuState(), resetView: true, prepareReveal: true });
  }
}

function hideTrayMenu() {
  if (trayMenuHideTimer) { clearTimeout(trayMenuHideTimer); trayMenuHideTimer = null; }
  if (trayMenuShowFallback) { clearTimeout(trayMenuShowFallback); trayMenuShowFallback = null; }
  if (trayMenuPrewarmTimer) { clearTimeout(trayMenuPrewarmTimer); trayMenuPrewarmTimer = null; }
  trayMenuShowPending = false;
  trayMenuPendingGeo = null;
  const win = trayMenuWin;
  trayMenuWin = null;
  trayMenuLoaded = false;
  if (win && !win.isDestroyed()) {
    try { win.destroy(); } catch { /* ignore */ }
  }
  schedulePrewarmTrayMenuWin();
}

function updateTrayMenu() {
  if (!tray) return;
  tray.setToolTip(formatTrayTooltip(getActiveToggleHotkey()));
  if (trayMenuWin && !trayMenuWin.isDestroyed() && !trayMenuWin.webContents.isLoading()) {
    trayMenuWin.webContents.send('tray-menu-state', buildTrayMenuState());
  }
}

function createTray() {
  try {
    tray = new Tray(getTrayIcon());
    tray.setToolTip(formatTrayTooltip(getActiveToggleHotkey()));

    tray.on('click', () => {
      hideTrayMenu();
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (mainWindow.isVisible()) {
        if (hasPasswordHash()) {
          mainWindow.webContents.send('session:shield-enable');
        }
        mainWindow.hide();
      } else {
        restoreWindow();
      }
    });

    tray.on('right-click', (_event, bounds) => {
      showTrayMenu(bounds);
    });
  } catch (err) {
    console.error('Failed to create tray:', err);
  }
}

ipcMain.on('tray-menu-action', (_event, action) => {
  hideTrayMenu();
  if (typeof action === 'string' && action.startsWith('suite-')) {
    const slug = action.slice('suite-'.length);
    if (slug === 'view-all') {
      void shell.openExternal('https://cybergems.org/#apps');
    } else if (slug === 'home') {
      void shell.openExternal('https://cybergems.org');
    } else {
      const app = loadSuiteApps().find((a) => a.slug === slug);
      if (app && isSafeExternalUrl(app.site)) void shell.openExternal(app.site);
    }
    return;
  }
  switch (action) {
    case 'toggle':
      if (isWindowShown()) {
        if (hasPasswordHash()) {
          mainWindow?.webContents.send('session:shield-enable');
        }
        mainWindow?.hide();
      } else {
        restoreWindow();
      }
      break;
    case 'lock':
      requestRendererLock();
      restoreWindow();
      updateTrayMenu();
      break;
    case 'settings':
      restoreWindow();
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('open-settings');
      break;
    case 'about':
      restoreWindow();
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('open-about');
      break;
    case 'help-set-password':
      restoreWindow();
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('open-settings', 'security');
      break;
    case 'help-pin':
      showTrayPinTip(false);
      break;
    case 'help-shortcuts':
      restoreWindow();
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('open-shortcuts');
      break;
    case 'help-star':
      void starRepository().catch(console.error);
      break;
    case 'help-docs':
      shell.openExternal('https://github.com/CyberGems/CyberNotes/wiki');
      break;
    case 'help-faq':
      shell.openExternal('https://github.com/CyberGems/CyberNotes/wiki/FAQ');
      break;
    case 'help-changelog':
      shell.openExternal('https://github.com/CyberGems/CyberNotes/blob/main/CHANGELOG.md');
      break;
    case 'help-report-issue':
      shell.openExternal('https://github.com/CyberGems/CyberNotes/issues');
      break;
    case 'help-copy-diagnostics':
      clipboard.writeText(buildDiagnosticReport());
      break;
    case 'help-website':
      shell.openExternal('https://cybergems.org');
      break;
    case 'help-donate':
      shell.openExternal('https://github.com/CyberGems/CyberNotes#%EF%B8%8F-donate');
      break;
    case 'help-about':
      restoreWindow();
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('open-about');
      break;
    case 'help-check-updates':
      restoreWindow();
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('open-about', { checkUpdates: true });
      break;
    case 'toggle-sticky':
      toggleAllStickyNotes();
      break;
    case 'new-sticky':
      createAndOpenStickyNote();
      break;
    case 'quit':
      isQuitting = true;
      app.quit();
      break;
  }
});

ipcMain.on('tray-menu-hide', () => hideTrayMenu());
ipcMain.on('tray-menu-ready', (event, rect) => {
  if (!trayMenuWin || trayMenuWin.isDestroyed() || event.sender !== trayMenuWin.webContents || !rect) return;
  const pad = TRAY_MENU_SHADOW_PAD;
  const targetW = TRAY_MENU_WINDOW_WIDTH;
  const targetH = Math.round((rect.height || (TRAY_MENU_EST_HEIGHT - 2 * pad)) + 2 * pad);
  lastTrayMenuHeight = targetH;
  if (trayMenuAnchor) {
    const geo = trayMenuGeometry(trayMenuAnchor, targetW, targetH);
    trayMenuPendingGeo = geo;
    if (trayMenuShowPending && rect.prepared) {
      revealTrayMenuWin();
      return;
    }
    if (trayMenuWin.isVisible()) {
      applyTrayBounds(trayMenuWin, geo);
    }
  } else if (trayMenuShowPending && rect.prepared) {
    revealTrayMenuWin();
  }
});

// ─── Tray pin tip (suite standard) ─────────────────────────────────────────
// Standalone frameless window anchored bottom-right above the tray. It shows
// once automatically after onboarding (or on the first launch of an existing
// profile) unless the user chose "Don't show again", and can be reopened from
// the tray Help menu, the title bar menu and Settings.
const TRAY_PIN_TIP_SEEN_KEY = 'has_seen_tray_pin_tip';
let trayPinTipWin: BrowserWindow | null = null;
let trayPinTipTimer: NodeJS.Timeout | null = null;
let trayPinTipShowFallback: NodeJS.Timeout | null = null;
let trayPinTipAutomatic = false;
let trayPinTipLoaded = false;
let trayPinTipPendingReveal = false;
let trayPinTipHeight = TRAY_PIN_TIP_DEFAULT_HEIGHT;

function hasSeenTrayPinTip(): boolean {
  return queryGet('SELECT value FROM settings WHERE key = ?', [TRAY_PIN_TIP_SEEN_KEY])?.value === 'true';
}

function markTrayPinTipSeen(): void {
  if (hasSeenTrayPinTip()) return;
  runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [TRAY_PIN_TIP_SEEN_KEY, 'true']);
}

function isOnboardingPending(): boolean {
  return queryGet('SELECT value FROM settings WHERE key = ?', ['onboarding_pending'])?.value === 'true';
}

function trayPinTipAssetPath(file: string): string {
  return isDev
    ? path.join(__dirname, '..', 'public', file)
    : path.join(app.getAppPath(), 'dist', file);
}

function buildTrayPinTipState() {
  const appearance = readAppearanceSettings();
  return {
    theme: appearance.theme,
    themeVars: appearance.vars,
    colorScheme: appearance.colorScheme,
    lang: appearance.language,
    automatic: trayPinTipAutomatic,
  };
}

function getTrayPinTipWorkArea() {
  try {
    const bounds = tray?.getBounds();
    if (bounds && (bounds.width > 0 || bounds.height > 0)) {
      const display = screen.getDisplayNearestPoint({
        x: Math.round(bounds.x + bounds.width / 2),
        y: Math.round(bounds.y + bounds.height / 2),
      });
      return display.workArea;
    }
  } catch { /* fall back to the primary display */ }
  return screen.getPrimaryDisplay().workArea;
}

function positionTrayPinTip(win: BrowserWindow, requestedHeight: number): void {
  const bounds = computeTrayPinTipBounds(getTrayPinTipWorkArea(), resolveTrayPinTipHeight(requestedHeight));
  trayPinTipHeight = bounds.height;
  try {
    if (!boundsClose(win.getBounds(), bounds)) win.setBounds(bounds, false);
  } catch { /* ignore */ }
}

// The 44 px transparent bleed only carries the card shadow. Electron hit-tests
// the whole window, so the bleed would block the tray icons below the card.
// Watch the cursor while the tip is visible: inside the card the tip takes the
// mouse, outside clicks pass through to the windows below.
const PIN_TIP_BLEED = 44;
let pinTipHoverTimer: ReturnType<typeof setInterval> | null = null;
let pinTipInteractive = false;

function stopPinTipHoverWatch() {
  if (pinTipHoverTimer) { clearInterval(pinTipHoverTimer); pinTipHoverTimer = null; }
  pinTipInteractive = false;
}

function updatePinTipHover() {
  const win = trayPinTipWin;
  if (!win || win.isDestroyed() || !win.isVisible()) return;
  const b = win.getBounds();
  const p = screen.getCursorScreenPoint();
  const inside =
    p.x >= b.x + PIN_TIP_BLEED && p.x <= b.x + b.width - PIN_TIP_BLEED &&
    p.y >= b.y + PIN_TIP_BLEED && p.y <= b.y + b.height - PIN_TIP_BLEED;
  if (inside === pinTipInteractive) return;
  pinTipInteractive = inside;
  win.setIgnoreMouseEvents(!inside, { forward: true });
}

function startPinTipHoverWatch(win: BrowserWindow | null) {
  const target = win || trayPinTipWin;
  if (!target || target.isDestroyed()) return;
  pinTipInteractive = false;
  target.setIgnoreMouseEvents(true, { forward: true });
  if (!pinTipHoverTimer) pinTipHoverTimer = setInterval(updatePinTipHover, 60);
}

function destroyTrayPinTipWin(): void {
  stopPinTipHoverWatch();
  if (trayPinTipShowFallback) {
    clearTimeout(trayPinTipShowFallback);
    trayPinTipShowFallback = null;
  }
  const win = trayPinTipWin;
  trayPinTipWin = null;
  trayPinTipLoaded = false;
  trayPinTipPendingReveal = false;
  if (win && !win.isDestroyed()) {
    try { win.destroy(); } catch { /* ignore */ }
  }
}

function ensureTrayPinTipWin(): BrowserWindow {
  if (trayPinTipWin && !trayPinTipWin.isDestroyed()) return trayPinTipWin;
  trayPinTipLoaded = false;
  trayPinTipPendingReveal = false;

  const win = new BrowserWindow({
    width: TRAY_PIN_TIP_WIDTH,
    height: TRAY_PIN_TIP_DEFAULT_HEIGHT,
    show: false,
    frame: false,
    thickFrame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    paintWhenInitiallyHidden: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: trayPinTipAssetPath('tray-pin-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      backgroundThrottling: false,
    },
  });
  trayPinTipWin = win;
  // Same topmost level as the notification toasts: the taskbar must never cover it.
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());

  const load = useDevRenderer
    ? win.loadURL(new URL('tray-pin-tip.html', getDevRendererUrl()).toString())
    : win.loadFile(path.join(app.getAppPath(), 'dist', 'tray-pin-tip.html'));
  load.catch((error) => {
    console.error('Failed to load the tray pin tip window:', error);
  });

  win.webContents.once('did-finish-load', () => {
    if (trayPinTipWin !== win || win.isDestroyed()) return;
    trayPinTipLoaded = true;
    win.webContents.send('tray-pin-tip-state', buildTrayPinTipState());
    if (trayPinTipPendingReveal) {
      trayPinTipPendingReveal = false;
      positionTrayPinTip(win, trayPinTipHeight);
      startPinTipHoverWatch(win);
      win.showInactive();
    }
  });
  win.on('closed', () => {
    if (trayPinTipWin === win) {
      stopPinTipHoverWatch();
      trayPinTipWin = null;
      trayPinTipLoaded = false;
      trayPinTipPendingReveal = false;
    }
  });
  return win;
}

function showTrayPinTip(automatic: boolean): void {
  if (isQuitting) return;
  if (automatic && !shouldShowAutomaticPinTip(hasSeenTrayPinTip(), isOnboardingPending())) return;
  if (trayPinTipTimer) {
    clearTimeout(trayPinTipTimer);
    trayPinTipTimer = null;
  }
  trayPinTipAutomatic = automatic;
  trayPinTipHeight = TRAY_PIN_TIP_DEFAULT_HEIGHT;
  const win = ensureTrayPinTipWin();
  trayPinTipPendingReveal = true;
  positionTrayPinTip(win, trayPinTipHeight);
  if (trayPinTipLoaded) {
    win.webContents.send('tray-pin-tip-state', buildTrayPinTipState());
  }
  // The renderer reports its real height before showing; if it never does,
  // reveal at the default height so the tip cannot stay invisible forever.
  if (trayPinTipShowFallback) clearTimeout(trayPinTipShowFallback);
  trayPinTipShowFallback = setTimeout(() => {
    trayPinTipShowFallback = null;
    if (trayPinTipWin !== win || win.isDestroyed() || !trayPinTipPendingReveal) return;
    trayPinTipPendingReveal = false;
    startPinTipHoverWatch(win);
    win.showInactive();
  }, 500);
}

function scheduleTrayPinTip(delayMs = 2000): void {
  if (isQuitting || process.platform !== 'win32') return;
  if (trayPinTipTimer) {
    clearTimeout(trayPinTipTimer);
    trayPinTipTimer = null;
  }
  if (!shouldShowAutomaticPinTip(hasSeenTrayPinTip(), isOnboardingPending())) return;
  trayPinTipTimer = setTimeout(() => {
    trayPinTipTimer = null;
    if (!isQuitting && shouldShowAutomaticPinTip(hasSeenTrayPinTip(), isOnboardingPending())) {
      showTrayPinTip(true);
    }
  }, delayMs);
}

function refreshTrayPinTip(): void {
  if (trayPinTipWin && !trayPinTipWin.isDestroyed() && trayPinTipLoaded) {
    trayPinTipWin.webContents.send('tray-pin-tip-state', buildTrayPinTipState());
  }
}

ipcMain.handle('tray-pin-tip:get-state', () => buildTrayPinTipState());

ipcMain.handle('tray-pin-tip:show', () => {
  showTrayPinTip(false);
  return true;
});

ipcMain.on('tray-pin-tip:ready', (event, requestedHeight) => {
  if (!trayPinTipWin || trayPinTipWin.isDestroyed() || event.sender !== trayPinTipWin.webContents) return;
  if (trayPinTipShowFallback) {
    clearTimeout(trayPinTipShowFallback);
    trayPinTipShowFallback = null;
  }
  positionTrayPinTip(trayPinTipWin, requestedHeight);
  trayPinTipPendingReveal = false;
  if (!trayPinTipWin.isVisible()) {
    startPinTipHoverWatch(trayPinTipWin);
    trayPinTipWin.showInactive();
  }
});

ipcMain.on('tray-pin-tip:resize', (event, requestedHeight) => {
  if (!trayPinTipWin || trayPinTipWin.isDestroyed() || event.sender !== trayPinTipWin.webContents) return;
  positionTrayPinTip(trayPinTipWin, requestedHeight);
});

ipcMain.handle('tray-pin-tip:dismiss', (event, dontShow: boolean) => {
  if (!trayPinTipWin || trayPinTipWin.isDestroyed() || event.sender !== trayPinTipWin.webContents) return false;
  if (shouldRememberDismissal(trayPinTipAutomatic, dontShow, hasSeenTrayPinTip())) markTrayPinTipSeen();
  destroyTrayPinTipWin();
  return true;
});

ipcMain.handle('tray-pin-tip:open-settings', async (event, dontShow: boolean) => {
  if (!trayPinTipWin || trayPinTipWin.isDestroyed() || event.sender !== trayPinTipWin.webContents) {
    return { success: false, method: 'uri' as const };
  }
  if (shouldRememberDismissal(trayPinTipAutomatic, dontShow, hasSeenTrayPinTip())) markTrayPinTipSeen();
  const result = await openTaskbarIconSettings();
  if (result.success) destroyTrayPinTipWin();
  return result;
});

// ─── Lock keys toast overlay ────────────────────────────────────────────────
// Always-on-top overlay, shown without focus, that reports Caps/Num/Scroll/Insert lock
// changes over any application. Styled after ModernFlyouts and themed with the
// app tokens so it matches the three themes. The gear button opens Settings at
// the toast card in the Lock keys tab.
let toastWin: BrowserWindow | null = null;
let toastLoaded = false;
let toastPendingPayload: Record<string, unknown> | null = null;
let toastPendingBounds: RectLike | null = null;
let toastFallbackTimer: ReturnType<typeof setTimeout> | null = null;
let toastFallbackMs = 2500;
let toastPreviewTimer: ReturnType<typeof setTimeout> | null = null;
let toastHoverTimer: ReturnType<typeof setInterval> | null = null;
let toastInteractive = false;
// Window state owned by the main process: polling must not depend on the
// hidden window's reported visibility or bounds after a hide/show cycle.
let toastVisible = false;
let toastBounds: RectLike | null = null;
const TOAST_PREVIEW_STEP_MS = 800;
const TOAST_PREVIEW_FIRST_STEP_MS = 1400;
const TOAST_ANCHOR_PREVIEW_MS = 1600;
const TOAST_HOVER_POLL_MS = 30;
const TOAST_HOVER_RECHECK_MS = 80;
let suppressCapsOffToastUntil = 0;

function getToastAssetPath(file: string): string {
  return isDev
    ? path.join(__dirname, '..', 'public', file)
    : path.join(app.getAppPath(), 'dist', file);
}

function readLockKeyToastSettings() {
  const read = (key: string): string | undefined =>
    queryGet('SELECT value FROM settings WHERE key = ?', [key])?.value;
  return parseLockToastSettings({
    caps_lock_toast_enabled: read('caps_lock_toast_enabled'),
    caps_lock_toast_keys: read('caps_lock_toast_keys'),
    caps_lock_toast_anchor: read('caps_lock_toast_anchor'),
    caps_lock_toast_anchors: read('caps_lock_toast_anchors'),
    caps_lock_toast_monitor: read('caps_lock_toast_monitor'),
    caps_lock_toast_duration_ms: read('caps_lock_toast_duration_ms'),
    caps_lock_toast_opacity: read('caps_lock_toast_opacity'),
    caps_lock_toast_show_settings_button: read('caps_lock_toast_show_settings_button'),
    caps_lock_toast_animations: read('caps_lock_toast_animations'),
    caps_lock_toast_hide_fullscreen: read('caps_lock_toast_hide_fullscreen'),
  });
}

function clearToastFallback(): void {
  if (toastFallbackTimer) {
    clearTimeout(toastFallbackTimer);
    toastFallbackTimer = null;
  }
}

// Safety net in case the toast renderer stops answering; it also covers a
// hovered toast (the renderer pauses its own timer while the pointer is over
// the card and tells main to pause this one too). Persistent toasts have no
// auto-dismiss, so they only get a long safety timeout.
const TOAST_PERSISTENT_FALLBACK_MS = 10 * 60_000;
function armToastFallback(durationMs: number): void {
  toastFallbackMs = durationMs;
  clearToastFallback();
  const delay = durationMs === TOAST_DURATION_PERSISTENT_MS
    ? TOAST_PERSISTENT_FALLBACK_MS
    : Math.max(500, durationMs) + 30_000;
  toastFallbackTimer = setTimeout(() => {
    toastFallbackTimer = null;
    hideToastWindow();
  }, delay);
}

function setToastInteractive(interactive: boolean, force = false): void {
  const win = toastWin;
  if (!win || win.isDestroyed()) return;
  if (!force && toastInteractive === interactive) return;
  toastInteractive = interactive;
  win.setIgnoreMouseEvents(!interactive, { forward: true });
  win.webContents.send('toast:hover', interactive);
  if (interactive) clearToastFallback();
  else if (toastVisible) armToastFallback(toastFallbackMs);
}

// Forwarded mouse moves are not reliable on every Windows setup, so the main
// process watches the real cursor while the toast is visible: inside the card
// the overlay accepts clicks, outside it stays click-through. The same signal
// pauses the renderer countdown and reveals the close button. This is the only
// place that toggles hit-testing: the overlay renderer never overrides it.
function updateToastHover(force = false): void {
  const win = toastWin;
  if (!win || win.isDestroyed() || !toastVisible) return;
  const bounds = toastBounds ?? win.getBounds();
  const inside = isPointInsideToastCard(screen.getCursorScreenPoint(), bounds);
  setToastInteractive(inside, force);
}

function startToastHoverWatch(): void {
  if (toastHoverTimer) return;
  toastHoverTimer = setInterval(updateToastHover, TOAST_HOVER_POLL_MS);
  // Re-apply the hit-test state explicitly on every show: the previous hide
  // left the window click-through, and a cached value must not skip the call.
  updateToastHover(true);
}

function stopToastHoverWatch(): void {
  if (toastHoverTimer) {
    clearInterval(toastHoverTimer);
    toastHoverTimer = null;
  }
}

// Shows an already-loaded toast window and starts tracking the cursor. The
// bounds we computed are stored as the source of truth for hit-testing so a
// stale native rect after hide/show cannot keep clicks disabled.
function presentToastWindow(win: BrowserWindow, payload: Record<string, unknown>, bounds: RectLike): void {
  toastBounds = bounds;
  toastVisible = true;
  toastInteractive = false;
  win.setBounds(bounds);
  win.webContents.send('toast:show', payload);
  win.showInactive();
  startToastHoverWatch();
  // Second pass once the window is mapped: Windows can drop a style change
  // issued in the same tick as ShowWindow, and this keeps the second and later
  // appearances as clickable as the first one.
  setTimeout(() => { updateToastHover(true); }, TOAST_HOVER_RECHECK_MS);
}

function ensureToastWin(): BrowserWindow {
  if (toastWin && !toastWin.isDestroyed()) return toastWin;
  toastLoaded = false;
  const win = new BrowserWindow({
    width: TOAST_WINDOW_WIDTH,
    height: TOAST_WINDOW_HEIGHT,
    show: false,
    frame: false,
    thickFrame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    // Chromium can discard WM_LBUTTONDOWN during WM_MOUSEACTIVATE when a
    // Windows widget cannot activate (MA_NOACTIVATEANDEAT). Allow activation
    // on an explicit click; showInactive() still preserves focus on arrival.
    focusable: true,
    paintWhenInitiallyHidden: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: getToastAssetPath('toast-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      backgroundThrottling: false,
    },
  });
  toastWin = win;
  toastInteractive = false;
  toastVisible = false;
  toastBounds = null;
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.loadFile(getToastAssetPath('toast.html')).catch((error) => {
    console.error('Failed to load the lock key toast window:', error);
  });
  win.webContents.once('did-finish-load', () => {
    if (toastWin !== win || win.isDestroyed()) return;
    toastLoaded = true;
    if (toastPendingPayload && toastPendingBounds) {
      const payload = toastPendingPayload;
      const bounds = toastPendingBounds;
      toastPendingPayload = null;
      toastPendingBounds = null;
      presentToastWindow(win, payload, bounds);
    }
  });
  win.on('closed', () => {
    if (toastWin === win) {
      toastWin = null;
      toastLoaded = false;
      toastPendingPayload = null;
      toastPendingBounds = null;
      toastInteractive = false;
      toastVisible = false;
      toastBounds = null;
      stopToastHoverWatch();
      clearToastFallback();
    }
  });
  return win;
}

function hideToastWindow(): void {
  stopToastHoverWatch();
  toastInteractive = false;
  toastVisible = false;
  toastBounds = null;
  clearToastFallback();
  toastPendingPayload = null;
  toastPendingBounds = null;
  const win = toastWin;
  if (win && !win.isDestroyed()) {
    if (win.isVisible()) win.hide();
    win.setIgnoreMouseEvents(true, { forward: true });
  }
}

function destroyToastWindow(): void {
  cancelToastPreview();
  stopToastHoverWatch();
  toastInteractive = false;
  toastVisible = false;
  toastBounds = null;
  clearToastFallback();
  toastPendingPayload = null;
  toastPendingBounds = null;
  const win = toastWin;
  toastWin = null;
  toastLoaded = false;
  if (win && !win.isDestroyed()) win.destroy();
}

function getToastTargetDisplay(monitor: ToastMonitor) {
  return monitor === 'primary'
    ? screen.getPrimaryDisplay()
    : screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
}

function getToastDisplayLabel(display: ReturnType<typeof screen.getPrimaryDisplay>): string {
  const index = screen.getAllDisplays().findIndex(item => item.id === display.id);
  return formatToastDisplayLabel(display.label, index);
}

function showLockKeyToast(key: LockKeyId, active: boolean, options: { force?: boolean; durationMs?: number } = {}): void {
  if (!options.force) cancelToastPreview();
  const settings = readLockKeyToastSettings();
  if (!options.force) {
    if (!settings.enabled || !settings.keys.includes(key)) return;
    if (settings.hideFullscreen && foregroundFullscreen) return;
    if (key === 'caps' && !active && Date.now() < suppressCapsOffToastUntil) return;
  }
  const durationMs = options.durationMs ?? settings.durationMs;
  const display = getToastTargetDisplay(settings.monitor);
  const anchor = resolveToastAnchor(settings.anchors, settings.anchor, display.id);
  const bounds = computeToastBounds(
    display.workArea,
    { width: TOAST_WINDOW_WIDTH, height: TOAST_WINDOW_HEIGHT },
    anchor,
  );
  const appearance = readAppearanceSettings();
  const payload = {
    key,
    active,
    labels: TRANSLATIONS[appearance.language].lockToast,
    themeVars: appearance.vars,
    colorScheme: appearance.colorScheme,
    anchor,
    durationMs,
    persistent: durationMs === TOAST_DURATION_PERSISTENT_MS,
    opacity: settings.opacity,
    showSettingsButton: settings.showSettingsButton,
    animations: settings.animations,
  };
  const win = ensureToastWin();
  if (!win.isDestroyed()) {
    if (toastLoaded) {
      presentToastWindow(win, payload, bounds);
    } else {
      toastPendingPayload = payload;
      toastPendingBounds = bounds;
    }
  }
  armToastFallback(durationMs);
}

function openLockToastSettings(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  // While the session is locked, just bring the app (lock screen) forward;
  // Settings can be opened after unlocking.
  const locked = shouldLockBeforeShow();
  restoreWindow();
  if (!locked) {
    mainWindow.webContents.send('open-settings', 'lockKeys', 'caps-lock-toast');
  }
}

ipcMain.on('toast:hidden', (event) => {
  if (toastWin && !toastWin.isDestroyed() && event.sender === toastWin.webContents) {
    cancelToastPreview();
    hideToastWindow();
  }
});

ipcMain.on('toast:cancel-preview', (event) => {
  if (toastWin && !toastWin.isDestroyed() && event.sender === toastWin.webContents) {
    cancelToastPreview();
  }
});

ipcMain.on('toast:open-settings', (event) => {
  if (!toastWin || toastWin.isDestroyed() || event.sender !== toastWin.webContents) return;
  cancelToastPreview();
  hideToastWindow();
  openLockToastSettings();
});

function cancelToastPreview(): void {
  if (toastPreviewTimer) {
    clearTimeout(toastPreviewTimer);
    toastPreviewTimer = null;
  }
}

// Preview rotates through the notified keys, showing each key On and Off so
// the user can check every glyph, state pill and the shared sound mapping.
function startToastPreview(keys: LockKeyId[]): void {
  cancelToastPreview();
  const settings = readLockKeyToastSettings();
  const targetKeys = keys.length > 0 ? keys : [...LOCK_KEY_IDS];
  const steps: LockKeyChange[] = [];
  for (const key of targetKeys) {
    steps.push({ key, active: true });
    steps.push({ key, active: false });
  }
  // Keep timed previews on screen long enough that a short configured
  // duration never cuts a step before the next one replaces it.
  const previewDuration = settings.durationMs === TOAST_DURATION_PERSISTENT_MS
    ? TOAST_DURATION_PERSISTENT_MS
    : Math.max(settings.durationMs, TOAST_PREVIEW_FIRST_STEP_MS + 400);
  let index = 0;
  const runNext = () => {
    toastPreviewTimer = null;
    const step = steps[index++];
    if (!step) return;
    showLockKeyToast(step.key, step.active, { force: true, durationMs: previewDuration });
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('lock-toast-preview-step', { key: step.key, active: step.active });
    }
    if (index < steps.length) {
      toastPreviewTimer = setTimeout(runNext, index === 1 ? TOAST_PREVIEW_FIRST_STEP_MS : TOAST_PREVIEW_STEP_MS);
    }
  };
  runNext();
}

ipcMain.handle('toast:preview', (_e: any, key?: unknown, active?: boolean) => {
  if (isLockKeyId(key)) {
    cancelToastPreview();
    showLockKeyToast(key, typeof active === 'boolean' ? active : true, { force: true });
    return true;
  }
  const settings = readLockKeyToastSettings();
  startToastPreview(settings.keys);
  return true;
});

ipcMain.handle('toast:get-target-display', () => {
  const settings = readLockKeyToastSettings();
  const display = getToastTargetDisplay(settings.monitor);
  return {
    displayId: String(display.id),
    anchor: resolveToastAnchor(settings.anchors, settings.anchor, display.id),
    label: getToastDisplayLabel(display),
  };
});

// Brief forced toast at the configured position so the user sees where it
// lands after changing the corner or the target monitor, even when the
// configured duration is persistent.
function previewToastAtCurrentPosition(): void {
  const settings = readLockKeyToastSettings();
  cancelToastPreview();
  const previewKey = settings.keys[0] ?? 'caps';
  const previewDuration = settings.durationMs === TOAST_DURATION_PERSISTENT_MS
    ? TOAST_ANCHOR_PREVIEW_MS
    : Math.min(settings.durationMs, TOAST_ANCHOR_PREVIEW_MS);
  showLockKeyToast(previewKey, true, { force: true, durationMs: previewDuration });
}

ipcMain.handle('toast:preview-position', () => {
  previewToastAtCurrentPosition();
  return true;
});

ipcMain.handle('toast:set-anchor', (_e: any, anchor: unknown) => {
  const safeAnchor = parseToastAnchor(anchor);
  const settings = readLockKeyToastSettings();
  const display = getToastTargetDisplay(settings.monitor);
  const nextAnchors = { ...settings.anchors, [String(display.id)]: safeAnchor };
  const value = serializeToastAnchorMap(nextAnchors);
  runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['caps_lock_toast_anchors', value]);
  broadcastSettingChanged('caps_lock_toast_anchors', value);
  previewToastAtCurrentPosition();
  return { ok: true, displayId: String(display.id), anchor: safeAnchor };
});

const MAIN_WINDOW_MIN_WIDTH = 840;
const MAIN_WINDOW_MIN_HEIGHT = 560;
const MAIN_WINDOW_HORIZONTAL_MARGIN = 48;
const MAIN_WINDOW_VERTICAL_MARGIN = 16;

function getValidWindowBounds(savedBoundsJson: string | null | undefined) {
  const primaryDisplay = screen.getPrimaryDisplay();
  const primaryWorkArea = primaryDisplay.workArea;

  const defaultWidth = Math.min(1100, Math.max(900, Math.round(primaryWorkArea.width * 0.75)));
  const defaultHeight = Math.min(700, Math.max(600, Math.round(primaryWorkArea.height * 0.75)));

  let parsed: any = null;
  if (savedBoundsJson) {
    try {
      parsed = JSON.parse(savedBoundsJson);
    } catch (_) {}
  }
  if (!parsed || typeof parsed !== 'object') parsed = {};

  const width = typeof parsed.width === 'number' && parsed.width >= 320 ? parsed.width : defaultWidth;
  const height = typeof parsed.height === 'number' && parsed.height >= 240 ? parsed.height : defaultHeight;
  const x = typeof parsed.x === 'number' ? parsed.x : undefined;
  const y = typeof parsed.y === 'number' ? parsed.y : undefined;

  const allDisplays = screen.getAllDisplays();
  const savedDisplayId = typeof (parsed as any).displayId === 'number' ? (parsed as any).displayId as number : undefined;

  // Pantalla guardada primero (estable entre DPIs distintos); si ya no
  // existe, la que más solape; si no, la primaria.
  let target = savedDisplayId !== undefined
    ? allDisplays.find((d) => d.id === savedDisplayId)
    : undefined;
  if (!target && x !== undefined && y !== undefined) {
    target = allDisplays.find((d) => {
      const wa = d.workArea;
      return (
        x + 150 > wa.x &&
        x < wa.x + wa.width &&
        y + 40 > wa.y &&
        y < wa.y + wa.height
      );
    });
  }
  if (!target) target = primaryDisplay;

  // El mínimo preferido se reduce si no cabe en el área útil del monitor.
  return fitWindowToWorkArea(
    { width, height },
    target.workArea,
    { width: MAIN_WINDOW_MIN_WIDTH, height: MAIN_WINDOW_MIN_HEIGHT },
    { width: MAIN_WINDOW_HORIZONTAL_MARGIN, height: MAIN_WINDOW_VERTICAL_MARGIN },
  );
}

function createWindow() {
  // Recuperar estado de ventana guardado con validación de pantalla
  const boundsJson = queryGet('SELECT value FROM settings WHERE key = ?', ['window_bounds']);
  const isMaximizedVal = queryGet('SELECT value FROM settings WHERE key = ?', ['is_maximized']);

  const { bounds: winBounds, minimum: winMinimum } = getValidWindowBounds(boundsJson?.value);

  const appearance = readAppearanceSettings();
  mainWindow = new BrowserWindow({
    width: winBounds.width,
    height: winBounds.height,
    x: winBounds.x,
    y: winBounds.y,
    center: false,
    minWidth: winMinimum.width,
    minHeight: winMinimum.height,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: appearance.vars['--loader-edge'],
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
    show: false,
  });

  // On Windows with mixed display scales, BrowserWindow's constructor can
  // enlarge the requested size when placing the window on a secondary display.
  // setBounds uses the correct display scale once the native window exists.
  mainWindow.setBounds(winBounds);

  // Guardar estado al cambiar (debounce: evitar N flushes durante resize/drag)
  let windowStateTimer: ReturnType<typeof setTimeout> | null = null;
  let initialPlacementActive = isMaximizedVal?.value !== 'true';
  let placementTimer: ReturnType<typeof setTimeout> | null = null;
  let placementEndTimer: ReturnType<typeof setTimeout> | null = null;
  const correctInitialPlacement = () => {
    if (!initialPlacementActive || !mainWindow || mainWindow.isDestroyed()
      || !mainWindow.isVisible() || mainWindow.isMaximized()) return;
    if (needsPlacementCorrection(mainWindow.getBounds(), winBounds)) {
      mainWindow.setBounds(winBounds);
    }
  };
  const schedulePlacementCorrection = () => {
    if (!initialPlacementActive || placementTimer) return;
    placementTimer = setTimeout(() => {
      placementTimer = null;
      correctInitialPlacement();
    }, 0);
  };
  const saveWindowState = (immediate = false) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;

    const doSave = () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      const bounds = mainWindow.getBounds();
      const display = screen.getDisplayMatching(bounds);
      const isMax = isVisiblyMaximized(mainWindow.isMaximized(), bounds, display.workArea);
      const isMin = mainWindow.isMinimized();
      const isFull = mainWindow.isFullScreen();

      if (!isMin) {
        runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['is_maximized', isMax ? 'true' : 'false']);
      }

      if (!isMax && !isMin && !isFull) {
        if (bounds.width >= 320 && bounds.height >= 240) {
          runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['window_bounds', JSON.stringify({ ...bounds, displayId: display.id })]);
        }
      } else {
        try {
          const nb = mainWindow.getNormalBounds();
          if (nb && nb.width >= 320 && nb.height >= 240) {
            const disp = screen.getDisplayMatching(nb);
            runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['window_bounds', JSON.stringify({ ...nb, displayId: disp.id })]);
          }
        } catch (_) {}
      }
    };

    if (immediate) {
      if (windowStateTimer) clearTimeout(windowStateTimer);
      windowStateTimer = null;
      doSave();
      return;
    }
    if (windowStateTimer) clearTimeout(windowStateTimer);
    windowStateTimer = setTimeout(doSave, 300);
  };

  mainWindow.on('resize', () => { schedulePlacementCorrection(); saveWindowState(false); });
  mainWindow.on('move', () => { schedulePlacementCorrection(); saveWindowState(false); });
  // These events are emitted for manual moves/resizes, not setBounds. Once the
  // user changes the window, its position and size take precedence.
  mainWindow.on('will-move', () => { initialPlacementActive = false; });
  mainWindow.on('will-resize', () => { initialPlacementActive = false; });
  mainWindow.on('close', () => saveWindowState(true));
  mainWindow.on('maximize', () => {
    initialPlacementActive = false;
    saveWindowState(true);
    mainWindow?.webContents.send('window:maximized-state', true);
  });
  mainWindow.on('unmaximize', () => {
    saveWindowState(true);
    mainWindow?.webContents.send('window:maximized-state', false);
  });
  mainWindow.on('hide', () => {
    saveWindowState(true);
    updateTrayMenu();
  });

  // Manejar minimizar (Bandeja de sistema)
  mainWindow.on('minimize', () => {
    if (hasPasswordHash()) {
      mainWindow?.webContents.send('session:shield-enable');
    }
    const minimizeToTray = queryGet('SELECT value FROM settings WHERE key = ?', ['minimize_to_tray']);
    if (minimizeToTray?.value === 'true') {
      mainWindow?.hide();
    }
  });

  mainWindow.on('restore', () => {
    if (shouldLockBeforeShow()) {
      markLocked();
      mainWindow?.webContents.send('session:force-lock');
    } else {
      mainWindow?.webContents.send('session:shield-disable');
    }
  });

  mainWindow.on('show', () => {
    if (shouldLockBeforeShow()) {
      markLocked();
      mainWindow?.webContents.send('session:force-lock');
    }
    updateTrayMenu();
  });
  // Windows can move a restored window again after its first show on a monitor
  // with a different scale. Correct those native move/resize events until the
  // user interacts with the window or startup placement has settled.
  mainWindow.once('show', () => {
    correctInitialPlacement();
    placementEndTimer = setTimeout(() => { initialPlacementActive = false; }, 10_000);
  });
  mainWindow.on('closed', () => {
    if (placementTimer) clearTimeout(placementTimer);
    if (placementEndTimer) clearTimeout(placementEndTimer);
    screen.removeListener('display-metrics-changed', onDisplayMetricsChanged);
    screen.removeListener('display-removed', onDisplayRemoved);
    // The hidden toast window must not keep the process alive after the main
    // window is gone (window-all-closed never fires while it exists).
    destroyToastWindow();
  });

  // A window moved onto a smaller display needs a smaller native minimum too.
  // Otherwise Windows can keep it larger than the destination work area.
  const fitToCurrentDisplay = (repositionIfOutside: boolean) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const isMax = mainWindow.isMaximized();
    const isMin = mainWindow.isMinimized();
    const isFull = mainWindow.isFullScreen();
    const current = isMax || isMin || isFull ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    const workArea = screen.getDisplayMatching(current).workArea;
    const fitted = fitWindowToWorkArea(
      current,
      workArea,
      { width: MAIN_WINDOW_MIN_WIDTH, height: MAIN_WINDOW_MIN_HEIGHT },
      { width: MAIN_WINDOW_HORIZONTAL_MARGIN, height: MAIN_WINDOW_VERTICAL_MARGIN },
    );
    const [minWidth, minHeight] = mainWindow.getMinimumSize();
    if (minWidth !== fitted.minimum.width || minHeight !== fitted.minimum.height) {
      mainWindow.setMinimumSize(fitted.minimum.width, fitted.minimum.height);
    }
    if (isMax || isMin || isFull) return;
    const tooLarge = current.width > fitted.bounds.width + 3 || current.height > fitted.bounds.height + 3;
    const outside = current.x < workArea.x || current.y < workArea.y
      || current.x + current.width > workArea.x + workArea.width
      || current.y + current.height > workArea.y + workArea.height;
    if (tooLarge || (repositionIfOutside && outside)) {
      mainWindow.setBounds(fitted.bounds);
    }
  };
  const onDisplayMetricsChanged = () => fitToCurrentDisplay(true);
  const onDisplayRemoved = () => fitToCurrentDisplay(true);
  mainWindow.on('moved', () => fitToCurrentDisplay(false));
  screen.on('display-metrics-changed', onDisplayMetricsChanged);
  screen.on('display-removed', onDisplayRemoved);

  // Manejar cierre (Bandeja de sistema)
  // Primera vez: preguntar qué hacer (estilo CyberPaste) salvo elección recordada.
  mainWindow.on('close', (event) => {
    // Alt+F4 arrives as a native close before its keydown: while Alt is held
    // the close is an explicit quit, so the tray choice and the first-close
    // dialog are skipped. The unsaved-changes dialog below still runs.
    // Captured once: a blur during the close must not clear it mid-handler.
    const altQuit = altHeld;
    if (altQuit && !isQuitting) {
      isQuitting = true;
    }
    if (!isQuitting) {
      const remembered = queryGet('SELECT value FROM settings WHERE key = ?', ['close_choice_remembered']);
      if (remembered?.value !== 'true') {
        event.preventDefault();
        // Restore window so the user can see the custom dialog
        restoreWindow();
        mainWindow?.webContents.send('confirm-first-close');
        return false;
      }
    }

    const closeToTray = queryGet('SELECT value FROM settings WHERE key = ?', ['close_to_tray']);
    if (closeToTray?.value === 'true' && !isQuitting) {
      event.preventDefault();
      if (hasPasswordHash()) {
        mainWindow?.webContents.send('session:shield-enable');
      }
      mainWindow?.hide();
      return false;
    }
    
    if (hasUnsavedChanges) {
      event.preventDefault();
      // Restore window so the user can see the custom dialog
      restoreWindow();
      // Send confirmation request to renderer — CyberNotes styled dialog
      mainWindow?.webContents.send('confirm-unsaved-exit');
      return false;
    }
    
    // Destruir tray si la ventana se cierra completamente y no hay notas flotantes abiertas
    if (stickyWindows.size === 0 && tray && !tray.isDestroyed()) {
      tray.destroy();
      tray = null;
    }

    // An Alt+F4 quit must take the process with it, floating notes included:
    // window-all-closed already fired for the main window while the tray was
    // still alive. A close the unsaved-changes dialog cancelled never reaches
    // this point.
    if (altQuit) setImmediate(() => app.quit());
  });

  // Interceptar links para abrir en el navegador por defecto.
  // Misma validacion estricta que shell:openExternal (solo http/https).
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // A top-level navigation would replace the app page and run the preload
  // bridge in another origin. Reloads of the same page stay allowed; any other
  // target is cancelled and, when safe, opened in the system browser.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url === mainWindow?.webContents.getURL()) return;
    event.preventDefault();
    if (isSafeExternalUrl(url)) void shell.openExternal(url);
  });

  // Un renderer que muere no debe dejar una ventana muerta: una recarga la
  // reconstruye desde la base de datos.
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') return;
    console.error('Main renderer died:', details.reason);
    mainWindow?.webContents.reload();
  });

  // Interceptar click derecho para enviar sugerencias de ortografía al frontend
  mainWindow.webContents.on('context-menu', (event, params) => {
    event.preventDefault();
    const imageSrc =
      params.mediaType === 'image' && params.srcURL
        ? params.srcURL
        : (params.hasImageContents && params.srcURL ? params.srcURL : null);
    mainWindow?.webContents.send('context-menu-data', {
      x: params.x,
      y: params.y,
      suggestions: params.dictionarySuggestions,
      misspelledWord: params.misspelledWord,
      linkURL: params.linkURL,
      imageSrc,
    });
  });
  

  const showOnReady = !process.argv.includes('--hidden');
  if (showOnReady && isMaximizedVal?.value === 'true') {
    // maximize() also shows the native window. Keep it transparent until its
    // first frame is painted at the final size, preserving the normal bounds.
    mainWindow.setOpacity(0);
    mainWindow.maximize();
  }

  mainWindow.once('ready-to-show', () => {
    if (!showOnReady) return;
    mainWindow!.setOpacity(1);
    mainWindow!.show();
    mainWindow!.focus();
    mainWindow!.webContents.focus();
  });

  const load = useDevRenderer
    ? mainWindow.loadURL(getDevRendererUrl())
    : mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  load.then(() => {
    // The window waits hidden for its first paint, and ready-to-show only
    // fires when that paint lands. When the paint never lands (a stale GPU
    // cache of another build of the app is enough) the app would run
    // forever without a window, which is exactly what the user sees the
    // moment the installer closes. Three seconds after the load settles the
    // window is revealed anyway, and a late paint fills it in. A --hidden
    // launch stays hidden on purpose.
    if (!showOnReady) return;
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
        mainWindow.setOpacity(1);
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.focus();
      }
    }, 3000);
  }).catch(error => console.error('Failed to load the main window:', error));
}

// ─── IPC Handlers ──────────────────────────────────────────────────────────

// -- Ventana --
ipcMain.handle('window-minimize', () => {
  if (hasPasswordHash()) {
    mainWindow?.webContents.send('session:shield-enable');
  }
  const minimizeToTray = queryGet('SELECT value FROM settings WHERE key = ?', ['minimize_to_tray']);
  if (minimizeToTray?.value === 'true') {
    mainWindow?.hide();
  } else {
    mainWindow?.minimize();
  }
});
ipcMain.handle('window-maximize-toggle', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    const b = mainWindow.getBounds();
    const currentDisplay = screen.getDisplayMatching(b);
    const wa = currentDisplay.workArea;
    if (b.width >= wa.width || b.height >= wa.height) {
      const targetW = Math.min(1100, Math.round(wa.width * 0.85));
      const targetH = Math.min(700, Math.round(wa.height * 0.85));
      mainWindow.setBounds({
        width: targetW,
        height: targetH,
        x: Math.round(wa.x + (wa.width - targetW) / 2),
        y: Math.round(wa.y + (wa.height - targetH) / 2),
      });
    }
  } else {
    mainWindow.maximize();
  }
});
ipcMain.handle('window:is-maximized', () => {
  return !!(mainWindow && !mainWindow.isDestroyed() && mainWindow.isMaximized());
});
ipcMain.handle('window-close', () => mainWindow?.close());
ipcMain.handle('window:unsavedChanges:set', (_e: any, val: boolean) => {
  hasUnsavedChanges = val;
});
/** URLs que el renderer puede pedir abrir en el navegador (solo http/https). */
function isSafeExternalUrl(url: unknown): url is string {
  return typeof url === 'string' && /^https?:\/\/[^\s]+$/i.test(url);
}

/** True when candidate resolves strictly inside root (not root itself). */
function isInsideDirectory(candidate: string, root: string): boolean {
  if (typeof candidate !== 'string' || typeof root !== 'string') return false;
  const resolvedRoot = path.resolve(root);
  const resolvedCandidate = path.resolve(candidate);
  const relative = path.relative(resolvedRoot, resolvedCandidate);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

/** DevTools solo en desarrollo o con flag --debug: un renderer comprometido no debe abrirlas en prod. */
ipcMain.handle('open-dev-tools', () => {
  if (!isDev && !process.argv.includes('--debug')) return false;
  mainWindow?.webContents.openDevTools({ mode: 'detach' });
  return true;
});
ipcMain.handle('open-data-folder', () => shell.openPath(userDataPath));
ipcMain.handle('open-logs-folder', () => shell.openPath(path.join(userDataPath, 'logs')));
ipcMain.handle('log:renderer-error', (_e: any, message: string) => logRendererError(message));
ipcMain.handle('replace-misspelling', (e: any, word: string) =>
  // En la ventana que lo pide (principal o flotante), no siempre la principal.
  (e.sender as any)?.replaceMisspelling?.(word));
ipcMain.handle('add-to-dictionary', (_e: any, word: string) => {
  if (typeof word !== 'string') return false;
  const clean = word.trim().slice(0, 100);
  if (!clean) return false;
  session.defaultSession.addWordToSpellCheckerDictionary(clean);
  return true;
});
ipcMain.handle('spell:listWords', async () => {
  try {
    const ses: any = mainWindow && !mainWindow.isDestroyed()
      ? mainWindow.webContents.session
      : session.defaultSession;
    const words: unknown = await ses.listWordsInSpellCheckerDictionary();
    return { ok: true, words: Array.isArray(words) ? words.filter((w): w is string => typeof w === 'string') : [] };
  } catch (err) {
    return { ok: false, words: [], error: String((err as Error)?.message || err) };
  }
});
ipcMain.handle('spell:removeWord', (_e: any, word: string) => {
  try {
    if (typeof word !== 'string') return { ok: false };
    const clean = word.trim().slice(0, 100);
    if (!clean) return { ok: false };
    const ses: any = mainWindow && !mainWindow.isDestroyed()
      ? mainWindow.webContents.session
      : session.defaultSession;
    ses.removeWordFromSpellCheckerDictionary(clean);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String((err as Error)?.message || err) };
  }
});
/** Limites para imagenes copiadas al portapapeles desde el renderer. */
const CLIPBOARD_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const CLIPBOARD_DATA_URL_MAX_CHARS = 15 * 1024 * 1024;
handleUnlocked('clipboard:writeImage', async (_e: any, url: string) => {
  try {
    if (!url || typeof url !== 'string') return false;
    let img = nativeImage.createEmpty();

    if (url.startsWith('data:')) {
      if (url.length > CLIPBOARD_DATA_URL_MAX_CHARS) return false;
      img = nativeImage.createFromDataURL(url);
    } else if (url.startsWith(`${IMAGE_SCHEME}:`)) {
      const name = parseImageUrl(url);
      if (!name) return false;
      const filePath = path.join(imagesPath, name);
      if (!fs.existsSync(filePath)) return false;
      img = nativeImage.createFromBuffer(readImage(filePath));
    } else if (url.startsWith('file:')) {
      let filePath: string;
      try {
        filePath = fileURLToPath(url);
      } catch {
        filePath = decodeURIComponent(url.replace(/^file:\/\//i, '').replace(/^\//, ''));
      }
      // Only attached images may be read through this branch. A renderer that
      // can exfiltrate arbitrary paths could copy the database to the clipboard.
      if (!isInsideDirectory(filePath, imagesPath)) return false;
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return false;
      img = nativeImage.createFromBuffer(readImage(filePath));
    } else {
      // Solo http/https remotos: sin file:, sin protocolos exoticos, con tope de tamano.
      if (!isSafeExternalUrl(url)) return false;
      const response = await net.fetch(url);
      if (!response.ok) return false;
      const buf = Buffer.from(await response.arrayBuffer());
      if (buf.length > CLIPBOARD_IMAGE_MAX_BYTES) return false;
      img = nativeImage.createFromBuffer(buf);
    }

    if (img.isEmpty()) return false;
    clipboard.writeImage(img);
    return true;
  } catch (err) {
    console.error('[CyberNotes] clipboard:writeImage failed:', err);
    return false;
  }
});
ipcMain.handle('unlock-caps-lock', async () => {
  if (process.platform !== 'win32') return false;
  // The editor shows its own "auto-unlocked" toast for this transition, so the
  // generic Caps Lock Off toast is skipped to avoid two notifications.
  suppressCapsOffToastUntil = Date.now() + 2500;
  const state = await lockKeysWorker.run('UNLOCK_CAPS');
  if (state) return true;
  return new Promise((resolve) => {
    const psScript = "Add-Type -AssemblyName System.Windows.Forms; if ([System.Windows.Forms.Control]::IsKeyLocked('CapsLock')) { (New-Object -ComObject WScript.Shell).SendKeys('{CAPSLOCK}'); Write-Host 'unlocked' } else { Write-Host 'already-off' }";
    exec(`powershell -Command "${psScript}"`, (err, stdout) => {
      if (err) {
        console.error('Failed to unlock caps lock:', err);
        resolve(false);
      } else {
        const out = stdout.trim();
        resolve(out === 'unlocked' || out === 'already-off');
      }
    });
  });
});

ipcMain.handle('check-caps-lock', async () => {
  if (process.platform !== 'win32') return false;
  const state = await lockKeysWorker.run('STATE');
  if (state) return state.caps;
  return new Promise((resolve) => {
    const psScript = "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Control]::IsKeyLocked('CapsLock')";
    exec(`powershell -Command "${psScript}"`, (err, stdout) => {
      if (err) {
        resolve(false);
      } else {
        resolve(stdout.trim().toLowerCase() === 'true');
      }
    });
  });
});

ipcMain.handle('check-num-lock', async () => {
  if (process.platform !== 'win32') return false;
  const state = await lockKeysWorker.run('STATE');
  if (state) return state.num;
  return new Promise((resolve) => {
    const psScript = "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Control]::IsKeyLocked('NumLock')";
    exec(`powershell -Command "${psScript}"`, (err, stdout) => {
      if (err) {
        resolve(false);
      } else {
        resolve(stdout.trim().toLowerCase() === 'true');
      }
    });
  });
});

ipcMain.handle('check-scroll-lock', async () => {
  if (process.platform !== 'win32') return false;
  const state = await lockKeysWorker.run('STATE');
  if (state) return state.scroll;
  return new Promise((resolve) => {
    const psScript = "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Control]::IsKeyLocked('ScrollLock')";
    exec(`powershell -Command "${psScript}"`, (err, stdout) => {
      if (err) {
        resolve(false);
      } else {
        resolve(stdout.trim().toLowerCase() === 'true');
      }
    });
  });
});

// Insert has no IsKeyLocked entry; the worker reads its toggle bit. Returns
// null when the worker is unavailable so the editor keeps its local state.
ipcMain.handle('check-insert-lock', async () => {
  const state = await lockKeysWorker.run('STATE');
  return state ? state.insert : null;
});

function sendSyntheticLockKey(key: 'CAPSLOCK' | 'NUMLOCK'): Promise<boolean> {
  if (process.platform !== 'win32') return Promise.resolve(false);
  return new Promise((resolve) => {
    const psScript = `Add-Type -AssemblyName System.Windows.Forms; (New-Object -ComObject WScript.Shell).SendKeys('{${key}}'); Write-Host 'sent'`;
    exec(`powershell -Command "${psScript}"`, (err, stdout) => {
      if (err) {
        console.error(`Failed to send synthetic ${key} key:`, err);
        resolve(false);
      } else {
        resolve(stdout.trim() === 'sent');
      }
    });
  });
}

ipcMain.handle('toggle-caps-lock', async () => {
  const state = await lockKeysWorker.run('TOGGLE_CAPS');
  return state ? true : sendSyntheticLockKey('CAPSLOCK');
});
ipcMain.handle('toggle-num-lock', async () => {
  const state = await lockKeysWorker.run('TOGGLE_NUM');
  return state ? true : sendSyntheticLockKey('NUMLOCK');
});
// Clicking the INS badge injects a real Insert key so the watcher (and with
// it the toast and the global sound) reacts to it like the physical key.
// Returns the resulting overtype state, or null when the worker is unavailable.
ipcMain.handle('toggle-insert-lock', async () => {
  const state = await lockKeysWorker.run('TOGGLE_INSERT');
  return state ? state.insert : null;
});

// ─── Corrector ortográfico (diccionarios) ────────────────────────────────
// Chromium expone los diccionarios disponibles; la app permite varios a la
// vez (ideal bilingüe) más un interruptor maestro. Todo 100% local.
const SPELL_DEFAULT_LANGS = ['es-ES', 'en-US'];

function getAvailableSpellLangs(): string[] {
  try {
    const ses: any = mainWindow && !mainWindow.isDestroyed()
      ? mainWindow.webContents.session
      : session.defaultSession;
    const list: unknown = ses.availableSpellCheckerLanguages;
    if (Array.isArray(list)) {
      const clean = list.filter((c): c is string => typeof c === 'string' && c.length >= 2 && c.length <= 12);
      if (clean.length > 0) return clean;
    }
  } catch {
    /* sin lista: respaldo curado */
  }
  return [...SPELL_DEFAULT_LANGS];
}

function readSpellState(): { available: string[]; enabled: boolean; languages: string[] } {
  const available = getAvailableSpellLangs();
  const enabledRow = queryGet('SELECT value FROM settings WHERE key = ?', ['spellcheck_enabled']);
  const enabled = !enabledRow || enabledRow.value !== 'false';
  const langsRow = queryGet('SELECT value FROM settings WHERE key = ?', ['spellcheck_languages']);
  let languages: string[] = [...SPELL_DEFAULT_LANGS];
  if (langsRow) {
    try {
      const parsed: unknown = JSON.parse(langsRow.value);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((c): c is string => typeof c === 'string' && available.includes(c));
        if (valid.length > 0) languages = [...new Set(valid)];
      }
    } catch {
      /* JSON corrupto: defaults */
    }
  } else {
    languages = SPELL_DEFAULT_LANGS.filter((c) => available.includes(c));
    if (languages.length === 0) languages = available.slice(0, 1);
  }
  return { available, enabled, languages };
}

function applySpellSettings(): { available: string[]; enabled: boolean; languages: string[] } {
  const state = readSpellState();
  try {
    const sessions = new Set<any>([session.defaultSession]);
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) sessions.add(win.webContents.session);
    }
    for (const ses of sessions) {
      try {
        ses.setSpellCheckerEnabled(state.enabled);
        if (state.enabled && state.languages.length > 0) {
          ses.setSpellCheckerLanguages(state.languages);
        }
      } catch {
        /* una sesión no debe tumbar a las demás */
      }
    }
  } catch (err) {
    console.error('[spell] apply failed:', err);
  }
  return state;
}

ipcMain.handle('spell:getState', () => {
  try {
    return { ok: true, ...readSpellState() };
  } catch (err) {
    return { ok: false, error: String((err as Error)?.message || err) };
  }
});

ipcMain.handle('spell:setState', (_e: any, patch: { enabled?: boolean; languages?: string[] }) => {
  try {
    const available = getAvailableSpellLangs();
    if (typeof patch.enabled === 'boolean') {
      runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [
        'spellcheck_enabled',
        patch.enabled ? 'true' : 'false',
      ]);
    }
    if (Array.isArray(patch.languages)) {
      const valid = [...new Set(patch.languages.filter((c) => typeof c === 'string' && available.includes(c)))];
      if (valid.length > 0) {
        runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [
          'spellcheck_languages',
          JSON.stringify(valid),
        ]);
      }
    }
    return { ok: true, ...applySpellSettings() };
  } catch (err) {
    return { ok: false, error: String((err as Error)?.message || err) };
  }
});

// -- Updates (handled by electron/updater.ts via update:check|download|install) --
ipcMain.handle('app:getVersions', () => getVersionInfo());

ipcMain.handle('app:getUserName', () => {
  try {
    return os.userInfo().username || process.env.USERNAME || process.env.USER || null;
  } catch {
    return process.env.USERNAME || process.env.USER || null;
  }
});

ipcMain.handle('shell:openExternal', (_e: any, url: string) => {
  if (isSafeExternalUrl(url)) {
    return shell.openExternal(url);
  }
  return false;
});

function resolveOpenTaskbarSettingsExe(): string | null {
  const candidates = [
    path.join(process.resourcesPath || '', 'open-taskbar-settings.exe'),
    path.join(__dirname, '..', 'electron', 'open-taskbar-settings.exe'),
    path.join(app.getAppPath(), 'electron', 'open-taskbar-settings.exe'),
    path.join(__dirname, 'open-taskbar-settings.exe')
  ];
  return candidates.find((c) => {
    try {
      return fs.existsSync(c);
    } catch (_) {
      return false;
    }
  }) || null;
}

async function openTaskbarIconSettings(): Promise<{ success: boolean; method: 'native' | 'uri' }> {
  const helperPath = resolveOpenTaskbarSettingsExe();
  if (process.platform === 'win32' && helperPath) {
    try {
      const child = spawn(helperPath, [], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true
      });
      child.once('error', (error) => {
        console.warn('Taskbar settings helper failed; opening Windows Settings:', error.message);
        void shell.openExternal('ms-settings:taskbar');
      });
      child.unref();
      return { success: true, method: 'native' };
    } catch (error) {
      console.warn('Taskbar settings helper unavailable; using Windows Settings:', error);
    }
  }

  await shell.openExternal('ms-settings:taskbar');
  return { success: true, method: 'uri' };
}

// -- Auth --
// Un solo throttle para el secreto de la app: la misma comparación bcrypt
// protege el desbloqueo y la revalidación de contraseña actual en Ajustes.
const passwordThrottle = createAttemptThrottle(PASSWORD_THROTTLE);

/** Compara el secreto actual sin tocar el contador de intentos: cada canal decide cuándo reiniciarlo. */
async function passwordMatches(secret: unknown): Promise<boolean> {
  if (vault.meta) {
    const master = typeof secret === 'string' && unwrap(vault.meta, secret, 'password');
    if (!master) return false;
    master.fill(0);
    return true;
  }
  const row = queryGet('SELECT value FROM settings WHERE key = ?', ['password_hash']);
  if (!row) return true;
  const value = typeof secret === 'string' ? secret : '';
  return bcrypt.compare(value, row.value);
}

ipcMain.handle('auth:hasPassword', () => {
  const row = queryGet('SELECT value FROM settings WHERE key = ?', ['password_hash']);
  return !!vault.meta || !!row;
});

ipcMain.handle('session:activity', () => {
  if (sessionLocked) return false;
  if (hasPasswordHash() && idleExceeded()) {
    requestRendererLock();
    return false;
  }
  lastActivityAt = Date.now();
  return true;
});

ipcMain.handle('session:set-locked', async (event, locked: boolean) => {
  if (event.sender !== mainWindow?.webContents || locked !== true || !hasPasswordHash()) return false;
  markLocked();
  draftFlushUntil = 0;
  lockStickyWindows();
  await sealSession();
  updateTrayMenu();
  return true;
});

ipcMain.handle('session:is-locked', () => sessionLocked);

handleUnlocked('auth:setPassword', async (_e: any, password: string, method?: string, currentSecret?: string) => {
  const epoch = sessionEpoch;
  if (vault.meta) {
    if (!vault.key || method !== 'password' || !validMaster(password) || !currentSecret ||
        !(await verifySecret(currentSecret)) || sessionLocked || epoch !== sessionEpoch) return false;
    vault.update({ ...vault.meta, password: wrap(vault.key, password, 'password') });
    sessionEpoch++;
    recordAccessEvent('password_changed', 'password');
    return true;
  }
  // El PIN es solo una contraseña corta numérica por la misma puerta bcrypt.
  // Se valida aquí (el renderer no es de fiar) y se guarda el método junto al
  // hash para que nunca queden desincronizados.
  const mode = method === 'pin' ? 'pin' : 'password';
  const secret = typeof password === 'string' ? password : '';
  if (mode === 'pin') {
    if (!/^\d{4,8}$/.test(secret.trim())) return false;
  } else if (secret.length < 4) {
    return false;
  }
  // Con una contraseña ya guardada, el proceso principal exige la actual por su
  // cuenta: que la UI la haya pedido antes no prueba nada, porque un renderer
  // comprometido puede saltarse ese paso y llamar al canal directamente.
  if (queryGet('SELECT value FROM settings WHERE key = ?', ['password_hash'])) {
    const wait = passwordThrottle.remaining();
    if (wait > 0) return false;
    if (!(await passwordMatches(currentSecret))) {
      passwordThrottle.registerFailure();
      recordAccessEvent('unlock_fail');
      return false;
    }
    passwordThrottle.reset();
  }
  const hash = await bcrypt.hash(mode === 'pin' ? secret.trim() : secret, 10);
  if (sessionLocked || epoch !== sessionEpoch) return false;
  sessionEpoch++;
  runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['password_hash', hash]);
  runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['auth_method', mode]);
  recordAccessEvent('password_changed', mode);
  sessionLocked = false;
  lastActivityAt = Date.now();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('setting-changed', { key: 'password_hash', value: 'set' });
  }
  updateTrayMenu();
  return true;
});

async function verifySecret(password: string) {
  const wait = passwordThrottle.remaining();
  if (wait > 0) return false;
  const ok = await passwordMatches(password);
  if (!ok) {
    passwordThrottle.registerFailure();
    recordAccessEvent('unlock_fail');
  } else {
    passwordThrottle.reset();
  }
  return ok;
}

ipcMain.handle('auth:verifyPassword', (_event, password: string) => verifySecret(password));

ipcMain.handle('session:unlock', async (event, password: string) => {
  const epoch = sessionEpoch;
  if (event.sender !== mainWindow?.webContents || !sessionLocked || !hasPasswordHash()) return false;
  if (!(await verifySecret(password)) || !sessionLocked || epoch !== sessionEpoch) return false;
  if (vault.meta) {
    const master = unwrap(vault.meta, password, 'password');
    if (!master) return false;
    await openSession(master);
  }
  lastActivityAt = Date.now();
  recordUnlock();
  recordAccessEvent('unlock_ok');
  handleSessionUnlocked();
  return true;
});

ipcMain.handle('auth:retryAfter', () => passwordThrottle.remaining());

handleUnlocked('auth:removePassword', async (_e: any, currentSecret: string) => {
  const epoch = sessionEpoch;
  if (vault.meta) return false;
  // Quitar el bloqueo cambia quién puede abrir la app: exige la contraseña
  // actual aquí, igual que auth:setPassword.
  if (queryGet('SELECT value FROM settings WHERE key = ?', ['password_hash'])) {
    const wait = passwordThrottle.remaining();
    if (wait > 0) return false;
    if (!(await passwordMatches(currentSecret))) {
      passwordThrottle.registerFailure();
      recordAccessEvent('unlock_fail');
      return false;
    }
    passwordThrottle.reset();
  }
  if (sessionLocked || epoch !== sessionEpoch) return false;
  sessionEpoch++;
  runQuery('DELETE FROM settings WHERE key = ?', ['password_hash']);
  // Sin contraseña no hay nada que recuperar: limpiar código y pista también.
  runQuery('DELETE FROM settings WHERE key = ?', ['recovery_code_hash']);
  runQuery('DELETE FROM settings WHERE key = ?', ['password_hint']);
  recordAccessEvent('password_removed');
  handleSessionUnlocked();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('setting-changed', { key: 'password_hash', value: 'removed' });
  }
  return true;
});

// -- Registro de accesos (lectura y limpieza para Ajustes) --
handleUnlocked('security:listAccessLog', () => {
  try {
    const rows = queryAll(
      'SELECT id, event, detail, created_at FROM access_log ORDER BY id DESC LIMIT ?',
      [ACCESS_LOG_KEEP],
    );
    return { ok: true, events: rows };
  } catch (err) {
    return { ok: false, events: [], error: String((err as Error)?.message || err) };
  }
});

handleUnlocked('security:clearAccessLog', () => {
  try {
    runQuery('DELETE FROM access_log');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String((err as Error)?.message || err) };
  }
});

// -- Códigos de recuperación --
// Solo vive el hash bcrypt en disco, nunca el código. El throttle compartido
// limita los intentos tecleados en el equipo.
const recoveryThrottle = createAttemptThrottle(RECOVERY_THROTTLE);

function validMaster(password: string) {
  return typeof password === 'string' && password.trim().length >= 12 && Buffer.byteLength(password) <= 72;
}

let pendingRecovery = '';
function newRecovery() {
  return formatRecoveryCode(randomByteSource(crypto.randomBytes)) + '-' + formatRecoveryCode(randomByteSource(crypto.randomBytes));
}
handleUnlocked('auth:generateRecoveryCode', () => {
  pendingRecovery = newRecovery();
  return pendingRecovery;
});

ipcMain.handle('encryption:status', () => !!vault.meta);

handleUnlocked('encryption:convert', async (event, enable: boolean, password: string, code?: string) => {
  const epoch = sessionEpoch;
  if (event.sender !== mainWindow?.webContents || typeof enable !== 'boolean' || enable === !!vault.meta ||
      !validMaster(password) || !hasPasswordHash() || (enable && (!code || code !== pendingRecovery)) ||
      queryGet("SELECT value FROM settings WHERE key='auth_method'")?.value === 'pin' ||
      !(await verifySecret(password)) || sessionLocked || sessionEpoch !== epoch || autoBackupInFlight) return false;
  return convertProfile(enable, password, code, activeLanguage(), readAppearanceSettings().theme);
});

async function convertProfile(enable: boolean, password: string, code: string | undefined, language: string, theme: string) {
  const key = enable ? crypto.randomBytes(32) : null;
  try {
    const meta = key && {
      version: 1 as const, password: wrap(key, password, 'password'), recovery: wrap(key, code!, 'recovery'),
      language, theme,
    };
    const hash = enable ? 'encrypted' : bcrypt.hashSync(password, 10);
    db.pragma('wal_checkpoint(TRUNCATE)');
    db.close();
    stmtCache.clear();
    try {
      vault.convert(meta, key, hash);
    } finally {
      if (!!vault.meta === enable) {
        vault.forget();
        vault.key = key;
      }
      await initDatabase();
    }
    pendingRecovery = '';
    sessionEpoch++;
    return true;
  } catch (error) {
    if (key && key !== vault.key) key.fill(0);
    writeLog('error', '[vault] conversion failed: ' + (error as Error).name);
    return false;
  }
}

ipcMain.handle('auth:hasRecoveryCode', () => {
  return !!vault.meta || !!queryGet('SELECT value FROM settings WHERE key = ?', ['recovery_code_hash']);
});

handleUnlocked('auth:setRecoveryCode', async (_e: any, code: string, currentSecret: string) => {
  const epoch = sessionEpoch;
  if (!hasPasswordHash() || !currentSecret || !(await verifySecret(currentSecret))) return false;
  const clean = normalizeRecoveryCode(code);
  if (clean.length < 16) return false;
  if (vault.meta) {
    if (!vault.key || sessionLocked || epoch !== sessionEpoch || code !== pendingRecovery) return false;
    vault.update({ ...vault.meta, recovery: wrap(vault.key, code, 'recovery') });
    pendingRecovery = '';
    recoveryThrottle.reset();
    sessionEpoch++;
    return true;
  }
  const hash = await bcrypt.hash(clean, 10);
  if (sessionLocked || epoch !== sessionEpoch) return false;
  sessionEpoch++;
  runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['recovery_code_hash', hash]);
  recoveryThrottle.reset();
  return true;
});

ipcMain.handle('auth:verifyRecoveryCode', async (_e: any, code: string) => {
  const wait = recoveryThrottle.remaining();
  if (wait > 0) return { ok: false, retryAfterMs: wait };
  const row = queryGet('SELECT value FROM settings WHERE key = ?', ['recovery_code_hash']);
  const clean = normalizeRecoveryCode(code);
  const master = vault.meta && unwrap(vault.meta, clean, 'recovery');
  const ok = vault.meta ? !!master : !!row && clean.length >= 16 && (await bcrypt.compare(clean, row.value));
  master?.fill(0);
  if (ok) {
    recoveryThrottle.reset();
    return { ok: true, retryAfterMs: 0 };
  }
  const pause = recoveryThrottle.registerFailure();
  recordAccessEvent('unlock_fail');
  return { ok: false, retryAfterMs: pause };
});

/**
 * Restablece la contraseña con un código de recuperación y lo consume en el
 * mismo paso atómico. Devolver el código nuevo es lo que hace real la promesa
 * de "un solo uso": sin rotación, el mismo código seguiría abriendo la app para
 * siempre, y el usuario no tendría ninguno válido si no se le muestra otro.
 */
ipcMain.handle('auth:resetPasswordWithRecoveryCode', async (
  _e: any,
  code: string,
  password: string,
  method?: string,
) => {
  const epoch = sessionEpoch;
  const mode = method === 'pin' ? 'pin' : 'password';
  const secret = typeof password === 'string' ? password : '';
  if (mode === 'pin' ? !/^\d{4,8}$/.test(secret.trim()) : secret.length < 4) {
    return { ok: false, error: 'weak-secret' };
  }
  const wait = recoveryThrottle.remaining();
  if (wait > 0) return { ok: false, error: 'throttled', retryAfterMs: wait };

  const row = queryGet('SELECT value FROM settings WHERE key = ?', ['recovery_code_hash']);
  const clean = normalizeRecoveryCode(code);
  if (vault.meta) {
    if (mode !== 'password' || !validMaster(secret)) return { ok:false, error:'weak-secret' };
    const master = unwrap(vault.meta, clean, 'recovery');
    if (!master) return { ok:false, error:'invalid-code', retryAfterMs:recoveryThrottle.registerFailure() };
    const nextCode = newRecovery();
    const meta = { ...vault.meta, password: wrap(master, secret, 'password'), recovery: wrap(master, nextCode, 'recovery') };
    await openSession(master);
    vault.update(meta);
    sessionEpoch++;
    passwordThrottle.reset();
    recoveryThrottle.reset();
    lastActivityAt = Date.now();
    handleSessionUnlocked();
    recordAccessEvent('password_changed', 'recovery');
    return { ok:true, recoveryCode:nextCode };
  }
  if (!row || clean.length < 16 || !(await bcrypt.compare(clean, row.value))) {
    const pause = recoveryThrottle.registerFailure();
    recordAccessEvent('unlock_fail');
    return { ok: false, error: 'invalid-code', retryAfterMs: pause };
  }

  recoveryThrottle.reset();
  const hash = await bcrypt.hash(mode === 'pin' ? secret.trim() : secret, 10);
  const nextCode = formatRecoveryCode(randomByteSource(crypto.randomBytes));
  const nextHash = await bcrypt.hash(normalizeRecoveryCode(nextCode), 10);
  if (sessionEpoch !== epoch) return { ok: false, error: 'invalid-code' };
  sessionEpoch++;
  runQueryBatch([
    { sql: 'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', params: ['password_hash', hash] },
    { sql: 'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', params: ['auth_method', mode] },
    { sql: 'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', params: ['recovery_code_hash', nextHash] },
  ]);
  recordAccessEvent('password_changed', 'recovery');
  lastActivityAt = Date.now();
  handleSessionUnlocked();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('setting-changed', { key: 'password_hash', value: 'set' });
  }
  updateTrayMenu();
  return { ok: true, recoveryCode: nextCode };
});

// -- Estadísticas de uso (solo lectura agregada + purga; ver helpers arriba) --
handleUnlocked('stats:getUsage', () => {
  try {
    return { ok: true, stats: computeUsageStats() };
  } catch (err) {
    return { ok: false, error: String((err as Error)?.message || err) };
  }
});

handleUnlocked('stats:purgeUsage', () => {
  try {
    runQueryBatch([
      { sql: 'DELETE FROM usage_days' },
      ...USAGE_TOTAL_KEYS.map(key => ({ sql: 'DELETE FROM settings WHERE key = ?', params: [key] })),
    ]);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String((err as Error)?.message || err) };
  }
});

// -- Settings --
// Keys the renderer may read/write through the generic settings channel.
// Security-critical keys (password_hash) and main-process-only keys
// (auto_start, is_maximized, window_bounds) are excluded: they have
// dedicated IPC channels and must never be reachable from the renderer.
const RENDERER_WRITABLE_SETTINGS: ReadonlySet<string> = new Set([
  'theme', 'accent', 'colorIntensity', 'colorIntensityVersion', 'language', 'editor_font',
  'welcome_name', 'welcome_name_prompt_dismissed', 'encryption_notice_seen',
  'auto_lock_minutes', 'auto_check_updates',
  'last_note_id', 'open_note_ids', 'opened_history', 'recent_cleared_at',
  'ui_scale', 'bg_image', 'glass_blur', 'bg_opacity',
  'remember_last_note', 'minimize_to_tray', 'close_to_tray', 'close_choice_remembered',
  'show_line_counter', 'show_line_gutter', 'show_wrap_guides', 'show_word_counter', 'show_minimap', 'show_keyboard_indicators',
  'show_floating_toolbar', 'show_image_toolbar', 'show_table_toolbar', 'toolbar_hidden_ids',
  'autosave_enabled', 'confirm_leave_note_dismissed', 'confirm_move_note_to_trash_dismissed',
  'password_hint', 'access_log_enabled',
  'auto_unlock_caps_lock', 'auto_unlock_caps_lock_timeout',
  'caps_lock_sound', 'caps_lock_sound_scope', 'caps_lock_sound_enabled',
  'caps_lock_toast_enabled', 'caps_lock_toast_keys', 'caps_lock_toast_anchor',
  'caps_lock_toast_monitor', 'caps_lock_toast_duration_ms', 'caps_lock_toast_opacity',
  'caps_lock_toast_show_settings_button', 'caps_lock_toast_animations',
  'caps_lock_toast_hide_fullscreen', 'caps_lock_toast_anchors',
  'tabs_width_mode', 'tabs_marquee_enabled', 'note_list_group_by_date', 'note_list_view_mode',
  'note_list_collapsed_groups', 'note_list_floating_group_ready',
  'sticky_restore_on_startup', 'sticky_skip_taskbar', 'sticky_lock_action',
  'sticky_default_color', 'sticky_default_opacity', 'sticky_default_pinned', 'sticky_default_zoom', 'sticky_default_size',
  'sticky_toggle_hotkey', 'sticky_toggle_hotkey_enabled',
  'toggle_hotkey', 'toggle_hotkey_enabled',
  'show_suite_promo', 'usage_stats_enabled',
  'auto_backup_enabled', 'auto_backup_hours', 'auto_backup_keep', 'backup_folder',
]);

// Keys the renderer reads but never writes: owned by the main process and
// exposed read-only through settings:get/getMany.
const RENDERER_READ_ONLY_SETTINGS: ReadonlySet<string> = new Set([
  'auth_method', 'onboarding_pending', 'auto_backup_last',
]);

const RENDERER_READABLE_SETTINGS: ReadonlySet<string> = new Set([
  ...RENDERER_WRITABLE_SETTINGS,
  ...RENDERER_READ_ONLY_SETTINGS,
]);

const SETTINGS_RESERVED_KEYS: ReadonlySet<string> = new Set([
  'password_hash', 'recovery_code_hash', 'auto_start', 'is_maximized', 'window_bounds',
]);

/** Max value size accepted from the renderer (opened_history JSON can be large). */
const SETTINGS_MAX_VALUE_LENGTH = 100_000;

// Only the small saved appearance is read synchronously, before the HTML loader paints.
ipcMain.on('appearance:get-startup', (event) => {
  event.returnValue = readAppearanceSettings();
});

const lockSettings = new Set([
  'theme', 'accent', 'colorIntensity', 'colorIntensityVersion', 'language', 'bg_image', 'glass_blur', 'bg_opacity',
  'auto_lock_minutes', 'editor_font', 'welcome_name', 'welcome_name_prompt_dismissed',
  'onboarding_pending', 'auth_method', 'password_hint',
]);

ipcMain.handle('settings:get', (_e: any, key: string) => {
  if (typeof key !== 'string' || !RENDERER_READABLE_SETTINGS.has(key) || (sessionLocked && !lockSettings.has(key))) return null;
  const row = queryGet('SELECT value FROM settings WHERE key = ?', [key]);
  return row ? row.value : null;
});

ipcMain.handle('settings:getMany', (_e: any, keys: string[]) => {
  const result: Record<string, string | null> = {};
  if (!Array.isArray(keys)) return result;
  for (const key of keys) {
    if (typeof key !== 'string' || !RENDERER_READABLE_SETTINGS.has(key) || (sessionLocked && !lockSettings.has(key))) {
      result[key] = null;
      continue;
    }
    const row = queryGet('SELECT value FROM settings WHERE key = ?', [key]);
    result[key] = row ? row.value : null;
  }
  return result;
});

// Never replace an existing credential, even if setup was interrupted after conversion.
async function prepareWelcomeProtection(value: unknown, language: string, theme: string) {
  if (!value || typeof value !== 'object' || hasPasswordHash() || vault.meta) return false;
  const { mode, secret, code } = value as Partial<import('../src/types').WelcomeProtection>;
  if (typeof secret !== 'string' || !code || code !== pendingRecovery || Buffer.byteLength(secret) > 72) return false;
  if (mode === 'encrypt') {
    if (!validMaster(secret) || autoBackupInFlight || !await convertProfile(true, secret, code, language, theme)) return false;
    return [['auth_method', 'password']];
  }
  if (mode !== 'password' && mode !== 'pin') return false;
  if (mode === 'pin' ? !/^\d{4,8}$/.test(secret) : secret.trim().length < 4) return false;
  const epoch = sessionEpoch;
  const [hash, recovery] = await Promise.all([bcrypt.hash(secret, 10), bcrypt.hash(normalizeRecoveryCode(code), 10)]);
  if (sessionLocked || sessionEpoch !== epoch || code !== pendingRecovery || hasPasswordHash()) return false;
  return [['auth_method', mode], ['password_hash', hash], ['recovery_code_hash', recovery]];
}

handleUnlocked('onboarding:finish', async (event, options: unknown) => {
  if (event.sender !== mainWindow?.webContents) return { ok: false };
  if (!options || typeof options !== 'object') return { ok: false };
  const { language, theme, accent, name, protection, replay } = options as Record<string, unknown>;
  const firstRun = replay === undefined;
  if (isOnboardingPending() !== firstRun) return { ok: false };
  if (!firstRun && (!Array.isArray(replay) || replay.some(key => !['language', 'theme', 'accent', 'name'].includes(key)))) return { ok: false };
  if (typeof language !== 'string' || !isSupportedLanguage(language) ||
      typeof theme !== 'string' || !['cyber-dark', 'graphite', 'light'].includes(theme) ||
      !ACCENTS.some(option => option.id === accent) || typeof accent !== 'string' ||
      typeof name !== 'string' || name.length > 80) return { ok: false };
  const changed = (key: string) => firstRun || (Array.isArray(replay) && replay.includes(key));
  try {
    const credentials = protection === undefined ? [] : await prepareWelcomeProtection(protection, language, theme);
    if (!credentials || sessionLocked || isOnboardingPending() !== firstRun) return { ok: false };
    const updates = [...credentials];
    if (firstRun || credentials.length) updates.push(['encryption_notice_seen', 'true']);
    if (changed('language')) updates.push(['language', language]);
    if (changed('theme')) updates.push(['theme', theme]);
    if (changed('accent')) updates.push(['accent', accent]);
    if (changed('name')) updates.push(['welcome_name', name.trim()], ['welcome_name_prompt_dismissed', 'true']);
    db.transaction(() => {
      for (const [key, value] of updates) {
        runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);
      }
      if (firstRun) {
        seedInitialDemoContent();
        runQuery('DELETE FROM settings WHERE key = ?', ['onboarding_pending']);
      }
    })();
    if (credentials.length) {
      pendingRecovery = '';
      sessionEpoch++;
      lastActivityAt = Date.now();
      recordAccessEvent('password_changed', credentials[0][1]);
      if (!firstRun) event.sender.send('setting-changed', { key: 'password_hash', value: 'set' });
    }
    if (!firstRun) {
      for (const [key, value] of updates) {
        if (key === 'language' || key === 'theme' || key === 'accent' || key === 'welcome_name') broadcastSettingChanged(key, value);
      }
      if (changed('language') || changed('theme') || changed('accent')) {
        updateTrayMenu();
        refreshTrayPinTip();
      }
      return { ok: true };
    }
    // The normal startup restoration ran before the new notes were created.
    // Open the example now, as it would have been on a fresh profile before onboarding.
    try {
      const restoreSticky = queryGet('SELECT value FROM settings WHERE key = ?', ['sticky_restore_on_startup']);
      if ((!restoreSticky || restoreSticky.value === 'true') && queryGet('SELECT note_id FROM sticky_notes WHERE note_id = ? AND is_open = 1', ['floating-demo-note'])) {
        openStickyNote('floating-demo-note', false, false);
      }
    } catch (error) {
      writeLog('error', `onboarding example window failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    // First chance to show the tray pin tip once onboarding is out of the way.
    scheduleTrayPinTip(1800);
    return { ok: true };
  } catch (error) {
    writeLog('error', `onboarding failed: ${error instanceof Error ? error.message : String(error)}`);
    return { ok: false };
  }
});

handleUnlocked('settings:reset', () => {
  // Preserve the access password and recovery code: resetting preferences
  // must never unlock the app or destroy the recovery path.
  // usage_stats_enabled también sobrevive: el reset no debe reactivar
  // algo que el usuario apagó a propósito (la tabla usage_days ni se toca).
  const hashRow = queryGet('SELECT value FROM settings WHERE key = ?', ['password_hash']);
  const recRow = queryGet('SELECT value FROM settings WHERE key = ?', ['recovery_code_hash']);
  const usageRow = queryGet('SELECT value FROM settings WHERE key = ?', ['usage_stats_enabled']);
  runQuery('DELETE FROM settings');
  runQuery('INSERT INTO settings (key, value) VALUES (?, ?)', ['toolbar_hidden_ids', JSON.stringify(DEFAULT_HIDDEN_TOOLBAR_IDS)]);
  if (hashRow) {
    runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['password_hash', hashRow.value]);
  }
  if (recRow) {
    runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['recovery_code_hash', recRow.value]);
  }
  if (usageRow) {
    runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['usage_stats_enabled', usageRow.value]);
  }
  registerToggleHotkey();
  startAutoBackupWatcher();
  updateTrayMenu();
  return true;
});

// -- Borrado total de datos (Danger Zone) --
// A diferencia de settings:reset, aquí nada sobrevive: notas, carpetas,
// borradores, stickies, revisiones, estadísticas, registro de acceso,
// ajustes (incluidas contraseña y código de recuperación) e imágenes.
// Los archivos de respaldo automático se conservan: son la única vía
// de recuperación si el usuario se arrepiente.
const WIPE_TABLES = [
  'notes', 'folders', 'note_drafts', 'sticky_notes',
  'note_revisions', 'usage_days', 'access_log', 'settings',
] as const;

function wipeDataTables(): void {
  for (const table of WIPE_TABLES) runQuery(`DELETE FROM ${table}`);
  try {
    fs.rmSync(imagesPath, { recursive: true, force: true });
  } catch { /* se recrea bajo demanda */ }
  fs.mkdirSync(imagesPath, { recursive: true });
}

// Keep one-shot consent in main so that a renderer cannot forge or replay it.
async function confirmDeletion(event: Electron.IpcMainInvokeEvent, wipe: boolean) {
  const owner = mainWindow;
  if (!owner || event.sender !== owner.webContents || sessionLocked) return false;
  const epoch = sessionEpoch;
  const t = TRANSLATIONS[activeLanguage()];
  const result = await dialog.showMessageBox(owner, {
    type: 'warning', title: 'CyberNotes',
    message: wipe ? t.settings.deleteAllData : t.noteList.emptyTrashConfirm,
    detail: wipe ? t.settings.areYouSureYouWantToPERMANENTLYDelete : t.noteList.emptyTrashDesc,
    buttons: [t.general.cancel, wipe ? t.settings.yesDeleteEverything : t.noteList.emptyTrash],
    defaultId: 0, cancelId: 0,
  });
  return result.response === 1 && !sessionLocked && epoch === sessionEpoch && !owner.isDestroyed();
}

handleUnlocked('data:wipe-all', async (event) => {
  if (vault.meta) return { ok:false, error:TRANSLATIONS[activeLanguage()].security.disableFirst };
  if (!(await confirmDeletion(event, true))) return { ok: false, cancelled: true };
  sessionEpoch++;
  try {
    // Cerrar todas las stickies primero: referencian notas que van a
    // desaparecer y su autoguardado podría reinsertarlas tras el borrado.
    Array.from(stickyWindows.keys()).forEach(noteId => closeStickyNote(noteId));
    // Segunda pasada tras un margen: cualquier save en vuelo de un renderer
    // de sticky recién destruido caería después del primer DELETE.
    wipeDataTables();
    await new Promise(resolve => setTimeout(resolve, 500));
    wipeDataTables();
    runQuery('INSERT INTO settings (key, value) VALUES (?, ?)', ['toolbar_hidden_ids', JSON.stringify(DEFAULT_HIDDEN_TOOLBAR_IDS)]);

    registerToggleHotkey();
    startAutoBackupWatcher();
    updateTrayMenu();
    writeLog('warn', '[data] Borrado total de fábrica: notas, carpetas, imágenes y ajustes eliminados');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String((err as Error)?.message || err) };
  }
});

function broadcastSettingChanged(key: string, value: string): void {
  const openWindows = [mainWindow, ...stickyWindows.values()];
  openWindows.forEach((win) => {
    if (win && !win.isDestroyed()) {
      win.webContents.send('setting-changed', { key, value });
    }
  });
}

handleUnlocked('settings:set', (_e: any, key: string, value: string) => {
  if (typeof key !== 'string' || typeof value !== 'string') return false;
  if (SETTINGS_RESERVED_KEYS.has(key) || !RENDERER_WRITABLE_SETTINGS.has(key)) {
    console.warn(`[settings] rejected write for key "${key}"`);
    return false;
  }
  if (value.length > SETTINGS_MAX_VALUE_LENGTH) {
    console.warn(`[settings] rejected oversized value for key "${key}" (${value.length} chars)`);
    return false;
  }
  // backup_folder: solo rutas absolutas saneadas; cadena vacía = volver al
  // default. Debe poder crearse la carpeta antes de aceptarla.
  let normalizedValue = value;
  if (key === 'backup_folder' && value !== '') {
    const trimmed = value.trim();
    if (!path.isAbsolute(trimmed) || trimmed.length > 500 || /[\u0000-\u001f]/.test(trimmed)) {
      console.warn('[settings] rejected invalid backup_folder path');
      return false;
    }
    try {
      fs.mkdirSync(trimmed, { recursive: true });
    } catch {
      console.warn('[settings] rejected backup_folder (not creatable):', trimmed);
      return false;
    }
    normalizedValue = trimmed;
  }
  if (key === 'bg_image') {
    normalizedValue = toImageSchemeUrls(normalizedValue);
  }
  if (key === 'caps_lock_toast_enabled') {
    normalizedValue = String(parseToastEnabled(value));
  }
  if (key === 'caps_lock_toast_keys') {
    normalizedValue = serializeToastKeys(value);
  }
  if (key === 'caps_lock_toast_anchor') {
    normalizedValue = parseToastAnchor(value);
  }
  if (key === 'caps_lock_toast_anchors') {
    normalizedValue = serializeToastAnchorMap(value);
  }
  if (key === 'caps_lock_toast_monitor') {
    normalizedValue = parseToastMonitor(value);
  }
  if (key === 'caps_lock_toast_duration_ms') {
    normalizedValue = String(parseToastDurationMs(value));
  }
  if (key === 'caps_lock_toast_opacity') {
    normalizedValue = String(parseToastOpacity(value));
  }
  if (key === 'caps_lock_toast_show_settings_button' || key === 'caps_lock_toast_animations' || key === 'caps_lock_toast_hide_fullscreen' || key === 'caps_lock_sound_enabled' || key === 'tabs_marquee_enabled') {
    normalizedValue = String(parseBooleanSetting(value, true));
  }
  runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, normalizedValue]);
  broadcastSettingChanged(key, normalizedValue);
  if (
    key === 'auto_unlock_caps_lock' ||
    key === 'language' ||
    key === 'toggle_hotkey_enabled' ||
    key === 'toggle_hotkey' ||
    key === 'sticky_toggle_hotkey' ||
    key === 'sticky_toggle_hotkey_enabled' ||
    key === 'theme' ||
    key === 'colorIntensity' ||
    key === 'accent'
  ) {
    if (
      key === 'toggle_hotkey_enabled' ||
      key === 'toggle_hotkey' ||
      key === 'sticky_toggle_hotkey' ||
      key === 'sticky_toggle_hotkey_enabled'
    ) {
      registerGlobalShortcuts();
    }
    updateTrayMenu();
    refreshTrayPinTip();
  }
  if (key === 'caps_lock_sound' || key === 'caps_lock_sound_scope' || key === 'caps_lock_sound_enabled' || key.startsWith('caps_lock_toast_')) {
    syncLockKeyWatcher();
    if (key.startsWith('caps_lock_toast_') && !isLockKeyToastConfigured()) hideToastWindow();
  }
  if (key === 'auto_check_updates') {
    setAutoUpdate(value === 'true');
  }
  if (key === 'auto_backup_enabled' || key === 'auto_backup_hours' || key === 'auto_backup_keep') {
    startAutoBackupWatcher();
  }
  return true;
});

/** Must match on set + get — Windows openAtLogin is false if args differ (Electron docs). */
const AUTO_START_ARGS = ['--hidden'] as const;

function readAutoStartEnabled(): boolean {
  // Primary: entry registered with --hidden (our current set path)
  if (app.getLoginItemSettings({ args: [...AUTO_START_ARGS] }).openAtLogin) return true;
  // Legacy: entry without args
  const plain = app.getLoginItemSettings();
  if (plain.openAtLogin) return true;
  // Windows: any Run key for this exe (ignores args mismatch)
  if (process.platform === 'win32' && plain.executableWillLaunchAtLogin) return true;
  return false;
}

function writeAutoStartEnabled(enable: boolean): void {
  if (enable) {
    // Prefer a single canonical entry with --hidden (tray on login).
    app.setLoginItemSettings({ openAtLogin: false, args: [] });
    app.setLoginItemSettings({
      openAtLogin: true,
      openAsHidden: true, // macOS only; ignored on Windows
      args: [...AUTO_START_ARGS],
    });
  } else {
    // Clear both possible registrations so the toggle and OS stay in sync.
    app.setLoginItemSettings({ openAtLogin: false, args: [...AUTO_START_ARGS] });
    app.setLoginItemSettings({ openAtLogin: false, args: [] });
  }
}

handleUnlocked('settings:setAutoStart', (_e: any, enable: boolean) => {
  writeAutoStartEnabled(!!enable);
  runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['auto_start', enable ? 'true' : 'false']);
  return true;
});

ipcMain.handle('settings:getAutoStart', () => {
  return readAutoStartEnabled();
});

// -- Folders --
handleUnlocked('folders:getAll', () => {
  return queryAll('SELECT * FROM folders ORDER BY name COLLATE NOCASE ASC');
});

handleUnlocked('folders:create', (_e: any, folder: any) => {
  const value = parseFolderInput(folder);
  if (!value) return null;
  runQuery(
    'INSERT INTO folders (id, name, icon, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [value.id, value.name, value.icon, value.color, value.sort_order, value.created_at]
  );
  return value;
});

handleUnlocked('folders:update', (_e: any, folder: any) => {
  const value = parseFolderInput(folder);
  if (!value) return false;
  runQuery(
    'UPDATE folders SET name = ?, icon = ?, color = ?, sort_order = ? WHERE id = ?',
    [value.name, value.icon, value.color, value.sort_order, value.id]
  );
  return true;
});

handleUnlocked('folders:delete', (_e: any, id: string) => {
  const deletedAt = new Date().toISOString();
  const affected = queryAll('SELECT id FROM notes WHERE folder_id = ? AND deleted_at IS NULL', [id]);
  runQueryBatch([
    { sql: 'DELETE FROM note_drafts WHERE note_id IN (SELECT id FROM notes WHERE folder_id = ? AND deleted_at IS NULL)', params: [id] },
    { sql: 'UPDATE notes SET folder_id = NULL, deleted_at = ? WHERE folder_id = ? AND deleted_at IS NULL', params: [deletedAt, id] },
    { sql: 'UPDATE sticky_notes SET is_open = 0 WHERE note_id IN (SELECT id FROM notes WHERE folder_id IS NULL AND deleted_at = ?)', params: [deletedAt] },
    { sql: 'DELETE FROM folders WHERE id = ?', params: [id] },
  ]);
  affected.forEach((note) => {
    const sw = stickyWindows.get(note.id);
    if (sw && !sw.isDestroyed()) sw.close();
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents !== _e.sender) {
      mainWindow.webContents.send('note:deleted', note.id);
    }
    stickyWindows.forEach((win) => {
      if (!win.isDestroyed() && win.webContents !== _e.sender) {
        win.webContents.send('note:deleted', note.id);
      }
    });
  });
  return affected.length;
});

// -- Notes --
// Listados sin `content` (HTML TipTap puede ser muy grande).
handleUnlocked('notes:getAll', () => {
  return queryAll(`SELECT ${NOTE_META_COLS} FROM notes WHERE deleted_at IS NULL ORDER BY pinned DESC, updated_at DESC`);
});

handleUnlocked('notes:getByFolder', (_e: any, folderId: string | null) => {
  if (folderId === 'floating') {
    return queryAll(`SELECT ${NOTE_META_COLS} FROM notes WHERE deleted_at IS NULL AND (folder_id IS NULL OR folder_id = "") ORDER BY pinned DESC, updated_at DESC`);
  }
  if (folderId === 'favorites') {
    return queryAll(`SELECT ${NOTE_META_COLS} FROM notes WHERE deleted_at IS NULL AND pinned = 1 ORDER BY updated_at DESC`);
  }
  if (!folderId) {
    return queryAll(`SELECT ${NOTE_META_COLS} FROM notes WHERE deleted_at IS NULL ORDER BY pinned DESC, updated_at DESC`);
  }
  return queryAll(`SELECT ${NOTE_META_COLS} FROM notes WHERE deleted_at IS NULL AND folder_id = ? ORDER BY pinned DESC, updated_at DESC`, [folderId]);
});

handleUnlocked('notes:getById', (_e: any, id: string) => {
  return queryGet('SELECT * FROM notes WHERE id = ?', [id]);
});

/** Topes de tamano para datos que llegan del renderer o de archivos (A6). */
const NOTE_CONTENT_MAX_CHARS = 10_000_000;
const NOTE_TITLE_MAX_CHARS = 500;
const NOTE_PREVIEW_MAX_CHARS = 200_000;
const THUMB_MAX_CHARS = 500_000;
const IMPORT_FILE_MAX_BYTES = 100 * 1024 * 1024;
const IMPORT_MAX_ROWS = 50_000;
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const PDF_HTML_MAX_CHARS = 5_000_000;

function isThumbUrl(value: unknown): value is string {
  return typeof value === 'string' && (
    value === '' ||
    value.startsWith('file:') ||
    value.startsWith(IMAGE_SCHEME_PREFIX) ||
    value.startsWith('data:image/') ||
    /^https?:\/\//i.test(value)
  );
}

// ─── Historial de versiones (fase 1: snapshots + restaurar) ──────────────
// Una revisión guarda el contenido ANTERIOR en cada guardado con cambios.
// Topes anti-crecimiento: 1 snapshot cada 5 min por nota, 50 por nota (FIFO)
// y 1 MB por revisión (las notas con imágenes pesadas no versionan).
// Todo 100% local; no viaja en el backup JSON de fase 1.
const REVISION_THROTTLE_MS = 5 * 60 * 1000;
const REVISION_MAX_PER_NOTE = 50;
const REVISION_MAX_BYTES = 1_000_000;

function pruneRevisions(noteId: string): void {
  try {
    runQuery(
      `DELETE FROM note_revisions WHERE note_id = ? AND id NOT IN (
        SELECT id FROM note_revisions WHERE note_id = ? ORDER BY id DESC LIMIT ?
      )`,
      [noteId, noteId, REVISION_MAX_PER_NOTE],
    );
  } catch (err) {
    console.error('[revisions] prune failed:', err);
  }
}

function maybeSnapshotRevision(
  noteId: string,
  oldTitle: string,
  oldContent: string,
  opts: { force: boolean },
  newContent?: string,
): boolean {
  try {
    if (typeof noteId !== 'string' || !noteId) return false;
    if (!oldContent || !oldContent.trim()) return false;
    if (oldContent.length > REVISION_MAX_BYTES) return false;
    if (typeof newContent === 'string' && newContent === oldContent) return false;
    if (!opts.force) {
      const latest = queryGet(
        'SELECT content, created_at FROM note_revisions WHERE note_id = ? ORDER BY id DESC LIMIT 1',
        [noteId],
      );
      if (latest) {
        if (latest.content === oldContent) return false;
        const latestTime = Date.parse(latest.created_at);
        if (Number.isFinite(latestTime) && Date.now() - latestTime < REVISION_THROTTLE_MS) return false;
      }
    }
    runQuery(
      'INSERT INTO note_revisions (note_id, title, content, created_at) VALUES (?, ?, ?, ?)',
      [noteId, (oldTitle || '').slice(0, NOTE_TITLE_MAX_CHARS), oldContent, new Date().toISOString()],
    );
    pruneRevisions(noteId);
    return true;
  } catch (err) {
    console.error('[revisions] snapshot failed:', err);
    return false;
  }
}

handleUnlocked('revisions:list', (_e: any, noteId: string) => {
  try {
    if (typeof noteId !== 'string' || !noteId) return { ok: false, error: 'bad-id' };
    const rows = queryAll(
      'SELECT id, note_id, title, content, created_at FROM note_revisions WHERE note_id = ? ORDER BY id DESC',
      [noteId],
    ) as { id: number; note_id: string; title: string; content: string; created_at: string }[];
    return {
      ok: true,
      revisions: rows.map((r) => ({
        id: r.id,
        title: r.title || '',
        created_at: r.created_at,
        words: stripHtmlToWords(r.content).length,
      })),
    };
  } catch (err) {
    return { ok: false, error: String((err as Error)?.message || err) };
  }
});

handleUnlocked('revisions:get', (_e: any, id: number) => {
  try {
    if (typeof id !== 'number' || !Number.isFinite(id)) return { ok: false, error: 'bad-id' };
    const row = queryGet('SELECT id, note_id, title, content, created_at FROM note_revisions WHERE id = ?', [id]);
    if (!row) return { ok: false, error: 'not-found' };
    return { ok: true, revision: row };
  } catch (err) {
    return { ok: false, error: String((err as Error)?.message || err) };
  }
});

handleUnlocked('revisions:restore', (_e: any, noteId: string, revisionId: number) => {
  try {
    if (typeof noteId !== 'string' || !noteId || typeof revisionId !== 'number') return { ok: false, error: 'bad-args' };
    const rev = queryGet('SELECT title, content FROM note_revisions WHERE id = ? AND note_id = ?', [revisionId, noteId]);
    if (!rev) return { ok: false, error: 'not-found' };
    const current = queryGet('SELECT title, content FROM notes WHERE id = ? AND deleted_at IS NULL', [noteId]);
    if (!current) return { ok: false, error: 'note-gone' };
    // La versión actual queda a salvo antes de sobrescribir (forzado, sin throttle).
    maybeSnapshotRevision(noteId, current.title || '', current.content || '', { force: true });
    const now = new Date().toISOString();
    runQueryBatch([
      {
        sql: 'UPDATE notes SET title = ?, content = ?, updated_at = ? WHERE id = ?',
        params: [(rev.title || '').slice(0, NOTE_TITLE_MAX_CHARS), rev.content || '', now, noteId],
      },
      { sql: 'DELETE FROM note_drafts WHERE note_id = ?', params: [noteId] },
    ]);
    const updated = queryGet('SELECT * FROM notes WHERE id = ?', [noteId]);
    return { ok: true, note: updated };
  } catch (err) {
    return { ok: false, error: String((err as Error)?.message || err) };
  }
});

handleUnlocked('notes:save', (_e: any, note: any) => {
  if (!note || typeof note.id !== 'string' || !note.id || note.id.length > 100) return false;
  if (typeof note.content === 'string' && note.content.length > NOTE_CONTENT_MAX_CHARS) return false;
  const title = typeof note.title === 'string' ? note.title.slice(0, NOTE_TITLE_MAX_CHARS) : '';
  const content = typeof note.content === 'string' ? toImageSchemeUrls(note.content) : '';
  const preview = typeof note.preview === 'string' ? toImageSchemeUrls(note.preview).slice(0, NOTE_PREVIEW_MAX_CHARS) : '';
  const normalizedThumb = typeof note.thumb === 'string' ? toImageSchemeUrls(note.thumb) : '';
  const thumb = isThumbUrl(normalizedThumb) ? normalizedThumb.slice(0, THUMB_MAX_CHARS) : '';
  const folderId = typeof note.folder_id === 'string' || note.folder_id === null ? note.folder_id : null;
  const pinned = note.pinned ? 1 : 0;
  const timestamps = normalizeNoteTimestamps(note, new Date().toISOString());
  const exists = queryGet('SELECT id, deleted_at, title, content FROM notes WHERE id = ?', [note.id]);
  if (exists?.deleted_at) return note;
  if (exists) {
    maybeSnapshotRevision(note.id, exists.title || '', exists.content || '', { force: false }, content);
    runQueryBatch([
      {
        sql: 'UPDATE notes SET folder_id = ?, title = ?, content = ?, preview = ?, thumb = ?, pinned = ?, updated_at = ? WHERE id = ?',
        params: [folderId, title, content, preview, thumb, pinned, timestamps.updated_at, note.id],
      },
      { sql: 'DELETE FROM note_drafts WHERE note_id = ?', params: [note.id] },
    ]);
    // Cumulative words written: only positive deltas, so words survive deletion
    // and re-saving unchanged content never inflates the counter.
    incrementUsageCounter(
      'words_written_total',
      stripHtmlToWords(content).length - stripHtmlToWords(exists.content || '').length,
    );
  } else {
    runQueryBatch([
      {
        sql: 'INSERT INTO notes (id, folder_id, title, content, preview, thumb, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        params: [note.id, folderId, title, content, preview, thumb, pinned, timestamps.created_at, timestamps.updated_at],
      },
      { sql: 'DELETE FROM note_drafts WHERE note_id = ?', params: [note.id] },
    ]);
    incrementUsageCounter('notes_created_total');
    incrementUsageCounter('words_written_total', stripHtmlToWords(content).length);
  }

  // Sincronización en tiempo real (canonical image references already stored)
  const savedNote = { ...note, content, preview, thumb, created_at: timestamps.created_at, updated_at: timestamps.updated_at };
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents !== _e.sender) {
    mainWindow.webContents.send('note:updated', savedNote);
  }
  stickyWindows.forEach((win) => {
    if (!win.isDestroyed() && win.webContents !== _e.sender) {
      win.webContents.send('note:updated', savedNote);
    }
  });
  return savedNote;
});

handleUnlocked('drafts:getAll', () => {
  return queryAll(
    'SELECT note_id, title, content, base_updated_at, updated_at FROM note_drafts ORDER BY updated_at DESC'
  );
});

handleUnlocked('drafts:save', (_e: any, draft: any, _flushNow = false) => {
  const noteId = typeof draft?.note_id === 'string' ? draft.note_id : '';
  const title = typeof draft?.title === 'string' ? draft.title : '';
  const content = typeof draft?.content === 'string' ? toImageSchemeUrls(draft.content) : '';
  const baseUpdatedAt = typeof draft?.base_updated_at === 'string' ? draft.base_updated_at : '';
  const updatedAt = typeof draft?.updated_at === 'string' ? draft.updated_at : '';
  if (!noteId || !baseUpdatedAt || !updatedAt) return false;
  if (content.length > NOTE_CONTENT_MAX_CHARS || title.length > NOTE_TITLE_MAX_CHARS) return false;

  const note = queryGet('SELECT id FROM notes WHERE id = ? AND deleted_at IS NULL', [noteId]);
  if (!note) return false;

  runQuery(
    `INSERT OR REPLACE INTO note_drafts
      (note_id, title, content, base_updated_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [noteId, title, content, baseUpdatedAt, updatedAt],
  );
  return true;
});

handleUnlocked('drafts:delete', (_e: any, noteId: string) => {
  if (typeof noteId !== 'string' || !noteId) return false;
  runQuery('DELETE FROM note_drafts WHERE note_id = ?', [noteId]);
  return true;
});

handleUnlocked('notes:delete', (_e: any, id: string) => {
  const deletedAt = new Date().toISOString();
  const active = queryGet('SELECT id FROM notes WHERE id = ? AND deleted_at IS NULL', [id]);
  if (!active) return false;
  runQueryBatch([
    { sql: 'UPDATE notes SET deleted_at = ? WHERE id = ?', params: [deletedAt, id] },
    { sql: 'UPDATE sticky_notes SET is_open = 0 WHERE note_id = ?', params: [id] },
    { sql: 'DELETE FROM note_drafts WHERE note_id = ?', params: [id] },
  ]);
  const sw = stickyWindows.get(id);
  if (sw && !sw.isDestroyed()) {
    sw.close();
  }
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents !== _e.sender) {
    mainWindow.webContents.send('note:deleted', id);
  }
  stickyWindows.forEach((win) => {
    if (!win.isDestroyed() && win.webContents !== _e.sender) {
      win.webContents.send('note:deleted', id);
    }
  });
  notifyStickyListChanged();
  return true;
});

handleUnlocked('notes:getTrash', () => {
  return queryAll(`SELECT ${NOTE_META_COLS} FROM notes WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`);
});

handleUnlocked('notes:searchTrash', async (_e: any, query: string) => {
  const text = typeof query === 'string' ? query : '';
  const folded = foldSearchText(text);
  const includeContent = text.trim().length >= 2;
  const rows = queryAll(
    `SELECT ${NOTE_META_COLS} FROM notes WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`
  );
  return runPagedNoteSearch(rows, folded, includeContent, (ids) => {
    const placeholders = ids.map(() => '?').join(',');
    return queryAll(`SELECT id, content FROM notes WHERE id IN (${placeholders})`, ids);
  });
});

handleUnlocked('notes:getTrashCount', () => {
  const row = queryGet('SELECT COUNT(*) as count FROM notes WHERE deleted_at IS NOT NULL');
  return Number(row?.count || 0);
});

handleUnlocked('notes:restore', (_e: any, id: string) => {
  const trashed = queryGet('SELECT id FROM notes WHERE id = ? AND deleted_at IS NOT NULL', [id]);
  if (!trashed) return null;
  runQuery('UPDATE notes SET deleted_at = NULL WHERE id = ?', [id]);
  const restored = queryGet('SELECT * FROM notes WHERE id = ?', [id]);
  if (restored) {
    mainWindow?.webContents.send('note:updated', restored);
    stickyWindows.forEach((win) => {
      if (!win.isDestroyed()) win.webContents.send('note:updated', restored);
    });
  }
  return restored;
});

handleUnlocked('notes:restoreAll', () => {
  const trashed = queryAll('SELECT * FROM notes WHERE deleted_at IS NOT NULL');
  if (trashed.length === 0) return [];
  runQuery('UPDATE notes SET deleted_at = NULL WHERE deleted_at IS NOT NULL');
  trashed.forEach((restored) => {
    restored.deleted_at = null;
    mainWindow?.webContents.send('note:updated', restored);
    stickyWindows.forEach((win) => {
      if (!win.isDestroyed()) win.webContents.send('note:updated', restored);
    });
  });
  return trashed;
});

handleUnlocked('notes:purge', (_e: any, id: string) => {
  const trashed = queryGet('SELECT id FROM notes WHERE id = ? AND deleted_at IS NOT NULL', [id]);
  if (!trashed) return false;
  runQueryBatch([
    { sql: 'DELETE FROM sticky_notes WHERE note_id = ?', params: [id] },
    { sql: 'DELETE FROM note_drafts WHERE note_id = ?', params: [id] },
    { sql: 'DELETE FROM note_revisions WHERE note_id = ?', params: [id] },
    { sql: 'DELETE FROM notes WHERE id = ? AND deleted_at IS NOT NULL', params: [id] },
  ]);
  return true;
});

handleUnlocked('notes:emptyTrash', async (event) => {
  if (!(await confirmDeletion(event, false))) return 0;
  const row = queryGet('SELECT COUNT(*) as count FROM notes WHERE deleted_at IS NOT NULL');
  runQueryBatch([
    { sql: 'DELETE FROM sticky_notes WHERE note_id IN (SELECT id FROM notes WHERE deleted_at IS NOT NULL)' },
    { sql: 'DELETE FROM note_drafts WHERE note_id IN (SELECT id FROM notes WHERE deleted_at IS NOT NULL)' },
    { sql: 'DELETE FROM note_revisions WHERE note_id IN (SELECT id FROM notes WHERE deleted_at IS NOT NULL)' },
    { sql: 'DELETE FROM notes WHERE deleted_at IS NOT NULL' },
  ]);
  return Number(row?.count || 0);
});

// -- Sticky Notes IPC --
handleUnlocked('sticky:open', (event, noteId: string) =>
  openStickyNote(noteId, event.sender === mainWindow?.webContents)
);
handleUnlocked('sticky:close', (_e: any, noteId: string) => closeStickyNote(noteId));
handleUnlocked('sticky:toggleAlwaysOnTop', (_e: any, noteId: string) => toggleStickyAlwaysOnTop(noteId));
handleUnlocked('sticky:getConfig', (_e: any, noteId: string) => getStickyConfig(noteId));
handleUnlocked('sticky:saveConfig', (_e: any, noteId: string, config: any) => saveStickyConfig(noteId, config));
ipcMain.on('sticky:setChrome', (_e: any, noteId: string, color?: string, opacity?: number) => {
  const win = stickyWindows.get(noteId);
  if (!win || win.isDestroyed()) return;
  applyStickyWindowChrome(win, color, opacity);
});
ipcMain.on('sticky:dragBegin', (_e: any, noteId: string) => {
  const win = stickyWindows.get(noteId);
  if (!win || win.isDestroyed()) return;
  const cursor = screen.getCursorScreenPoint();
  const [wx, wy] = win.getPosition();
  const [width, height] = win.getSize();
  stickyDragOffsets.set(noteId, {
    x: cursor.x - wx,
    y: cursor.y - wy,
    width,
    height,
    lastX: wx,
    lastY: wy,
  });
});
ipcMain.on('sticky:dragToCursor', (_e: any, noteId: string) => {
  const win = stickyWindows.get(noteId);
  const drag = stickyDragOffsets.get(noteId);
  if (!win || win.isDestroyed() || !drag) return;
  const cursor = screen.getCursorScreenPoint();
  const nextX = Math.round(cursor.x - drag.x);
  const nextY = Math.round(cursor.y - drag.y);
  if (nextX === drag.lastX && nextY === drag.lastY) return;
  drag.lastX = nextX;
  drag.lastY = nextY;
  // Reuse the size captured at drag start. setPosition() re-reads the HWND
  // each frame and Windows DPI rounding inflates it until the monitor cap.
  win.setBounds({ x: nextX, y: nextY, width: drag.width, height: drag.height }, false);
});
ipcMain.on('sticky:dragEnd', (_e: any, noteId: string) => {
  stickyDragOffsets.delete(noteId);
});
handleUnlocked('sticky:getOpenList', () => Array.from(stickyWindows.keys()));
handleUnlocked('sticky:focusMain', (_e: any, noteId: string) => focusMainWindowWithNote(noteId));
handleUnlocked('sticky:toggleAll', (_e: any, show?: boolean) => toggleAllStickyNotes(show));
handleUnlocked('sticky:createAndOpen', (event) => createAndOpenStickyNote(event.sender === mainWindow?.webContents));
handleUnlocked('sticky:reveal', (_e: any, noteId: string) => revealStickyNote(noteId));

handleUnlocked('notes:search', async (_e: any, query: string) => {
  const text = typeof query === 'string' ? query : '';
  const folded = foldSearchText(text);
  // title + preview always; content solo si la query tiene ≥2 chars.
  const includeContent = text.trim().length >= 2;
  const rows = queryAll(
    `SELECT ${NOTE_META_COLS} FROM notes WHERE deleted_at IS NULL ORDER BY pinned DESC, updated_at DESC`
  );
  return runPagedNoteSearch(rows, folded, includeContent, (ids) => {
    const placeholders = ids.map(() => '?').join(',');
    return queryAll(`SELECT id, content FROM notes WHERE id IN (${placeholders})`, ids);
  });
});

// -- Images --
/** Titulo de dialogo nativo segun el idioma guardado (por defecto ingles). */
/** Stored UI language, used for native dialogs the renderer cannot label. */
function activeLanguage(): Language {
  return resolveLanguage(queryGet('SELECT value FROM settings WHERE key = ?', ['language'])?.value);
}

handleUnlocked('images:selectAndSave', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    title: TRANSLATIONS[activeLanguage()].main.selectImage,
    filters: [{ name: TRANSLATIONS[activeLanguage()].main.images, extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] }],
    properties: ['openFile'],
  });
  if (result.canceled || !result.filePaths.length) return null;

  const sourcePath = result.filePaths[0];
  const ext = path.extname(sourcePath).toLowerCase();
  if (!['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'].includes(ext)) return null;
  let stat: fs.Stats;
  try {
    stat = fs.statSync(sourcePath);
  } catch {
    return null;
  }
  if (!stat.isFile() || stat.size <= 0 || stat.size > IMAGE_MAX_BYTES) return null;
  const filename = `${uuidv4()}${ext}`;
  const destPath = path.join(imagesPath, filename);
  writeImage(destPath, fs.readFileSync(sourcePath));
  return `${IMAGE_SCHEME_PREFIX}${filename}`;
});

/**
 * Guarda una imagen recibida como binario (pegar / arrastrar al editor) en
 * images/ y devuelve su URL cybernotes-image://. Evita que el HTML de la nota
 * lleve la imagen embebida en base64: la nota pesa menos y la base no crece
 * con cada copia. El tipo real se verifica por magic bytes, no se confía en
 * el MIME.
 */
handleUnlocked('images:saveBinary', (_e: any, data: unknown, _mime: string) => {
  try {
    if (!db) return null;
    const buf = toImageBuffer(data);
    if (!buf || buf.length <= 0 || buf.length > IMAGE_MAX_BYTES) return null;
    const ext = sniffImageExt(buf);
    if (!ext) return null;
    fs.mkdirSync(imagesPath, { recursive: true });
    const destPath = path.join(imagesPath, `${uuidv4()}.${ext}`);
    writeImage(destPath, buf);
    return `${IMAGE_SCHEME_PREFIX}${path.basename(destPath)}`;
  } catch (err) {
    console.error('[CyberNotes] images:saveBinary failed:', err);
    return null;
  }
});

// -- Note document export / print --
// The print window loads the note as a data: URL, where the app scheme is not
// available; inline attached images as data: URLs so they always render.
const PRINT_IMAGE_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

function inlineImagesForPrint(html: string): string {
  if (typeof html !== 'string' || !html.includes(`${IMAGE_SCHEME}:`)) return html;
  const root = path.resolve(imagesPath);
  return html.replace(/cybernotes-image:\/\/images\/([A-Za-z0-9][A-Za-z0-9._-]*)/gi, (match, name: string) => {
    const ext = path.extname(name).slice(1).toLowerCase();
    const mime = PRINT_IMAGE_MIME[ext];
    if (!mime) return match;
    try {
      const filePath = path.resolve(root, name);
      if (path.dirname(filePath) !== root || !fs.existsSync(filePath)) return match;
      return `data:${mime};base64,${readImage(filePath).toString('base64')}`;
    } catch {
      return match;
    }
  });
}

function createPrintWindow(): BrowserWindow {
  return new BrowserWindow({
    show: false,
    width: 900,
    height: 1200,
    webPreferences: { ...PRINT_WINDOW_WEB_PREFERENCES },
  });
}

function lockDownPrintWindow(printWindow: BrowserWindow): void {
  printWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  printWindow.webContents.on('will-navigate', (event) => event.preventDefault());
}

handleUnlocked('document:export-pdf', async (_e: any, payload: { title?: string; html?: string }) => {
  const title = String(payload?.title || 'cybernotes-note')
    .replace(/[<>:"/\\|?*]/g, '-')
    .trim() || 'cybernotes-note';
  const result = await dialog.showSaveDialog(mainWindow!, {
    title: TRANSLATIONS[activeLanguage()].main.exportNoteAsPdf,
    defaultPath: `${title}.pdf`,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (result.canceled || !result.filePath) return false;
  if (typeof payload?.html === 'string' && payload.html.length > PDF_HTML_MAX_CHARS) return false;

  const printWindow = createPrintWindow();
  lockDownPrintWindow(printWindow);
  try {
    const html = withPrintContentSecurityPolicy(inlineImagesForPrint(String(payload?.html || '')));
    await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const pdf = await printWindow.webContents.printToPDF({ printBackground: true });
    fs.writeFileSync(result.filePath, pdf);
    return true;
  } catch (error) {
    console.error('[Export PDF] Error:', error);
    return false;
  } finally {
    if (!printWindow.isDestroyed()) printWindow.close();
  }
});

handleUnlocked('document:print', async (_e: any, payload: { title?: string; html?: string }) => {
  if (typeof payload?.html === 'string' && payload.html.length > PDF_HTML_MAX_CHARS) return false;
  const printWindow = createPrintWindow();
  lockDownPrintWindow(printWindow);
  try {
    const html = withPrintContentSecurityPolicy(inlineImagesForPrint(String(payload?.html || '')));
    await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    return await new Promise<boolean>((resolve) => {
      printWindow.webContents.print(
        { silent: false, printBackground: true },
        (success) => resolve(success),
      );
    });
  } catch (error) {
    console.error('[Print document] Error:', error);
    return false;
  } finally {
    if (!printWindow.isDestroyed()) printWindow.close();
  }
});

// -- Import/Export / Respaldo unificado en JSON v2 --
// Un mismo formato para todo: notas, carpetas, días de uso, la imagen de fondo
// (settings.bg_image) y las imágenes embebidas en base64 en el mapa "images".
// Los refs cybernotes-image://images/x (o los legacy file:///.../images/x) se
// reescriben a la forma relativa images/x para que el archivo sea portable
// entre equipos y carpetas. Sirve para el export manual, los respaldos
// automáticos y la restauración.

type ExportPayload = {
  folders: any[];
  notes: any[];
  usage_days: any[];
  usage_totals?: Record<string, number>;
  first_open?: string;
  images: Record<string, string>;
  settings?: { bg_image?: string };
  version: number;
};

async function buildExportPayload(): Promise<ExportPayload> {
  const folders = queryAll('SELECT * FROM folders');
  const notes = queryAll('SELECT * FROM notes');
  const usageDays = queryAll('SELECT day, opens FROM usage_days ORDER BY day ASC');

  const images: Record<string, string> = {};
  const neededImages = new Set<string>();
  const portablizeImageRefs = (text: string): string => {
    if (typeof text !== 'string' || !text) return text;
    return toPortableImageRefs(toImageSchemeUrls(text), (name) => { neededImages.add(name); });
  };
  for (const n of notes) {
    n.content = portablizeImageRefs(n.content);
    n.preview = portablizeImageRefs(n.preview);
    n.thumb = portablizeImageRefs(n.thumb);
  }

  const usageTotals: Record<string, number> = {};
  for (const key of USAGE_TOTAL_KEYS) {
    const row = queryGet('SELECT value FROM settings WHERE key = ?', [key]);
    if (row) usageTotals[key] = Math.max(0, Number(row.value) || 0);
  }

  const firstOpenRow = queryGet('SELECT value FROM settings WHERE key = ?', [FIRST_OPEN_KEY]);
  const firstOpen = typeof firstOpenRow?.value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(firstOpenRow.value)
    ? firstOpenRow.value
    : undefined;

  const bgRow = queryGet("SELECT value FROM settings WHERE key = 'bg_image'");
  const bgImage = bgRow && typeof bgRow.value === 'string' && bgRow.value
    ? portablizeImageRefs(bgRow.value)
    : undefined;

  const root = path.resolve(imagesPath);
  for (const name of neededImages) {
    try {
      const filePath = path.resolve(root, name);
      if (path.dirname(filePath) !== root) continue;
      const buffer = readImage(filePath);
      images[name] = buffer.toString('base64');
    } catch (error) {
      if (vault.meta) throw error;
      /* imagen ausente: se conserva la referencia portable */
    }
  }

  const payload: ExportPayload = { folders, notes, usage_days: usageDays, usage_totals: usageTotals, first_open: firstOpen, images, version: 2 };
  if (bgImage) payload.settings = { bg_image: bgImage };
  return payload;
}

async function writeExportJsonFile(filePath: string, payload: ExportPayload): Promise<void> {
  if (vault.meta) {
    if (!vault.key) throw Error('Locked');
    const encoded = encodeBackup(vault.meta, vault.key, payload);
    if (encoded.length > IMPORT_FILE_MAX_BYTES) throw Error('Backup exceeds restore limit');
    fs.writeFileSync(filePath, encoded, { flush: true });
    return;
  }
  const handle = await fs.promises.open(filePath, 'w');
  try {
    await writeJsonChunks((chunk) => handle.writeFile(chunk, 'utf8'), payload);
  } finally {
    await handle.close();
  }
}

/** Decodifica el mapa "images" a archivos reales en imagesPath: nombre -> URL de la app. */
function materializeEmbeddedImages(data: any): Map<string, string> {
  const imageUrls = new Map<string, string>();
  const embedded = data?.images;
  if (embedded && typeof embedded === 'object' && !Array.isArray(embedded)) {
    fs.mkdirSync(imagesPath, { recursive: true });
    for (const [name, b64] of Object.entries(embedded)) {
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/.test(name) || typeof b64 !== 'string') continue;
      let buf: Buffer;
      try {
        buf = Buffer.from(b64, 'base64');
      } catch {
        continue;
      }
      if (buf.length === 0 || buf.length > 64 * 1024 * 1024 || !sniffImageExt(buf)) continue;
      const dest = path.join(imagesPath, name);
      try {
        writeImage(dest, buf);
      } catch {
        continue;
      }
      imageUrls.set(name, `${IMAGE_SCHEME_PREFIX}${name}`);
    }
  }
  return imageUrls;
}

/**
 * Normaliza el bg_image de un respaldo: portable images/<name> → esquema de la
 * app. Devuelve null si el valor no es una referencia de imagen admitida.
 */
function normalizeImportedBgImage(value: unknown, imageUrls: Map<string, string>): string | null {
  return normalizeImportedImageValue(value, imageUrls, SETTINGS_MAX_VALUE_LENGTH);
}

/**
 * Aplica un payload JSON a la base de datos.
 * merge: inserta/actualiza sin borrar lo actual (Importar).
 * replace: deja notas, carpetas, borradores y uso tal cual el respaldo
 * (Restaurar); ajustes, contraseña e historial de versiones no se tocan,
 * salvo el fondo bg_image cuando el respaldo lo incluye.
 */
function applyImportedData(data: any, mode: 'merge' | 'replace'): { ok: boolean; error?: string } {
  let preservedForReplace = false;
  try {
    if (!data || !Array.isArray(data.folders) || !Array.isArray(data.notes)) return { ok: false, error: TRANSLATIONS[activeLanguage()].security.invalidBackup };
    if (data.folders.length + data.notes.length > IMPORT_MAX_ROWS) return { ok: false, error: 'backup too large' };
    if (!db) return { ok: false, error: 'database not ready' };

    const imageUrls = materializeEmbeddedImages(data);

    const str = (v: unknown, max: number): string =>
      typeof v === 'string' ? v.slice(0, max) : '';
    const idStr = (v: unknown): string | null =>
      typeof v === 'string' && v && v.length <= 100 ? v : null;

    const ops: Array<{ sql: string; params?: any[] }> = [];
    if (mode === 'replace') {
      // Deleting notes cascades into drafts, sticky state and revisions on new
      // profiles. Preserve sticky state and version history for notes that
      // remain in the backup while still pruning orphaned rows.
      runQuery('DROP TABLE IF EXISTS temp._preserved_sticky_notes');
      runQuery('DROP TABLE IF EXISTS temp._preserved_note_revisions');
      runQuery('CREATE TEMP TABLE _preserved_sticky_notes AS SELECT * FROM sticky_notes');
      runQuery('CREATE TEMP TABLE _preserved_note_revisions AS SELECT id, note_id, title, content, created_at FROM note_revisions');
      preservedForReplace = true;
      ops.push(
        { sql: 'DELETE FROM notes' },
        { sql: 'DELETE FROM folders' },
        { sql: 'DELETE FROM usage_days' },
      );
    }
    for (const f of data.folders) {
      const id = idStr(f?.id);
      if (!id) continue;
      ops.push({
        sql: 'INSERT OR REPLACE INTO folders (id, name, icon, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        params: [id, str(f?.name, 200), str(f?.icon, 100), str(f?.color, 100), Number(f?.sort_order) || 0, str(f?.created_at, 100)],
      });
    }
    for (const n of data.notes) {
      const id = idStr(n?.id);
      if (!id) continue;
      const content = toImageSchemeUrls(fromPortableImageRefs(typeof n?.content === 'string' ? n.content : '', imageUrls));
      if (content.length > NOTE_CONTENT_MAX_CHARS) continue;
      const thumb = toImageSchemeUrls(fromPortableImageRefs(typeof n?.thumb === 'string' ? n.thumb : '', imageUrls));
      ops.push({
        sql: 'INSERT OR REPLACE INTO notes (id, folder_id, title, content, preview, thumb, pinned, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        params: [
          id,
          typeof n?.folder_id === 'string' ? n.folder_id : null,
          str(n?.title, NOTE_TITLE_MAX_CHARS),
          content,
          toImageSchemeUrls(fromPortableImageRefs(str(n?.preview, NOTE_PREVIEW_MAX_CHARS), imageUrls)),
          isThumbUrl(thumb) ? thumb.slice(0, THUMB_MAX_CHARS) : '',
          n?.pinned ? 1 : 0,
          str(n?.created_at, 100),
          str(n?.updated_at, 100),
          typeof n?.deleted_at === 'string' ? n.deleted_at : null,
        ],
      });
    }
    // Imported data replaces the saved baseline, so existing drafts could no longer
    // be safely associated with their original versions.
    ops.push({ sql: 'DELETE FROM note_drafts' });
    // Optional background image from the backup; older backups omit settings.
    const backupBgImage = (data as any)?.settings && typeof (data as any).settings === 'object'
      ? (data as any).settings.bg_image
      : undefined;
    if (backupBgImage !== undefined) {
      const bgImage = normalizeImportedBgImage(backupBgImage, imageUrls);
      if (bgImage !== null) {
        ops.push({ sql: 'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', params: ['bg_image', bgImage] });
      }
    }
    // Uso: fusionar días y totales acumulados válidos (con tope).
    // Si el usuario lo tiene desactivado, no resucitar historial importado.
    const usageEnabledRow = queryGet('SELECT value FROM settings WHERE key = ?', ['usage_stats_enabled']);
    if (!usageEnabledRow || usageEnabledRow.value !== 'false') {
      if (Array.isArray((data as any)?.usage_days)) {
        const usageRows = (data as any).usage_days.slice(0, 4000);
        for (const u of usageRows) {
          if (typeof u?.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(u.day)) continue;
          const d = new Date(`${u.day}T12:00:00`);
          if (Number.isNaN(d.getTime())) continue;
          const opens = Math.max(0, Math.min(100000, Math.floor(Number(u?.opens) || 0)));
          ops.push({
            sql: 'INSERT OR REPLACE INTO usage_days (day, opens) VALUES (?, ?)',
            params: [u.day, opens],
          });
        }
      }
      const importedFirstOpen = (data as any)?.first_open;
      if (typeof importedFirstOpen === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(importedFirstOpen)
          && !Number.isNaN(new Date(`${importedFirstOpen}T12:00:00`).getTime())) {
        const current = queryGet('SELECT value FROM settings WHERE key = ?', [FIRST_OPEN_KEY]);
        if (mode === 'replace' || !current?.value || importedFirstOpen < String(current.value)) {
          ops.push({
            sql: 'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
            params: [FIRST_OPEN_KEY, importedFirstOpen],
          });
        }
      }
      const importedTotals = (data as any)?.usage_totals;
      if (importedTotals && typeof importedTotals === 'object' && !Array.isArray(importedTotals)) {
        if (mode === 'replace') {
          for (const key of USAGE_TOTAL_KEYS) {
            ops.push({ sql: 'DELETE FROM settings WHERE key = ?', params: [key] });
          }
        }
        for (const key of USAGE_TOTAL_KEYS) {
          const value = Number(importedTotals[key]);
          if (!Number.isFinite(value) || value < 0) continue;
          ops.push({
            sql: 'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
            params: [key, String(Math.min(1_000_000_000, Math.floor(value)))],
          });
        }
      }
    }
    runQueryBatch(ops);

    if (preservedForReplace) {
      runQuery(
        `INSERT OR IGNORE INTO sticky_notes
           (note_id, x, y, width, height, pinned_top, color, opacity, is_open, zoom)
         SELECT note_id, x, y, width, height, pinned_top, color, opacity, is_open, zoom
         FROM temp._preserved_sticky_notes
         WHERE note_id IN (SELECT id FROM notes)`
      );
      runQuery(
        `INSERT OR IGNORE INTO note_revisions (id, note_id, title, content, created_at)
         SELECT id, note_id, title, content, created_at
         FROM temp._preserved_note_revisions
         WHERE note_id IN (SELECT id FROM notes)`
      );
      runQuery('DELETE FROM sticky_notes WHERE note_id NOT IN (SELECT id FROM notes)');
      runQuery('DELETE FROM note_revisions WHERE note_id NOT IN (SELECT id FROM notes)');
      runQuery('DROP TABLE IF EXISTS temp._preserved_sticky_notes');
      runQuery('DROP TABLE IF EXISTS temp._preserved_note_revisions');
      preservedForReplace = false;
    }

    if (mode === 'replace') {
      // La carpeta de imágenes debe quedar como en el respaldo: fuera las
      // sobrantes que ya nada referencia (quedaron huérfanas).
      const embedded = data?.images;
      const keptNames = new Set(
        embedded && typeof embedded === 'object' && !Array.isArray(embedded)
          ? Object.keys(embedded).filter(n => /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/.test(n))
          : []
      );
      if (fs.existsSync(imagesPath)) {
        for (const name of fs.readdirSync(imagesPath)) {
          if (keptNames.has(name)) continue;
          try {
            fs.rmSync(path.join(imagesPath, name), { force: true });
          } catch { /* conserva el archivo */ }
        }
      }
    }
    return { ok: true };
  } catch (err) {
    if (preservedForReplace) {
      try {
        runQuery('DROP TABLE IF EXISTS temp._preserved_sticky_notes');
        runQuery('DROP TABLE IF EXISTS temp._preserved_note_revisions');
      } catch { /* ignore cleanup errors */ }
    }
    return { ok: false, error: String((err as Error)?.message || err) };
  }
}

handleUnlocked('data:export', async () => {
  const result = await dialog.showSaveDialog(mainWindow!, {
    title: TRANSLATIONS[activeLanguage()].main.exportData,
    defaultPath: vault.meta ? 'cybernotes-export.cnbak' : 'cybernotes-export.json',
    filters: vault.meta ? [{ name: 'CyberNotes', extensions: ['cnbak'] }] : [{ name: 'JSON', extensions: ['json'] }]
  });
  if (result.canceled || !result.filePath) return false;

  try {
    const payload = await buildExportPayload();
    await writeExportJsonFile(result.filePath, payload);
    return true;
  } catch (err) {
    try { fs.rmSync(result.filePath, { force: true }); } catch { /* ignore */ }
    console.error('Export error:', err);
    return false;
  }
});

handleUnlocked('data:import', async (_event, secret?: string) => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    title: TRANSLATIONS[activeLanguage()].main.importData,
    filters: [{ name: 'CyberNotes', extensions: ['json','cnbak'] }],
    properties: ['openFile']
  });
  if (result.canceled || !result.filePaths.length) return null;

  try {
    const stat = fs.statSync(result.filePaths[0]);
    if (!stat.isFile() || stat.size > IMPORT_FILE_MAX_BYTES) return false;
    if (sessionLocked) return false;
    const data = decodeBackup(fs.readFileSync(result.filePaths[0]), vault.key, secret, /\.cnbak$/i.test(result.filePaths[0]));

    // Backup current DB (snapshot consistente con WAL)
    const backupPath = dbPath + '.backup-' + Date.now();
    if (vault.meta) {
      if (!(await runAutoBackup('manual')).ok || sessionLocked) return false;
    } else if (db) await db.backup(backupPath);

    const applied = applyImportedData(data, 'merge');
    if (applied.ok) {
      // The safety copy is only for this import; keep plaintext copies from
      // piling up next to the live database.
      try { fs.rmSync(backupPath, { force: true }); } catch { /* ignore */ }
    } else {
      pruneImportBackups(backupPath);
    }
    return applied.ok;
  } catch (e) {
    console.error('Import error:', e);
    return false;
  }
});

/** Keeps only the newest import safety copy and removes older leftovers. */
function pruneImportBackups(keepPath?: string): void {
  try {
    const dir = path.dirname(dbPath);
    const prefix = `${path.basename(dbPath)}.backup-`;
    const backups = fs.readdirSync(dir)
      .filter((name) => name.startsWith(prefix))
      .map((name) => path.join(dir, name))
      .sort();
    const keep = keepPath && fs.existsSync(keepPath) ? path.resolve(keepPath) : backups[backups.length - 1] ? path.resolve(backups[backups.length - 1]) : null;
    for (const file of backups) {
      if (keep && path.resolve(file) === keep) continue;
      try { fs.rmSync(file, { force: true }); } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
}

// -- Respaldo automatico: control manual y consulta --
handleUnlocked('backup:now', () => runAutoBackup('manual'));

handleUnlocked('backup:list', () => {
  try {
    const backupsDir = getBackupsDir();
    if (!fs.existsSync(backupsDir)) return [];
    // Tamano real: en carpetas autocontenidas incluye la copia de images/.
    const entrySize = (p: string, isDir: boolean): number => {
      try {
        if (!isDir) return fs.statSync(p).size;
        let total = 0;
        const stack = [p];
        while (stack.length) {
          const dir = stack.pop()!;
          for (const name of fs.readdirSync(dir)) {
            const child = path.join(dir, name);
            const st = fs.statSync(child);
            if (st.isDirectory()) stack.push(child);
            else total += st.size;
          }
        }
        return total;
      } catch {
        return 0;
      }
    };
    return fs
      .readdirSync(backupsDir)
      .filter(isBackupEntry)
      .sort()
      .reverse()
      .map((file) => {
        try {
          const full = path.join(backupsDir, file);
          const stat = fs.statSync(full);
          return { file, size: entrySize(full, stat.isDirectory()), mtime: stat.mtime.toISOString() };
        } catch {
          return null;
        }
      })
      .filter((entry): entry is { file: string; size: number; mtime: string } => entry !== null);
  } catch {
    return [];
  }
});

handleUnlocked('backup:openFolder', () => {
  const backupsDir = getBackupsDir();
  try {
    fs.mkdirSync(backupsDir, { recursive: true });
  } catch {
    /* openPath informa el error */
  }
  return shell.openPath(backupsDir);
});

/** Selector nativo de carpeta para personalizar el destino de los respaldos. */
handleUnlocked('backup:pickFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    title: TRANSLATIONS[activeLanguage()].main.chooseBackupsFolder,
    defaultPath: getBackupsDir(),
    properties: ['openDirectory', 'createDirectory'],
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

// -- Restaurar desde respaldo --
// Reemplaza BD (y fotos cuando el respaldo las trae) por el contenido de una
// entrada de la carpeta de respaldos y reinicia la app. La entrada se copia
// antes a una carpeta temporal: el respaldo de seguridad que se crea a
// continuación podaría la fuente si retención = 1.
const RESTORE_ENTRY_MAX_LENGTH = 120;

handleUnlocked('backup:restore', async (_e: any, entryName: string, secret?: string) => {
  let stagingDir: string | null = null;
  try {
    if (
      typeof entryName !== 'string' || !isBackupEntry(entryName)
      || entryName.includes('/') || entryName.includes('\\') || entryName.includes('..')
      || entryName.length > RESTORE_ENTRY_MAX_LENGTH
    ) {
      return { ok: false, error: 'invalid backup name' };
    }
    const backupsDir = getBackupsDir();
    const entryPath = path.join(backupsDir, entryName);
    if (!fs.existsSync(entryPath)) return { ok: false, error: 'backup not found' };
    const entryStat = fs.statSync(entryPath);

    // Formato unificado v2 (archivo .json): reemplazo de datos con la BD
    // abierta. No hace falta reiniciar el proceso: el renderer recarga al
    // recibir ok. Ajustes, contraseña e historial de versiones se conservan.
    if (entryStat.isFile() && (entryName.endsWith('.json') || entryName.endsWith('.cnbak'))) {
      if (entryStat.size > IMPORT_FILE_MAX_BYTES) return { ok: false, error: 'backup file too large' };
      let data: any;
      try {
        data = decodeBackup(fs.readFileSync(entryPath), vault.key, secret, entryName.endsWith('.cnbak'));
      } catch {
        return { ok: false, error: TRANSLATIONS[activeLanguage()].security.invalidBackup };
      }
      const safety = await runAutoBackup('manual');
      if (sessionLocked || !safety.ok) return { ok: false, error: 'safety backup failed; nothing was changed' };
      Array.from(stickyWindows.keys()).forEach(noteId => closeStickyNote(noteId));
      const applied = applyImportedData(data, 'replace');
      if (!applied.ok) return applied;
      writeLog('warn', `[backup] Restored data from ${entryName}`);
      return { ok: true };
    }

    if (vault.meta) return { ok:false, error: 'legacy' };
    let backupDb: string | null = null;
    let backupImages: string | null = null;
    if (entryStat.isDirectory()) {
      const candidate = path.join(entryPath, 'cybernotes.db');
      if (!fs.existsSync(candidate)) return { ok: false, error: 'backup folder has no database' };
      backupDb = candidate;
      const images = path.join(entryPath, 'images');
      if (fs.existsSync(images)) backupImages = images;
    } else if (isBackupFile(entryName)) {
      // Legado: solo contiene la BD, sin imágenes.
      backupDb = entryPath;
    } else {
      return { ok: false, error: 'unsupported backup entry' };
    }

    // 1) Llevar la entrada a staging: inmutable frente a la poda posterior.
    stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cybernotes-restore-'));
    fs.copyFileSync(backupDb, path.join(stagingDir, 'cybernotes.db'));
    if (backupImages) {
      fs.cpSync(backupImages, path.join(stagingDir, 'images'), { recursive: true, force: true });
    }

    // 2) Respaldo de seguridad del estado actual antes de pisar nada.
    const safety = await runAutoBackup('manual');
    if (!safety.ok) {
      return { ok: false, error: 'safety backup failed; nothing was changed' };
    }

    // 3) Cerrar stickies y la base de datos: los archivos quedan libres.
    Array.from(stickyWindows.keys()).forEach(noteId => closeStickyNote(noteId));
    if (autoBackupTimer) {
      clearInterval(autoBackupTimer);
      autoBackupTimer = null;
    }
    try {
      db?.close();
    } catch (err) {
      writeLog('warn', `[backup] close before restore: ${err instanceof Error ? err.message : String(err)}`);
    }
    db = null;

    // 4) Reemplazar la BD (WAL/SHM fuera primero) y las imágenes.
    for (const suffix of ['-wal', '-shm']) {
      try { fs.rmSync(dbPath + suffix, { force: true }); } catch { /* ignore */ }
    }
    fs.copyFileSync(path.join(stagingDir, 'cybernotes.db'), dbPath);
    if (fs.existsSync(path.join(stagingDir, 'images'))) {
      try {
        fs.rmSync(imagesPath, { recursive: true, force: true });
      } catch (err) {
        writeLog('warn', `[backup] old images removal during restore: ${err instanceof Error ? err.message : String(err)}`);
      }
      fs.cpSync(path.join(stagingDir, 'images'), imagesPath, { recursive: true, force: true });
    }

    try { fs.rmSync(stagingDir, { recursive: true, force: true }); } catch { /* ignore */ }
    stagingDir = null;
    writeLog('warn', `[backup] Restored from ${entryName}; restarting app`);

    // 5) Reinicio limpio: el nuevo proceso abre la BD ya restaurada.
    app.relaunch();
    app.exit(0);
    return { ok: true, restarting: true };
  } catch (err) {
    return { ok: false, error: String((err as Error)?.message || err) };
  } finally {
    if (stagingDir) {
      try { fs.rmSync(stagingDir, { recursive: true, force: true }); } catch { /* ignore */ }
    }
  }
});

// ─── App lifecycle ─────────────────────────────────────────────────────────
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (event, commandLine, workingDirectory) => {
    restoreWindow();
  });

  app.whenReady().then(async () => {
    writeLog('info', `CyberNotes ${app.getVersion()} started (packaged: ${app.isPackaged})`);
    vault.recover();
    if (!vault.meta) await migrateLegacyDataFolder();
    await initDatabase();
    registerImageProtocol();
    ensureWordsWrittenBaseline();
    ensureFirstOpen();
    recordAppOpen();
    // Diccionarios del corrector según preferencia guardada (bilingüe por
    // defecto). Requiere la BD iniciada (lee spellcheck_* de settings), por
    // eso va después de initDatabase: antes tumbaba el arranque y nunca se
    // creaba la ventana. Protegido para que un fallo del corrector jamás
    // impida abrir la app.
    try {
      applySpellSettings();
    } catch (err) {
      writeLog('error', `spell init failed: ${err instanceof Error ? err.stack || err.message : String(err)}`);
    }
    // Start locked whenever a password exists so tray restore never assumes an open session.
    sessionLocked = hasPasswordHash();
    lastActivityAt = Date.now();
    startIdleLockWatcher();
    startAutoBackupWatcher();
    createWindow();
    createTray();
    registerToggleHotkey();
    lockKeysWorker.warmUp();
    // Existing profiles get the one-time automatic tip on their first launch
    // after this feature lands; fresh profiles wait for onboarding to finish.
    scheduleTrayPinTip(2200);

    syncLockKeyWatcher();

    // Auto-check for updates on startup (default on when unset)
    const autoCheck = queryGet('SELECT value FROM settings WHERE key = ?', ['auto_check_updates']);
    initUpdater(autoCheck ? autoCheck.value === 'true' : true, () => hasUnsavedChanges);

    if (!sessionLocked) restoreStartupStickies();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
      else restoreWindow();
    });
  }).catch((error) => {
    // A startup failure used to be an unhandled rejection: no window, no
    // message, a process that looked like a double click that did nothing.
    // The cause is told to the user, since the language setting may not be
    // readable at this point.
    const text = error instanceof Error ? error.stack || error.message : String(error);
    writeLog('error', `startup failed: ${text}`);
    dialog.showErrorBox('CyberNotes', `CyberNotes no pudo iniciarse / CyberNotes could not start:\n\n${text.slice(0, 600)}`);
    app.exit(1);
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      if (!tray && stickyWindows.size === 0) app.quit();
    }
  });

  app.on('before-quit', () => {
    isQuitting = true;
    if (trayMenuPrewarmTimer) { clearTimeout(trayMenuPrewarmTimer); trayMenuPrewarmTimer = null; }
    if (trayPinTipTimer) { clearTimeout(trayPinTipTimer); trayPinTipTimer = null; }
    if (trayPinTipShowFallback) { clearTimeout(trayPinTipShowFallback); trayPinTipShowFallback = null; }
    destroyTrayPinTipWin();
    stopUpdater();
    for (const win of Array.from(stickyWindows.values())) {
      try { if (!win.isDestroyed()) win.close(); } catch { /* no bloquear la salida */ }
    }
    try { globalShortcut.unregisterAll(); } catch (_) {}
    if (idleLockInterval) {
      clearInterval(idleLockInterval);
      idleLockInterval = null;
    }
    if (autoBackupTimer) {
      clearInterval(autoBackupTimer);
      autoBackupTimer = null;
    }
    lockKeyWatcher.stop();
    destroyToastWindow();
    lockKeysWorker.dispose();
    // WAL ya persistió todo; cerrar limpio hace checkpoint final.
    vault.forget();
    try { db?.close(); } catch { /* no bloquear la salida */ }
    db = null;
  });
}

// ─── Force Close / Unsaved Exit ────────────────────────────────────────
/**
 * Salida real de la app: marca quit (salta pregunta y bandeja), cierra las
 * flotantes (conservan is_open para restaurar) y cierra la principal. El
 * diálogo de cambios sin guardar sigue apareciendo si hay cambios.
 */
function quitAppFromMain(): void {
  isQuitting = true;
  for (const win of Array.from(stickyWindows.values())) {
    try {
      if (!win.isDestroyed()) win.close();
    } catch {
      /* una flotante no debe impedir salir */
    }
  }
  mainWindow?.close();
}

ipcMain.handle('window-force-close', () => {
  quitAppFromMain();
});

// ─── First-close choice (estilo CyberPaste) ────────────────────────────
ipcMain.handle('first-close-choice', (_e: any, action: string, remember: boolean) => {
  if (action !== 'tray' && action !== 'quit') return false;
  if (remember) {
    runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['close_choice_remembered', 'true']);
    runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['close_to_tray', action === 'tray' ? 'true' : 'false']);
  }
  if (action === 'tray') {
    runQuery('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['close_to_tray', 'true']);
    if (hasPasswordHash()) {
      mainWindow?.webContents.send('session:shield-enable');
    }
    mainWindow?.hide();
    return true;
  }
  // Salir: equivale a salida real; el flujo existente (cambios sin
  // guardar / salir) sigue su curso y las flotantes no retienen el proceso.
  quitAppFromMain();
  return true;
});

ipcMain.handle('confirm-unsaved-exit-response', (_e: any, discard: boolean) => {
  if (discard) {
    hasUnsavedChanges = false;
    quitAppFromMain();
  }
});

// Alt+F4 is the close shortcut even when the X is set to keep CyberNotes
// in the tray.
app.on('browser-window-created', (_event: any, window: any) => {
  // Alt+Tab (or any other focus loss) swallows the Alt keyup, so a stale flag
  // would turn a later X click into an explicit quit.
  window.on('blur', () => {
    altHeld = false;
  });
  window.webContents.on('before-input-event', (event: any, input: any) => {
    if (input.key === 'Alt') altHeld = input.type !== 'keyUp';
    if (input.type === 'keyDown' && input.alt && input.key === 'F4') {
      event.preventDefault();
      quitAppFromMain();
      return;
    }
    if (applyWindowsSnapFallback(window, input)) event.preventDefault();
  });
});
