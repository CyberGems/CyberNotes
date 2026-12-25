#!/usr/bin/env node
/**
 * Guards the suite Help submenu standard in CyberNotes.
 *
 * The tray Help flyout and the in-app More menu's Help flyout must keep the
 * fixed order, labels, destinations and separator blocks from
 * SUITE-TRAY-HELP.md. Help labels must stay in every shipped language, the
 * rows must not trim their text, and the tray/More flyouts must grow enough to
 * show the longest translation on one line.
 *
 * Usage: node scripts/check-tray-help.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const problems = [];
const fail = (message) => problems.push(message);

function requireFragments(relative, fragments) {
  const source = read(relative);
  for (const fragment of fragments) {
    if (!source.includes(fragment)) fail(`check-tray-help: ${relative} lost ${fragment}`);
  }
}

// ── Tray Help flyout ───────────────────────────────────────────────────
const traySource = read('public/tray-menu.js');
const trayHelpMatch = /function renderHelpFlyout\(\) \{[\s\S]*?\n\}/.exec(traySource);
if (!trayHelpMatch) {
  fail('check-tray-help: public/tray-menu.js has no renderHelpFlyout()');
} else {
  const body = trayHelpMatch[0];
  const entries = [];
  const pattern = /makeItem\(\{([\s\S]*?)\}\)|makeSeparator\(\)/g;
  for (const match of body.matchAll(pattern)) {
    if (!match[1]) {
      entries.push({ kind: 'sep' });
      continue;
    }
    const action = /action:\s*'([^']+)'/.exec(match[1])?.[1] ?? null;
    const icon = /icon:\s*'([^']+)'/.exec(match[1])?.[1] ?? null;
    entries.push({ kind: 'item', action, icon });
  }
  const expected = [
    ['item', 'help-set-password', 'key'],
    ['sep'],
    ['item', 'help-shortcuts', 'keyboard'],
    ['item', 'help-docs', 'book'],
    ['item', 'help-faq', 'help'],
    ['item', 'help-changelog', 'tag'],
    ['item', 'help-report-issue', 'bug'],
    ['item', 'help-copy-diagnostics', 'clipboard'],
    ['sep'],
    ['item', 'help-star', 'star'],
    ['item', 'help-website', 'diamond'],
    ['item', 'help-donate', 'heart'],
    ['sep'],
    ['item', 'help-pin', 'pin'],
    ['sep'],
    ['item', 'help-check-updates', 'download'],
    ['item', 'help-about', 'about'],
  ];
  if (entries.length !== expected.length) {
    fail(`check-tray-help: tray Help has ${entries.length} entries, expected ${expected.length}`);
  }
  expected.forEach((want, index) => {
    const got = entries[index];
    if (!got) {
      fail(`check-tray-help: tray Help entry ${index + 1} is missing`);
      return;
    }
    if (want[0] === 'sep') {
      if (got.kind !== 'sep') fail(`check-tray-help: tray Help entry ${index + 1} must be a separator`);
      return;
    }
    if (got.kind !== 'item') {
      fail(`check-tray-help: tray Help entry ${index + 1} must be ${want[1]}`);
      return;
    }
    if (got.action !== want[1] || got.icon !== want[2]) {
      fail(`check-tray-help: tray Help entry ${index + 1} is ${got.action}/${got.icon}, expected ${want[1]}/${want[2]}`);
    }
  });
  for (const fragment of ['help.reportIssueLabel || t(\'reportIssue\')', 'help.copyDiagnosticsLabel || t(\'copyDiagnostics\')', "icon: 'diamond'", 'help.setPasswordLabel || t(\'setPassword\')']) {
    if (!body.includes(fragment)) fail(`check-tray-help: tray Help lost ${fragment}`);
  }
  if (body.includes("icon: 'globe'") || body.includes('icon: "globe"')) {
    fail('check-tray-help: tray Help website row still uses a globe');
  }
}

const trayFallbacks = traySource.slice(traySource.indexOf('const FALLBACKS'), traySource.indexOf('function t('));
for (const key of ['reportIssue', 'copyDiagnostics']) {
  if (!trayFallbacks.includes(`${key}:`)) fail(`check-tray-help: tray fallbacks lost ${key}`);
}

const trayCss = read('public/tray-menu.css');
if (!/\.flyout-slot\s*\{[^}]*width:\s*360px/.test(trayCss) || !/\.flyout\s*\{[^}]*width:\s*360px/.test(trayCss)) {
  fail('check-tray-help: tray flyout must grow to 360px for the longest Help label');
}
const trayHelpLabelRule = /#flyoutHelp \.label\s*\{[^}]*\}/s.exec(trayCss)?.[0] ?? '';
if (!/white-space:\s*nowrap/.test(trayHelpLabelRule) || !/overflow:\s*visible/.test(trayHelpLabelRule) || !/text-overflow:\s*clip/.test(trayHelpLabelRule)) {
  fail('check-tray-help: #flyoutHelp labels must stay on one line without trimming');
}
if (/text-overflow:\s*ellipsis/.test(trayHelpLabelRule)) {
  fail('check-tray-help: #flyoutHelp still trims labels with ellipsis');
}

// ── In-app More menu Help flyout ───────────────────────────────────────
const titleBar = read('src/components/TitleBar.tsx');
const helpRowsStart = titleBar.indexOf('const helpRows: MoreMenuEntry[] = [');
const helpRowsEnd = titleBar.indexOf('const sections:', helpRowsStart);
if (helpRowsStart === -1 || helpRowsEnd === -1) {
  fail('check-tray-help: TitleBar.tsx has no helpRows array');
} else {
  const helpRows = titleBar.slice(helpRowsStart, helpRowsEnd);
  const ids = [];
  for (const line of helpRows.split(/\r?\n/)) {
    const id = /\{ id: '([^']+)'/.exec(line)?.[1];
    if (!id) continue;
    ids.push(/divider:\s*true/.test(line) ? 'SEP' : id);
  }
  const expectedIds = [
    'password', 'SEP', 'shortcuts', 'docs', 'faq', 'changelog', 'report-issue',
    'copy-diagnostics', 'SEP', 'github-star', 'website', 'SEP', 'tray-pin',
    'SEP', 'updates', 'about',
  ];
  if (JSON.stringify(ids) !== JSON.stringify(expectedIds)) {
    fail(`check-tray-help: More Help order is ${JSON.stringify(ids)}, expected ${JSON.stringify(expectedIds)}`);
  }
  for (const fragment of [
    "TRANSLATIONS[language].main[hasPassword ? 'changePassword' : 'setPassword']",
    "TRANSLATIONS[language].main.reportIssue",
    "TRANSLATIONS[language].about.copyDiagnostics",
    "TRANSLATIONS[language].main.checkForUpdates",
    "TRANSLATIONS[language].main.aboutCyberNotes",
    "https://github.com/CyberGems/CyberNotes/blob/main/CHANGELOG.md",
    "https://github.com/CyberGems/CyberNotes/issues",
    "onOpenPasswordSettings",
    '<Gem size={13}',
    'copyDiagnosticInfo(language)',
  ]) {
    if (!helpRows.includes(fragment)) fail(`check-tray-help: More Help lost ${fragment}`);
  }
  if (/<Globe[^>]*><\/Globe>|<Globe size=\{13\} style=\{\{ opacity: 0\.7 \}\} \/>, label: TRANSLATIONS\[language\]\.titleBar\.website/.test(helpRows)) {
    fail('check-tray-help: More Help website row still uses a globe');
  }
  if (helpRows.includes('truncate')) fail('check-tray-help: More Help trims a row label');
}

if (!titleBar.includes("activeFlyout.id === 'help' ? ' more-menu-flyout-help' : ''")) {
  fail('check-tray-help: More Help flyout has no width/no-clip modifier');
}
if (!/\(section === 'help' \? 340 : 240\) \* menuScale/.test(titleBar)) {
  fail('check-tray-help: More Help flyout does not grow for the Help section');
}

const appCss = read('src/index.css');
const helpCss = /\.more-menu-flyout-help \.menu-item>span:not\(\.more-menu-shortcut\)\s*\{[^}]*\}/s.exec(appCss)?.[0] ?? '';
if (!/white-space:\s*nowrap/.test(helpCss) || !/overflow:\s*visible/.test(helpCss) || !/text-overflow:\s*clip/.test(helpCss)) {
  fail('check-tray-help: .more-menu-flyout-help labels must stay on one line without trimming');
}
if (/text-overflow:\s*ellipsis/.test(helpCss)) {
  fail('check-tray-help: .more-menu-flyout-help still trims labels with ellipsis');
}

// ── Main process actions and diagnostics ───────────────────────────────
const main = read('electron/main.ts');
if (!/const TRAY_MENU_FLYOUT_WIDTH = 360;/.test(main)) {
  fail('check-tray-help: electron/main.ts tray flyout width must match the 360px CSS');
}
for (const fragment of [
  "case 'help-report-issue':",
  "shell.openExternal('https://github.com/CyberGems/CyberNotes/issues');",
  "case 'help-copy-diagnostics':",
  'clipboard.writeText(buildDiagnosticReport());',
  "shell.openExternal('https://github.com/CyberGems/CyberNotes/blob/main/CHANGELOG.md');",
  'reportIssueLabel: trayText.main.reportIssue',
  'copyDiagnosticsLabel: trayText.about.copyDiagnostics',
  'formatDiagnosticReport(getVersionInfo(), activeLanguage())',
  "ipcMain.handle('app:getVersions', () => getVersionInfo());",
]) {
  if (!main.includes(fragment)) fail(`check-tray-help: electron/main.ts lost ${fragment}`);
}
if (/case 'help-changelog':[\s\S]{0,200}CyberNotes\/releases/.test(main)) {
  fail('check-tray-help: tray changelog still points at releases instead of CHANGELOG.md');
}

requireFragments('shared/diagnostics.ts', [
  'export function formatDiagnosticReport(',
  'export function platformLabel(',
]);
requireFragments('src/utils/diagnostics.ts', [
  "window.cyberNotesAPI.getVersions()",
  'formatDiagnosticReport(versions, language)',
  'navigator.clipboard.writeText',
]);
requireFragments('src/components/AboutModal.tsx', [
  "from '../utils/diagnostics'",
  'copyDiagnosticInfo(language)',
]);
requireFragments('src/App.tsx', ['hasPassword={hasPassword}']);
requireFragments('src/components/MainApp.tsx', ['onOpenPasswordSettings', 'hasPassword={hasPassword}']);

// ── Six shipped languages ──────────────────────────────────────────────
const EXPECTED_LABELS = {
  en: {
    help: 'Help', shortcuts: 'Keyboard shortcuts', docs: 'Online documentation', faq: 'FAQ',
    changelog: 'Changelog', reportIssue: 'Report an issue', copyDiagnostics: 'Copy diagnostic info',
    star: 'Star on GitHub', website: 'Official website', donate: 'Donate',
    pin: 'Keep visible in tray...', updates: 'Check for updates...', about: 'About CyberNotes...',
    setPassword: 'Set password...', changePassword: 'Change password...',
  },
  es: {
    help: 'Ayuda', shortcuts: 'Atajos de teclado', docs: 'Documentación online', faq: 'Preguntas frecuentes',
    changelog: 'Registro de cambios', reportIssue: 'Reportar un problema', copyDiagnostics: 'Copiar info de diagnóstico',
    star: 'Dar una estrella en GitHub', website: 'Sitio web oficial', donate: 'Donar',
    pin: 'Mantener visible en la bandeja...', updates: 'Buscar actualizaciones...', about: 'Acerca de CyberNotes...',
    setPassword: 'Configurar contraseña...', changePassword: 'Cambiar contraseña...',
  },
  de: {
    help: 'Hilfe', shortcuts: 'Tastenkürzel', docs: 'Online-Dokumentation', faq: 'FAQ',
    changelog: 'Änderungsprotokoll', reportIssue: 'Ein Problem melden', copyDiagnostics: 'Diagnoseinformationen kopieren',
    star: 'Auf GitHub mit Stern markieren', website: 'Offizielle Website', donate: 'Spenden',
    pin: 'Im Infobereich sichtbar halten...', updates: 'Nach Updates suchen...', about: 'Über CyberNotes...',
    setPassword: 'Passwort festlegen...', changePassword: 'Passwort ändern...',
  },
  fr: {
    help: 'Aide', shortcuts: 'Raccourcis clavier', docs: 'Documentation en ligne', faq: 'FAQ',
    changelog: 'Journal des modifications', reportIssue: 'Signaler un problème', copyDiagnostics: 'Copier les informations de diagnostic',
    star: 'Mettre une étoile sur GitHub', website: 'Site officiel', donate: 'Faire un don',
    pin: 'Rester visible dans la zone de notification...', updates: 'Rechercher des mises à jour...', about: 'À propos de CyberNotes...',
    setPassword: 'Définir un mot de passe...', changePassword: 'Changer le mot de passe...',
  },
  it: {
    help: 'Aiuto', shortcuts: 'Scorciatoie da tastiera', docs: 'Documentazione online', faq: 'FAQ',
    changelog: 'Registro modifiche', reportIssue: 'Segnala un problema', copyDiagnostics: 'Copia informazioni diagnostiche',
    star: 'Metti una stella su GitHub', website: 'Sito ufficiale', donate: 'Dona',
    pin: "Mantieni visibile nell'area di notifica...", updates: 'Controlla aggiornamenti...', about: 'Informazioni su CyberNotes...',
    setPassword: 'Imposta password...', changePassword: 'Cambia password...',
  },
  pt: {
    help: 'Ajuda', shortcuts: 'Atalhos de teclado', docs: 'Documentação online', faq: 'Perguntas frequentes',
    changelog: 'Registro de alterações', reportIssue: 'Relatar um problema', copyDiagnostics: 'Copiar informações de diagnóstico',
    star: 'Dar star no GitHub', website: 'Site oficial', donate: 'Doar',
    pin: 'Manter visível na bandeja do sistema...', updates: 'Verificar atualizações...', about: 'Sobre o CyberNotes...',
    setPassword: 'Definir senha...', changePassword: 'Alterar senha...',
  },
};

for (const [code, expected] of Object.entries(EXPECTED_LABELS)) {
  const catalog = JSON.parse(read(`src/locales/${code}.json`));
  const checks = [
    ['titleBar.help', expected.help],
    ['main.help', expected.help],
    ['shortcuts.title', expected.shortcuts],
    ['titleBar.onlineDocumentation', expected.docs],
    ['main.onlineDocumentation', expected.docs],
    ['titleBar.frequentlyAskedQuestions', expected.faq],
    ['main.faq', expected.faq],
    ['titleBar.changelog', expected.changelog],
    ['main.changelog', expected.changelog],
    ['main.reportIssue', expected.reportIssue],
    ['about.copyDiagnostics', expected.copyDiagnostics],
    ['titleBar.starOnGitHub', expected.star],
    ['titleBar.website', expected.website],
    ['main.website', expected.website],
    ['titleBar.donate', expected.donate],
    ['main.donate', expected.donate],
    ['titleBar.keepVisibleInSystemTray', expected.pin],
    ['main.keepVisibleInTray', expected.pin],
    ['main.checkForUpdates', expected.updates],
    ['main.aboutCyberNotes', expected.about],
    ['main.setPassword', expected.setPassword],
    ['main.changePassword', expected.changePassword],
  ];
  for (const [key, want] of checks) {
    const value = key.split('.').reduce((current, segment) => current?.[segment], catalog);
    if (value !== want) {
      fail(`check-tray-help: ${code}.json ${key} is ${JSON.stringify(value)}, expected ${JSON.stringify(want)}`);
    }
  }
}

if (problems.length > 0) {
  console.error('::error::check-tray-help: the Help submenu standard drifted');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log('check-tray-help: tray and More Help match the suite standard in six languages, without clipping');
