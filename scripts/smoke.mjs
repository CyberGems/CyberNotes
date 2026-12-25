import { execFileSync } from 'node:child_process';
// Minimal deterministic smoke check for CyberNotes.
// Verifies that the repo still has its entry points and the core domain vocabulary.
import fs from 'node:fs';
import path from 'node:path';

// Release workflow hardening (SUITE-SECURITY.md section 6): pinned actions,
// build provenance, SBOM and reusable-workflow pins must stay in place.
execFileSync(process.execPath, ['scripts/check-release-workflow.mjs'], { stdio: 'inherit' });

const APP = path.basename(process.cwd());
const CHECKS = {
  "CyberClock": {
    "files": [
      "src-tauri/tauri.conf.json",
      "src"
    ],
    "keywords": [
      "clock",
      "timer",
      "calendar"
    ]
  },
  "CyberFeeds": {
    "files": [
      "package.json",
      "src"
    ],
    "keywords": [
      "rss",
      "feed",
      "youtube"
    ]
  },
  "CyberFiles": {
    "files": [
      "src-tauri/tauri.conf.json",
      "src"
    ],
    "keywords": [
      "dual",
      "pane",
      "file"
    ]
  },
  "CyberGo": {
    "files": [
      "package.json",
      "src"
    ],
    "keywords": [
      "reminder",
      "agenda",
      "task"
    ]
  },
  "CyberLauncher": {
    "files": [
      "package.json",
      "src"
    ],
    "keywords": [
      "hotkey",
      "launcher",
      "terminal"
    ]
  },
  "CyberManager": {
    "files": [
      "Directory.Build.props",
      "src"
    ],
    "keywords": [
      "process",
      "task manager",
      "compact"
    ]
  },
  "CyberNotes": {
    "files": [
      "package.json",
      "src"
    ],
    "keywords": [
      "note",
      "folder",
      "floating"
    ]
  },
  "CyberPaste": {
    "files": [
      "src-tauri/tauri.conf.json",
      "frontend"
    ],
    "keywords": [
      "clipboard",
      "history",
      "local"
    ],
    "walk": [
      "frontend",
      "src-tauri",
      "scripts"
    ]
  },
  "CyberSnap": {
    "files": [
      "Directory.Build.props",
      "tests/CyberSnap.ResultTabs.Smoke"
    ],
    "keywords": [
      "capture",
      "annotation",
      "ocr"
    ]
  },
  "CyberTray": {
    "files": [
      "package.json",
      "src"
    ],
    "keywords": [
      "hotspot",
      "tray",
      "shortcut"
    ]
  },
  "CyberViewer": {
    "files": [
      "package.json",
      "main.js"
    ],
    "keywords": [
      "viewer",
      "video",
      "audio"
    ],
    "walk": [
      "."
    ]
  },
  "CyberWall": {
    "files": [
      "Directory.Build.props",
      "src"
    ],
    "keywords": [
      "firewall",
      "mode",
      "connection"
    ]
  }
};
const cfg = CHECKS[APP];
if (!cfg) {
  console.error(`No smoke config for ${APP}`);
  process.exit(1);
}

const problems = [];
for (const rel of cfg.files) {
  if (!fs.existsSync(path.resolve(rel))) problems.push(`missing: ${rel}`);
}

const skip = new Set(['node_modules', 'dist', 'target', 'bin', 'obj', '.git', 'artifacts']);
const exts = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.cs', '.rs', '.json', '.html', '.css']);
const chunks = [];
function walk(dir, depth = 0) {
  if (depth > 8 || !fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, depth + 1);
    else if (exts.has(path.extname(entry.name))) {
      try { chunks.push(fs.readFileSync(full, 'utf8')); } catch {}
    }
  }
}
for (const dir of cfg.walk ?? ['src', 'tests', 'src-tauri']) walk(dir);
const corpus = chunks.join('\n').toLowerCase();

for (const kw of cfg.keywords) {
  if (!corpus.includes(kw.toLowerCase())) problems.push(`missing keyword: ${kw}`);
}

if (fs.existsSync('package.json')) {
  try {
    const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    if (!pkg.scripts?.build && !pkg.scripts?.dev && !pkg.scripts?.start) problems.push('package.json has no build/dev/start script');
  } catch (err) {
    problems.push(`invalid package.json: ${err.message}`);
  }
}

if (fs.existsSync('src-tauri/Cargo.toml')) {
  const cargo = fs.readFileSync('src-tauri/Cargo.toml', 'utf8');
  if (!cargo.includes('[package]')) problems.push('src-tauri/Cargo.toml has no [package] section');
}

if (!fs.existsSync('LICENSE')) problems.push('missing: LICENSE');

