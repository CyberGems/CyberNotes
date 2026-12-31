import { execFileSync } from 'node:child_process';
// Minimal deterministic smoke check for CyberNotes.
// Verifies the concrete wiring that unit tests cannot see across files:
// workflow hardening, tray Help surfaces, renderer isolation and the
// repository hygiene rules.
import fs from 'node:fs';
import path from 'node:path';

// Release/workflow hardening (SUITE-SECURITY.md section 6): pinned actions,
// build provenance, SBOM, npm ci and tests before packaging.
execFileSync(process.execPath, ['scripts/check-release-workflow.mjs'], { stdio: 'inherit' });

if (!fs.existsSync('LICENSE')) {
  console.error('SMOKE FAIL CyberNotes: missing LICENSE');
  process.exit(1);
}
try {
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  if (!pkg.scripts?.build && !pkg.scripts?.dev && !pkg.scripts?.start) {
    console.error('SMOKE FAIL CyberNotes: package.json has no build/dev/start script');
    process.exit(1);
  }
} catch (err) {
  console.error(`SMOKE FAIL CyberNotes: invalid package.json: ${err.message}`);
  process.exit(1);
}

// A file that is both ignored and tracked is always a mistake: the ignore rule
// says it is generated, and git keeps shipping it anyway. Ask git for the whole
// class instead of naming one folder.
const trackedIgnored = execFileSync('git', ['ls-files', '-ci', '--exclude-standard'], {
  encoding: 'utf8',
})
  .split(/\r?\n/)
  .filter(Boolean);
if (trackedIgnored.length) {
  console.error('SMOKE FAIL CyberNotes: files are ignored but still tracked:');
  for (const file of trackedIgnored) console.error(` - ${file} (run git rm -r --cached ${file})`);
  process.exit(1);
}

// Keyboard focus rings must not be suppressed globally without a replacement.
// The one allowed `outline: none !important` is on minimap images, which are
// not focusable; any plain rule suppresses :focus-visible. Search fields are
// the documented exception: `.search-field input` opts out of the ring because
// the `.search-field` container draws the focus state (border, inset highlight
// and the 2px underline), so the input never shows a second box.
const cssSource = fs.readFileSync('src/index.css', 'utf8');
const searchInputRules = /\.search-field input(?::focus-visible)?\s*\{[^}]*\}/g;
const searchInputBlocks = cssSource.match(searchInputRules) ?? [];
const cssOutsideSearchInputs = cssSource.replace(searchInputRules, '');
if (/^\s*outline:\s*(?:none|0)\s*;/m.test(cssOutsideSearchInputs)) {
  console.error('SMOKE FAIL CyberNotes: src/index.css suppresses focus outlines without a focus-visible replacement');
  process.exit(1);
}
if (!searchInputBlocks.some(block => /\boutline:\s*none\b/.test(block))
  || !/\.search-field:focus-within\s*\{[^}]*box-shadow:\s*inset 0 1px 0/.test(cssSource)) {
  console.error('SMOKE FAIL CyberNotes: .search-field input opts out of the focus ring without the container focus state');
  process.exit(1);
}
if (!/<html\s+lang="[a-z]{2}"/i.test(fs.readFileSync('index.html', 'utf8'))) {
  console.error('SMOKE FAIL CyberNotes: index.html has no lang attribute');
  process.exit(1);
}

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

execFileSync(process.execPath, ['scripts/check-github-star.mjs'], { stdio: 'inherit' });
execFileSync(process.execPath, ['scripts/check-tray-help.mjs'], { stdio: 'inherit' });

// Renderer isolation: every BrowserWindow with a preload must set sandbox:
// true and webSecurity: true explicitly. Relying on Electron's default is not
// compliance, and a `sandbox: false` here would let a compromised renderer
// read Node from the preload. The print windows are exempt: they load only
// data: URLs and have no preload, so their sandbox flag is the whole lockdown.
const windowBodies = [...electronMainSource.matchAll(/new BrowserWindow\(\{([\s\S]*?)\}\)/g)].map((m) => m[1]);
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