// A file that is both ignored and tracked is always a mistake: the ignore rule
// says it is generated, and git keeps shipping it anyway. Tracking generated
// output was undone twice elsewhere in this suite, so ask git for the whole
// class instead of naming one folder.
const trackedIgnored = execFileSync('git', ['ls-files', '-ci', '--exclude-standard'], {
  encoding: 'utf8',
})
  .split(/\r?\n/)
  .filter(Boolean);
for (const file of trackedIgnored) {
  problems.push(`file is ignored but still tracked: ${file} (run git rm -r --cached ${file})`);
}

if (problems.length) {
  console.error(`SMOKE FAIL ${APP}`);
  for (const problem of problems) console.error(` - ${problem}`);
  process.exit(1);
}
console.log(`SMOKE PASS ${APP} (${cfg.files.length} paths, ${cfg.keywords.length} keywords)`);

execFileSync(process.execPath, ['scripts/check-github-star.mjs'], { stdio: 'inherit' });

// Exercise appearance settings and the palette shared by startup and tray windows.
execFileSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', 'src/themes.test.ts', 'src/utils/startupTheme.test.ts', 'src/utils/trayMenu.test.ts', 'src/components/SettingsModal.search.test.tsx', 'src/keyboardInventory.test.ts', 'electron/trayPinTip.test.ts'], { stdio: 'inherit' });

// Cover the overlay countdown, dismissal lifecycle, transform cascade and hit-test geometry.
execFileSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', 'shared/toast.test.ts', 'shared/toastCss.test.ts', 'src/components/LockKeyToastOverlay.test.ts'], { stdio: 'inherit' });

// Tray Help owns a Keyboard shortcuts item that restores the window and asks
// the renderer to open the dedicated shortcuts sheet. The main-process event,
// preload bridge and renderer listener must agree end to end.
const trayShortcutSmoke = [];
const trayMenuSource = fs.readFileSync('public/tray-menu.js', 'utf8');
const electronMainSource = fs.readFileSync('electron/main.ts', 'utf8');
const preloadSource = fs.readFileSync('electron/preload.ts', 'utf8');
const apiTypesSource = fs.readFileSync('src/types/index.ts', 'utf8');
const mainAppSource = fs.readFileSync('src/components/MainApp.tsx', 'utf8');
if (!trayMenuSource.includes("action: 'help-shortcuts'") || !trayMenuSource.includes("help.shortcutsLabel || t('shortcuts')") || !trayMenuSource.includes('keyboard:')) {
  trayShortcutSmoke.push('public/tray-menu.js lost the localized Keyboard shortcuts item in the Help flyout');
}
if (!electronMainSource.includes('shortcutsLabel: trayText.shortcuts.title')) {
  trayShortcutSmoke.push('electron/main.ts no longer sends the localized shortcuts label in the tray state');
}
if (!/case 'help-shortcuts':\s*restoreWindow\(\);\s*if \(mainWindow && !mainWindow\.isDestroyed\(\)\) mainWindow\.webContents\.send\('open-shortcuts'\);\s*break;/.test(electronMainSource)) {
  trayShortcutSmoke.push('electron/main.ts no longer handles help-shortcuts by restoring the window and sending open-shortcuts');
}
if (!/onOpenShortcuts:\s*\(callback: \(\) => void\) => \{[\s\S]{0,200}'open-shortcuts'/.test(preloadSource) || !apiTypesSource.includes('onOpenShortcuts: (callback: () => void) => () => void;')) {
  trayShortcutSmoke.push('the preload bridge and renderer types no longer expose onOpenShortcuts');
}
if (!/onOpenShortcuts\?\.\(\(\) => \{[\s\S]{0,400}openShortcuts\('app'\)/.test(mainAppSource) || !mainAppSource.includes('if (unregisterOpenShortcuts) unregisterOpenShortcuts();')) {
  trayShortcutSmoke.push('src/components/MainApp.tsx no longer opens the shortcuts sheet from the tray action or leaks its listener');
}
if (trayShortcutSmoke.length) {
  console.error('SMOKE FAIL tray Help shortcuts wiring:');
  for (const problem of trayShortcutSmoke) console.error(` - ${problem}`);
  process.exit(1);
}
console.log('SMOKE PASS tray Help opens the keyboard shortcuts sheet');

// Tray pin tip: standalone window, one-time automatic show after onboarding,
// persisted dismissal, and manual entry points from tray, title bar and Settings.
const trayPinSmoke = [];
const trayPinPreload = fs.readFileSync('public/tray-pin-preload.js', 'utf8');
const trayPinPopup = fs.readFileSync('src/trayPinTip.tsx', 'utf8');
const trayPinCss = fs.readFileSync('src/trayPinTip.css', 'utf8');
if (!fs.existsSync('tray-pin-tip.html')) trayPinSmoke.push('missing tray-pin-tip.html entry');
if (!fs.existsSync('electron/trayPinTip.ts')) trayPinSmoke.push('missing electron/trayPinTip.ts decision module');
if (!/case 'help-pin':\s*showTrayPinTip\(false\);/.test(electronMainSource) || electronMainSource.includes("send('open-tray-pin')")) {
  trayPinSmoke.push('electron/main.ts tray Help pin action no longer opens the standalone tray pin tip');
}
if (!electronMainSource.includes("ipcMain.handle('tray-pin-tip:show'") || !electronMainSource.includes("has_seen_tray_pin_tip")) {
  trayPinSmoke.push('electron/main.ts lost the tray pin tip show handler or its seen setting');
}
if (!/onboarding:finish[\s\S]{0,4000}scheduleTrayPinTip\(1800\)/.test(electronMainSource)) {
  trayPinSmoke.push('electron/main.ts no longer schedules the tray pin tip after onboarding finishes');
}
if (!/createTray\(\);[\s\S]{0,600}scheduleTrayPinTip\(/.test(electronMainSource)) {
  trayPinSmoke.push('electron/main.ts no longer schedules the tray pin tip on startup');
}
if (!preloadSource.includes("showTrayPinTip: () => ipcRenderer.invoke('tray-pin-tip:show')") || !apiTypesSource.includes('showTrayPinTip: () => Promise<boolean>;')) {
  trayPinSmoke.push('the preload bridge and renderer types no longer expose showTrayPinTip');
}
if (!mainAppSource.includes('window.cyberNotesAPI.showTrayPinTip') || mainAppSource.includes('TrayPinModal')) {
  trayPinSmoke.push('src/components/MainApp.tsx no longer opens the tray pin tip window from its menus');
}
if (!trayPinPreload.includes("'tray-pin-tip:dismiss'") || !trayPinPreload.includes("'tray-pin-tip:open-settings'") || !trayPinPreload.includes("'tray-pin-tip:ready'")) {
  trayPinSmoke.push('public/tray-pin-preload.js lost one of the tray pin tip channels');
}
if (!trayPinPopup.includes('state.automatic') || !trayPinPopup.includes('TRANSLATIONS[language].trayPin')) {
  trayPinSmoke.push('src/trayPinTip.tsx no longer renders the localized automatic checkbox');
}
if (!trayPinCss.includes('.tray-pin-card') || !trayPinCss.includes('var(--bg-modal)')) {
  trayPinSmoke.push('src/trayPinTip.css no longer themes the card with the shared tokens');
}
if (trayPinSmoke.length) {
  console.error('SMOKE FAIL tray pin tip wiring:');
  for (const problem of trayPinSmoke) console.error(` - ${problem}`);
  process.exit(1);
}
console.log('SMOKE PASS tray pin tip standalone window, one-time auto show and dismissal persistence');

execFileSync(process.execPath, ['scripts/check-tray-help.mjs'], { stdio: 'inherit' });

// Renderer isolation: every BrowserWindow with a preload must set sandbox:
// true and webSecurity: true explicitly. Relying on Electron's default is not
// compliance, and a `sandbox: false` here would let a compromised renderer
// read Node from the preload. The print windows are exempt: they load only
// data: URLs and have no preload, so their sandbox flag is the whole lockdown.
const mainSource = fs.readFileSync(path.join(process.cwd(), 'electron/main.ts'), 'utf8');
const windowBodies = [...mainSource.matchAll(/new BrowserWindow\(\{([\s\S]*?)\}\)/g)].map((m) => m[1]);
if (windowBodies.length === 0) {
  console.error('SMOKE FAIL renderer isolation: no BrowserWindow factories found in electron/main.ts');
  process.exit(1);
}
const isolationProblems = [];
for (const [index, body] of windowBodies.entries()) {
  if (!/preload:/.test(body)) continue; // print windows: no preload, sandbox: true only
  if (!/sandbox:\s*true/.test(body)) isolationProblems.push(`window #${index + 1} does not set sandbox: true`);
  if (!/webSecurity:\s*true/.test(body)) isolationProblems.push(`window #${index + 1} does not set webSecurity: true`);
  if (!/contextIsolation:\s*true/.test(body)) isolationProblems.push(`window #${index + 1} does not set contextIsolation: true`);
  if (!/nodeIntegration:\s*false/.test(body)) isolationProblems.push(`window #${index + 1} does not set nodeIntegration: false`);
}
if (isolationProblems.length) {
  console.error('SMOKE FAIL renderer isolation (sandbox / webSecurity):');
  for (const problem of isolationProblems) console.error(` - ${problem}`);
  process.exit(1);
}
console.log(`SMOKE PASS every BrowserWindow sets sandbox: true (${windowBodies.length} windows scanned)`);
