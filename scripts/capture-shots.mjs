import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { _electron as electron } from '@playwright/test';
import sharp from 'sharp';

const ROOT = fs.realpathSync(path.resolve(import.meta.dirname, '..'));
const SUPPORTED_LANGS = ['en', 'es', 'de', 'fr', 'it', 'pt'];
const LANG_LABELS = {
  en: 'English',
  es: 'Español',
  de: 'Deutsch',
  fr: 'Français',
  it: 'Italiano',
  pt: 'Português (Brasil)',
};

const MAIN_BOUNDS = { width: 1520, height: 814 };
const SETTINGS_BOUNDS = { width: 1360, height: 760 };
const ENCRYPTION_BOUNDS = { width: 1040, height: 720 };
const STICKY_BOUNDS = { width: 570, height: 320 };
const ALL_VIEWS = [
  'main',
  'main-light',
  'settings',
  'appearance',
  'sidebar-collapsed',
  'emoji-panel',
  'video-note',
  'floating-note',
  'lock-screen',
  'encryption',
];

function parseArgs(argv) {
  const opts = {
    out: 'test-results/shots',
    langs: ['en', 'es'],
    views: null,
    skipBuild: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (arg === '--skip-build') opts.skipBuild = true;
    else if (arg === '--langs' && argv[i + 1]) {
      opts.langs = argv[++i]
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => SUPPORTED_LANGS.includes(s));
    } else if (arg === '--views' && argv[i + 1]) {
      opts.views = argv[++i]
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => ALL_VIEWS.includes(s));
      if (!opts.views.length) {
        throw new Error(`No valid views specified. Supported: ${ALL_VIEWS.join(', ')}`);
      }
    }
  }
  if (!opts.langs.length) {
    throw new Error(`No valid languages specified. Supported: ${SUPPORTED_LANGS.join(', ')}`);
  }
  return opts;
}

function buildApp() {
  console.log('Building CyberNotes (npm run build)...');
  execFileSync('cmd.exe', ['/c', 'npm run build'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
}

async function waitForMainWindow(app) {
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  return page;
}

async function configureMainBounds(app, width, height) {
  await app.evaluate(
    ({ BrowserWindow }, dims) => {
      const win = BrowserWindow.getAllWindows().find(
        (w) => !w.isDestroyed() && !w.webContents.getURL().includes('sticky='),
      );
      if (!win) return;
      win.setSize(dims.width, dims.height);
      win.center();
      win.show();
    },
    { width, height },
  );
}

async function capture(page, outDir, filename, meta, manifest) {
  const target = path.join(outDir, filename);
  await page.waitForTimeout(300);
  await page.screenshot({ path: target });
  const stat = fs.statSync(target);
  manifest.push({ file: filename, ...meta, bytes: stat.size });
  console.log(`Captured ${filename} (${Math.round(stat.size / 1024)} KB)`);
}

/**
 * Refuses to publish pixels whose content does not match the running app
 * (SUITE-CAPTURES "Verify before saving"). `check` runs in the renderer and
 * returns { ok, why }.
 */
async function assertScene(page, check, what, args = []) {
  const result = await page.evaluate(check, ...args);
  if (!result?.ok) throw new Error(`Capture assertion failed: ${result?.why || what}.`);
}

function buildSeedData(lang) {
  const isEs = lang === 'es';
  const now = Date.now();
  const isoMinsAgo = (m) => new Date(now - m * 60_000).toISOString();

  const folders = [
    {
      id: 'folder-studio',
      name: 'CyberGems Studio',
      icon: 'layers',
      color: '#0891b2',
      sort_order: 1,
      created_at: isoMinsAgo(300),
    },
    {
      id: 'folder-work',
      name: isEs ? 'Trabajo' : 'Work',
      icon: 'briefcase',
      color: '#3b82f6',
      sort_order: 2,
      created_at: isoMinsAgo(290),
    },
    {
      id: 'folder-design',
      name: isEs ? 'Diseño' : 'Design',
      icon: 'palette',
      color: '#10b981',
      sort_order: 3,
      created_at: isoMinsAgo(280),
    },
    {
      id: 'folder-code',
      name: isEs ? 'Código' : 'Code',
      icon: 'code',
      color: '#7c3aed',
      sort_order: 4,
      created_at: isoMinsAgo(270),
    },
    {
      id: 'folder-research',
      name: isEs ? 'Investigación' : 'Research',
      icon: 'book',
      color: '#f59e0b',
      sort_order: 5,
      created_at: isoMinsAgo(260),
    },
    {
      id: 'folder-ideas',
      name: 'Ideas',
      icon: 'lightbulb',
      color: '#ec4899',
      sort_order: 6,
      created_at: isoMinsAgo(250),
    },
  ];

  const releaseHtml = isEs
    ? `<h2>🚀 Plan de lanzamiento</h2>
<p><span style="font-size: 13px">Resumen operativo de <strong>CyberGems Studio</strong> para preparar la siguiente actualización con <mark>copia local verificada</mark>, contraste validado y atajos listos.</span></p>
<h3>Hitos principales</h3>
<ul>
  <li><span style="font-size: 13px"><strong>Editor y formato:</strong> verificar barras, tablas, listas y código en temas oscuro, gris y claro.</span></li>
  <li><span style="font-size: 13px"><strong>Notas flotantes:</strong> confirmar colores, opacidad y posición por monitor.</span></li>
  <li><span style="font-size: 13px"><strong>Localización:</strong> revisar los seis idiomas antes de publicar el instalador.</span></li>
  <li><span style="font-size: 13px"><strong>Respaldo JSON:</strong> probar exportación limpia y restauración sin conexión.</span></li>
</ul>
<h3>Configuración de respaldo local</h3>
<pre><code>{
  "storage": "local-sqlite",
  "backupHours": 12,
  "keepSnapshots": 5,
  "includeImages": true
}</code></pre>
<blockquote><p><span style="font-size: 13px">Todo el historial y los ajustes permanecen en el equipo del usuario, sin cuenta ni telemetría.</span></p></blockquote>`
    : `<h2>🚀 Release Plan</h2>
<p><span style="font-size: 13px">Operational checklist for <strong>CyberGems Studio</strong> covering the next desktop release with <mark>verified local backups</mark>, contrast checks, and shortcut review.</span></p>
<h3>Key milestones</h3>
<ul>
  <li><span style="font-size: 13px"><strong>Editor &amp; formatting:</strong> verify toolbars, tables, lists, and code blocks across dark, gray, and light themes.</span></li>
  <li><span style="font-size: 13px"><strong>Floating notes:</strong> confirm sticky colors, opacity, and saved bounds across monitors.</span></li>
  <li><span style="font-size: 13px"><strong>Localization:</strong> review all six languages before shipping the installer.</span></li>
  <li><span style="font-size: 13px"><strong>JSON backups:</strong> test a clean export and verify offline restore with images.</span></li>
</ul>
<h3>Local backup configuration</h3>
<pre><code>{
  "storage": "local-sqlite",
  "backupHours": 12,
  "keepSnapshots": 5,
  "includeImages": true
}</code></pre>
<blockquote><p><span style="font-size: 13px">All notes and preferences remain on the user's PC, with no account or telemetry.</span></p></blockquote>`;

  const notes = [
    {
      id: 'release-plan',
      folder_id: 'folder-studio',
      title: isEs ? '🚀 Plan' : '🚀 Release',
      content: releaseHtml,
      preview: isEs
        ? 'Resumen operativo de CyberGems Studio para preparar la siguiente actualización con copia local verificada.'
        : 'Operational checklist for CyberGems Studio covering the next desktop release with verified local backups.',
      thumb: '',
      pinned: true,
      created_at: isoMinsAgo(180),
      updated_at: isoMinsAgo(3),
    },
    {
      id: 'design-tokens',
      folder_id: 'folder-design',
      title: isEs ? '🎨 Tokens de color y temas' : '🎨 Color & Theme Tokens',
      content: isEs
        ? '<h1>Tokens de interfaz</h1><p>Base visual común para los tres temas: <strong>CyberNotes oscuro</strong>, <strong>Gris sobrio</strong> y <strong>Claro cálido</strong>.</p><ul><li>Acento principal con contraste AA sobre paneles y botones.</li><li>Fondos claros cálidos en lugar de blanco puro.</li><li>Once colores de acento independientes del tema.</li></ul>'
        : '<h1>Interface tokens</h1><p>Shared palette structure for all three themes: <strong>CyberNotes dark</strong>, <strong>Sober gray</strong>, and <strong>Warm light</strong>.</p><ul><li>Primary accent tuned for AA contrast on panels and buttons.</li><li>Warm off-white light surfaces instead of pure white.</li><li>Eleven independent accent colors across every theme.</li></ul>',
      preview: isEs
        ? 'Base visual común para los tres temas: CyberNotes oscuro, Gris sobrio y Claro cálido.'
        : 'Shared palette structure for CyberNotes dark, Sober gray, and Warm light.',
      thumb: '',
      pinned: true,
      created_at: isoMinsAgo(210),
      updated_at: isoMinsAgo(14),
    },
    {
      id: 'daily-shortcuts',
      folder_id: 'folder-work',
      title: isEs ? '⌨️ Atajos de trabajo diario' : '⌨️ Daily Shortcuts',
      content: isEs
        ? '<h1>Atajos clave</h1><ul><li><code>Alt+Shift+N</code> mostrar u ocultar ventana principal.</li><li><code>Alt+Shift+F</code> abrir nota flotante rápida.</li><li><code>Ctrl+F</code> buscar en títulos y contenido.</li><li><code>Ctrl+/</code> abrir hoja de atajos.</li></ul>'
        : '<h1>Key shortcuts</h1><ul><li><code>Alt+Shift+N</code> toggle main window.</li><li><code>Alt+Shift+F</code> open quick floating note.</li><li><code>Ctrl+F</code> search titles and note content.</li><li><code>Ctrl+/</code> open keyboard shortcuts sheet.</li></ul>',
      preview: isEs
        ? 'Alt+Shift+N ventana principal, Alt+Shift+F nota flotante rápida y Ctrl+F búsqueda.'
        : 'Alt+Shift+N main window, Alt+Shift+F quick floating note, and Ctrl+F search.',
      thumb: '',
      pinned: false,
      created_at: isoMinsAgo(195),
      updated_at: isoMinsAgo(22),
    },
    {
      id: 'code-snippets',
      folder_id: 'folder-code',
      title: isEs ? '💻 Comandos de compilación' : '💻 Build Commands',
      content: isEs
        ? '<h1>Scripts frecuentes</h1><pre><code>npm run lint\nnpm run i18n:check\nnpm test\nnpm run build</code></pre>'
        : '<h1>Common scripts</h1><pre><code>npm run lint\nnpm run i18n:check\nnpm test\nnpm run build</code></pre>',
      preview: 'npm run lint, npm run i18n:check, npm test, npm run build',
      thumb: '',
      pinned: false,
      created_at: isoMinsAgo(230),
      updated_at: isoMinsAgo(40),
    },
    {
      id: 'research-a11y',
      folder_id: 'folder-research',
      title: isEs ? '🔎 Revisión de accesibilidad' : '🔎 Accessibility Notes',
      content: isEs
        ? '<h1>Foco y teclado</h1><ul><li>Anillos de foco visibles en modales y pestañas.</li><li>Soporte para movimiento reducido en transiciones.</li><li>Menús contextuales propios en todos los campos de texto.</li></ul>'
        : '<h1>Focus and keyboard</h1><ul><li>Visible focus rings across modals and tabs.</li><li>Reduced-motion support for UI transitions.</li><li>Custom styled context menus on every editable field.</li></ul>',
      preview: isEs
        ? 'Anillos de foco visibles, movimiento reducido y menús contextuales propios.'
        : 'Visible focus rings, reduced motion, and custom context menus.',
      thumb: '',
      pinned: false,
      created_at: isoMinsAgo(240),
      updated_at: isoMinsAgo(55),
    },
    {
      id: 'ideas-roadmap',
      folder_id: 'folder-ideas',
      title: isEs ? '💡 Ideas para próxima iteración' : '💡 Next Iteration Ideas',
      content: isEs
        ? '<h1>Exploración</h1><ul><li>Plantillas reutilizables para actas y listas semanales.</li><li>Mejoras en la vista previa de exportación a PDF.</li><li>Filtros combinados por carpeta y favoritos.</li></ul>'
        : '<h1>Exploration</h1><ul><li>Reusable templates for meeting notes and weekly lists.</li><li>Refined PDF export preview layout.</li><li>Combined folder and favorites filtering.</li></ul>',
      preview: isEs
        ? 'Plantillas reutilizables, vista previa de PDF y filtros combinados.'
        : 'Reusable templates, PDF preview layout, and combined filters.',
      thumb: '',
      pinned: false,
      created_at: isoMinsAgo(250),
      updated_at: isoMinsAgo(72),
    },
    // ── Four real floating sticky notes ──
    {
      id: 'sticky-release',
      folder_id: 'folder-studio',
      title: isEs ? 'CyberGems · Checklist' : 'CyberGems · Checklist',
      content: isEs
        ? '<h3>Lista previa al release</h3><ul><li><strong>Temas:</strong> validar contraste oscuro, gris y claro</li><li><strong>Notas flotantes:</strong> fijar referencia visible sobre el editor</li><li><strong>Copia JSON:</strong> probar restauración limpia sin red</li></ul>'
        : '<h3>Pre-release checklist</h3><ul><li><strong>Themes:</strong> verify dark, gray, and light contrast</li><li><strong>Floating notes:</strong> pin reference above the editor</li><li><strong>JSON backup:</strong> verify clean offline restore</li></ul>',
      preview: isEs
        ? 'Lista previa al release: temas, notas flotantes y copia JSON sin red.'
        : 'Pre-release checklist: themes, floating notes, and offline JSON backup.',
      thumb: '',
      pinned: false,
      created_at: isoMinsAgo(90),
      updated_at: isoMinsAgo(10),
    },
    {
      id: 'sticky-shortcuts',
      folder_id: 'folder-work',
      title: isEs ? 'Atajos esenciales' : 'Essential Shortcuts',
      content: isEs
        ? '<p>Acciones rápidas siempre a mano:</p><ul><li><code>Alt+Shift+N</code> abrir ventana principal</li><li><code>Alt+Shift+F</code> lanzar nota flotante rápida</li><li><code>Shift+F3</code> alternar mayúsculas / minúsculas</li></ul>'
        : '<p>Quick actions always in reach:</p><ul><li><code>Alt+Shift+N</code> open main window</li><li><code>Alt+Shift+F</code> launch quick floating note</li><li><code>Shift+F3</code> cycle text case</li></ul>',
      preview: isEs
        ? 'Alt+Shift+N ventana principal, Alt+Shift+F nota flotante y Shift+F3.'
        : 'Alt+Shift+N main window, Alt+Shift+F floating note, and Shift+F3.',
      thumb: '',
      pinned: false,
      created_at: isoMinsAgo(95),
      updated_at: isoMinsAgo(12),
    },
    {
      id: 'sticky-backup',
      folder_id: 'folder-code',
      title: isEs ? 'Configuración de respaldo' : 'Backup Configuration',
      content: isEs
        ? '<pre><code>{\n  "storage": "local-sqlite",\n  "backupHours": 12,\n  "keepSnapshots": 5\n}</code></pre><p><em>100 % local, sin nube ni cuentas.</em></p>'
        : '<pre><code>{\n  "storage": "local-sqlite",\n  "backupHours": 12,\n  "keepSnapshots": 5\n}</code></pre><p><em>100% local, no cloud or accounts.</em></p>',
      preview: '"storage": "local-sqlite", "backupHours": 12, "keepSnapshots": 5',
      thumb: '',
      pinned: false,
      created_at: isoMinsAgo(100),
      updated_at: isoMinsAgo(15),
    },
    {
      id: 'sticky-design',
      folder_id: 'folder-design',
      title: isEs ? 'Notas de arquitectura' : 'Architecture Notes',
      content: isEs
        ? '<blockquote><p>Mantener las notas siempre a la vista sin robar el foco ni llenar la barra de tareas.</p></blockquote><ul><li>11 colores de acento independientes</li><li>Transparencia ajustable por ventana</li></ul>'
        : '<blockquote><p>Keep notes visible above any app without stealing focus or cluttering the taskbar.</p></blockquote><ul><li>11 independent accent colors</li><li>Adjustable per-window opacity</li></ul>',
      preview: isEs
        ? 'Notas siempre visibles con 11 colores de acento y opacidad ajustable.'
        : 'Always-on-top notes with 11 accent colors and adjustable opacity.',
      thumb: '',
      pinned: false,
      created_at: isoMinsAgo(105),
      updated_at: isoMinsAgo(18),
    },
  ];

  const stickies = [
    { id: 'sticky-release', color: 'neon-cyan', x: 10, y: 10 },
    { id: 'sticky-shortcuts', color: 'cyber-yellow', x: 636, y: 36 },
    { id: 'sticky-backup', color: 'midnight-purple', x: 38, y: 364 },
    { id: 'sticky-design', color: 'matrix-green', x: 664, y: 382 },
  ];

  return { folders, notes, stickies };
}

/**
 * Refuses to publish the Settings General capture unless the drawer is open on
 * the General tab, in the requested language, with its real title, search
 * field, language choice and general cards visible (SUITE-CAPTURES "Verify
 * before saving").
 */
async function assertSettingsGeneralScene(page, lang, locale) {
  const state = await page.evaluate(() => {
    const panel = document.querySelector('.settings-panel[role="dialog"]');
    if (!panel) return { ok: false, why: 'the settings panel is not open' };
    const active = panel.querySelector('.settings-nav-btn.active');
    const select = panel.querySelector('.settings-general-card .cfg-select-trigger');
    const search = panel.querySelector('.settings-search input');
    const rect = panel.getBoundingClientRect();
    return {
      ok: true,
      ariaLabel: panel.getAttribute('aria-label') || '',
      header: panel.querySelector('.settings-header-title')?.textContent?.trim() || '',
      activeLabel: active?.textContent?.trim() || '',
      activeCurrent: active?.getAttribute('aria-current') || '',
      title: panel.querySelector('.settings-tab-title')?.textContent?.trim() || '',
      description: panel.querySelector('.settings-tab-description')?.textContent?.trim() || '',
      searchPlaceholder: search?.getAttribute('placeholder') || '',
      searchValue: search?.value || '',
      selectedLanguage: select?.querySelector('.cfg-select-label-text')?.textContent?.trim() || '',
      selectAriaLabel: select?.getAttribute('aria-label') || '',
      selectExpanded: select?.getAttribute('aria-expanded') || '',
      greetingPlaceholder: panel.querySelector('.settings-row-input')?.getAttribute('placeholder') || '',
      navCount: panel.querySelectorAll('.settings-nav-btn').length,
      cards: panel.querySelectorAll('.settings-general-card').length,
      panelWidth: rect.width,
      panelLeft: rect.left,
      viewportWidth: window.innerWidth,
      overlay: !!document.querySelector('.onboarding-overlay'),
      tooltips: document.querySelectorAll('[role="tooltip"]').length,
      openMenu: !!document.querySelector('.cfg-select-menu'),
      savedPill: panel.querySelector('.config-autosave-pill')?.textContent?.trim() || '',
      version: panel.querySelector('.config-brand-version')?.textContent?.trim() || '',
    };
  });
  if (!state.ok) throw new Error(`Capture assertion failed: ${state.why}.`);
  const problems = [];
  const labels = {
    title: locale.settings.settings,
    general: locale.settings.tabs.general,
    description: locale.settings.tabGeneralDescription,
    search: locale.settings.searchSettings,
    language: locale.settings.languageSelect,
    greeting: locale.settings.yourName,
  };
  if (state.ariaLabel !== labels.title) problems.push(`dialog label ${JSON.stringify(state.ariaLabel)}`);
  if (state.header !== labels.title) problems.push(`header ${JSON.stringify(state.header)}`);
  if (state.activeLabel !== labels.general || state.activeCurrent !== 'page') {
    problems.push(`active tab ${JSON.stringify(state.activeLabel)}/${JSON.stringify(state.activeCurrent)}`);
  }
  if (state.title !== labels.general) problems.push(`page title ${JSON.stringify(state.title)}`);
  if (state.description !== labels.description) problems.push(`page description ${JSON.stringify(state.description)}`);
  if (state.searchPlaceholder !== labels.search) problems.push(`search placeholder ${JSON.stringify(state.searchPlaceholder)}`);
  if (state.searchValue !== '') problems.push(`search value ${JSON.stringify(state.searchValue)}`);
  if (state.selectedLanguage !== LANG_LABELS[lang]) problems.push(`selected language ${JSON.stringify(state.selectedLanguage)}`);
  if (state.selectAriaLabel !== `${labels.language}: ${LANG_LABELS[lang]}`) {
    problems.push(`language aria label ${JSON.stringify(state.selectAriaLabel)}`);
  }
  if (state.selectExpanded !== 'false') problems.push(`language menu expanded ${JSON.stringify(state.selectExpanded)}`);
  if (state.greetingPlaceholder !== labels.greeting) problems.push(`greeting placeholder ${JSON.stringify(state.greetingPlaceholder)}`);
  if (state.navCount !== 7) problems.push(`${state.navCount} settings tabs instead of 7`);
  if (state.cards < 4) problems.push(`${state.cards} General cards instead of at least 4`);
  if (!(state.panelWidth >= 600) || !(state.panelLeft > 0) || state.panelLeft + state.panelWidth > state.viewportWidth + 1) {
    problems.push(`panel geometry ${state.panelLeft}+${state.panelWidth}/${state.viewportWidth}`);
  }
  if (state.overlay) problems.push('the onboarding overlay is still visible');
  if (state.tooltips > 0) problems.push(`${state.tooltips} tooltips are open`);
  if (state.openMenu) problems.push('a select menu is open');
  if (state.savedPill !== '') problems.push(`saved pill is not empty: ${JSON.stringify(state.savedPill)}`);
  if (!state.version) problems.push('the settings footer has no version');
  if (problems.length) throw new Error(`Capture assertion failed: ${problems.join('; ')}.`);
}

async function seedRichWorkspace(page, lang) {
  const seed = buildSeedData(lang);
  await page.evaluate(
    async ({ seedData, language }) => {
      const api = window.cyberNotesAPI;
      // Remove default onboarding notes and folders so the gallery stays crisp.
      const existingNotes = await api.getAllNotes();
      for (const n of existingNotes || []) {
        await api.deleteNote(n.id);
        await api.purgeNote(n.id);
      }
      const existingFolders = await api.getFolders();
      for (const f of existingFolders || []) {
        await api.deleteFolder(f.id);
      }
      for (const folder of seedData.folders) {
        await api.createFolder(folder);
      }
      for (const note of seedData.notes) {
        await api.saveNote(note);
      }
      for (const sticky of seedData.stickies) {
        await api.saveStickyConfig(sticky.id, {
          color: sticky.color,
          opacity: 1.0,
          pinned_top: true,
          zoom: 100,
        });
      }
      await api.setSetting('language', language);
      await api.setSetting('theme', 'cyber-dark');
      await api.setSetting('editor_font', 'inter');
      await api.setSetting('auto_check_updates', 'false');
      await api.setSetting('remember_last_note', 'true');
      await api.setSetting('note_list_group_by_date', 'false');
      await api.setSetting('open_note_ids', 'release-plan,design-tokens,daily-shortcuts');
      await api.setSetting('last_note_id', 'release-plan');
    },
    { seedData: seed, language: lang },
  );

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.titlebar-btn').first().waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('.ProseMirror h2').first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(500);
  return seed;
}

async function renderVideoThumbBuffer(lang) {
  const isEs = lang === 'es';
  const copy = isEs
    ? {
        badge: 'CYBERGEMS STUDIO · TOUR',
        title: 'Flujo de notas en escritorio',
        sub: 'Editor enriquecido, carpetas a color y notas flotantes locales',
        c1: '00:18 · Carpetas y pestañas',
        c2: '01:05 · Bloques de código',
        c3: '02:14 · Notas flotantes',
        dur: '03:42',
      }
    : {
        badge: 'CYBERGEMS STUDIO · TOUR',
        title: 'Desktop Note Workflow',
        sub: 'Rich editor, colorful folders, and always-on-top local stickies',
        c1: '00:18 · Folders &amp; tabs',
        c2: '01:05 · Code blocks',
        c3: '02:14 · Floating stickies',
        dur: '03:42',
      };

  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#071324" />
        <stop offset="55%" stop-color="#0d2238" />
        <stop offset="100%" stop-color="#19163a" />
      </linearGradient>
      <radialGradient id="glow1" cx="25%" cy="20%" r="55%">
        <stop offset="0%" stop-color="#00d4ff" stop-opacity="0.28" />
        <stop offset="100%" stop-color="#00d4ff" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="glow2" cx="80%" cy="75%" r="50%">
        <stop offset="0%" stop-color="#7c3aed" stop-opacity="0.32" />
        <stop offset="100%" stop-color="#7c3aed" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="bar" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#00d4ff" />
        <stop offset="100%" stop-color="#7c3aed" />
      </linearGradient>
    </defs>
    <rect width="960" height="540" fill="url(#bg)" />
    <rect width="960" height="540" fill="url(#glow1)" />
    <rect width="960" height="540" fill="url(#glow2)" />
    <rect x="36" y="34" width="248" height="34" rx="17" fill="#0d2c40" stroke="#22d3ee" stroke-opacity="0.45" />
    <text x="58" y="56" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="13" font-weight="700" letter-spacing="1.2" fill="#67e8f9">${copy.badge}</text>
    <text x="48" y="138" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="44" font-weight="700" fill="#f8fafc">${copy.title}</text>
    <text x="48" y="178" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="20" fill="#94a3b8">${copy.sub}</text>
    <rect x="48" y="392" width="240" height="44" rx="12" fill="#0f172a" fill-opacity="0.82" stroke="#334155" />
    <text x="68" y="420" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="14" font-weight="600" fill="#cbd5e1">${copy.c1}</text>
    <rect x="304" y="392" width="228" height="44" rx="12" fill="#0f172a" fill-opacity="0.82" stroke="#334155" />
    <text x="324" y="420" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="14" font-weight="600" fill="#cbd5e1">${copy.c2}</text>
    <rect x="548" y="392" width="228" height="44" rx="12" fill="#0f172a" fill-opacity="0.82" stroke="#334155" />
    <text x="568" y="420" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="14" font-weight="600" fill="#cbd5e1">${copy.c3}</text>
    <rect x="48" y="482" width="800" height="6" rx="3" fill="#334155" fill-opacity="0.8" />
    <rect x="48" y="482" width="320" height="6" rx="3" fill="url(#bar)" />
    <circle cx="368" cy="485" r="8" fill="#67e8f9" />
    <text x="866" y="490" font-family="Consolas, monospace" font-size="14" font-weight="700" fill="#cbd5e1">${copy.dur}</text>
  </svg>`;

  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}

async function captureVideoNoteView(page, lang, outDir, manifest) {
  const isEs = lang === 'es';
  const thumbBuf = await renderVideoThumbBuffer(lang);
  const thumbBytes = Array.from(thumbBuf);
  const noteTitle = '🎬 Demo';
  const now = new Date().toISOString();

  await page.evaluate(
    async ({ bytes, title, es, ts }) => {
      const api = window.cyberNotesAPI;
      const thumbUrl = await api.saveImageBinary(new Uint8Array(bytes), 'image/png');
      if (!thumbUrl) throw new Error('saveImageBinary returned null for video thumbnail');
      const content = es
        ? `<h2>🎬 Recorrido de escritorio</h2>
<p><span style="font-size: 13px">Los videos se incrustan como tarjetas locales respetuosas con la privacidad: el reproductor solo se carga al pulsar reproducir.</span></p>
<div data-video-embed="" data-provider="youtube" data-video-src="https://www.youtube.com/embed/dQw4w9WgXcQ" data-video-href="https://cybergems.org" data-video-thumb="${thumbUrl}"></div>
<ul>
  <li><span style="font-size: 13px"><strong>00:18</strong> Organización con carpetas a color y pestañas múltiples</span></li>
  <li><span style="font-size: 13px"><strong>01:05</strong> Bloques de código copiables y búsqueda instantánea</span></li>
</ul>`
        : `<h2>🎬 Desktop Tour</h2>
<p><span style="font-size: 13px">Videos embed as privacy-friendly local preview cards that only load the external player when you click play.</span></p>
<div data-video-embed="" data-provider="youtube" data-video-src="https://www.youtube.com/embed/dQw4w9WgXcQ" data-video-href="https://cybergems.org" data-video-thumb="${thumbUrl}"></div>
<ul>
  <li><span style="font-size: 13px"><strong>00:18</strong> Organize drafts with colorful folders and multiple tabs</span></li>
  <li><span style="font-size: 13px"><strong>01:05</strong> Copyable code blocks and instant full-text search</span></li>
</ul>`;
      await api.saveNote({
        id: 'video-tour',
        folder_id: 'folder-studio',
        title,
        content,
        preview: es
          ? 'Recorrido de escritorio con video incrustado y notas por capítulo.'
          : 'Desktop tour with an embedded video card and chapter notes.',
        thumb: thumbUrl,
        pinned: false,
        created_at: ts,
        updated_at: ts,
      });
      await api.setSetting('open_note_ids', 'release-plan,video-tour,design-tokens');
      await api.setSetting('last_note_id', 'video-tour');
    },
    { bytes: thumbBytes, title: noteTitle, es: isEs, ts: now },
  );

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.titlebar-btn').first().waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('.video-embed-frame').first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForFunction(
    () => {
      const img = document.querySelector('.video-embed-thumb');
      return !!img && img.complete && img.naturalWidth > 0;
    },
    undefined,
    { timeout: 15000 },
  );
  await page.mouse.move(12, 12);
  await page.waitForTimeout(400);

  await assertScene(page, () => {
    const frame = document.querySelector('.video-embed-frame');
    const play = document.querySelector('.video-embed-play');
    const thumb = document.querySelector('.video-embed-thumb');
    const tooltips = document.querySelectorAll('[role="tooltip"]').length;
    if (!frame || !play) return { ok: false, why: 'video embed frame or play control missing' };
    if (!thumb || !thumb.complete || thumb.naturalWidth <= 0) {
      return { ok: false, why: 'video embed thumbnail failed to decode' };
    }
    if (/ori[oó]n/i.test(document.body.innerText || '')) {
      return { ok: false, why: 'video note contains retired Orion text' };
    }
    const titleInput = document.querySelector('.title-input');
    if (titleInput && titleInput.scrollWidth > titleInput.clientWidth + 2) {
      return {
        ok: false,
        why: `video note title overflows horizontally (${titleInput.scrollWidth} > ${titleInput.clientWidth})`,
      };
    }
    if (tooltips > 0) return { ok: false, why: `${tooltips} tooltips are open` };
    return { ok: true };
  }, `video note (${lang})`);

  await capture(page, outDir, `video-note-${lang}.png`, { lang, theme: 'cyber-dark', view: 'video-note' }, manifest);

  // Return to release-plan tab for subsequent views.
  const releaseTab = page.locator('.editor-tab', { hasText: /Release|Plan/i }).first();
  if (await releaseTab.count()) {
    await releaseTab.click();
    await page.locator('.ProseMirror h2').first().waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(300);
  }
}

async function captureSidebarCollapsedView(page, lang, outDir, manifest) {
  await page.keyboard.press('Alt+i');
  await page.waitForTimeout(450);
  await page.mouse.move(12, 12);
  await page.waitForTimeout(300);

  await assertScene(page, () => {
    const railBtns = document.querySelectorAll('.sidebar-rail-btn');
    const aside = document.querySelector('aside, .sidebar');
    const width = aside ? aside.getBoundingClientRect().width : railBtns[0]?.parentElement?.getBoundingClientRect().width || 0;
    const tooltips = document.querySelectorAll('[role="tooltip"]').length;
    if (railBtns.length < 6) {
      return { ok: false, why: `expected >= 6 collapsed sidebar rail buttons, found ${railBtns.length}` };
    }
    if (width > 90) {
      return { ok: false, why: `sidebar did not collapse (width=${Math.round(width)}px)` };
    }
    const titleInput = document.querySelector('.title-input');
    if (titleInput && titleInput.scrollWidth > titleInput.clientWidth + 2) {
      return {
        ok: false,
        why: `video note title overflows horizontally (${titleInput.scrollWidth} > ${titleInput.clientWidth})`,
      };
    }
    if (tooltips > 0) return { ok: false, why: `${tooltips} tooltips are open` };
    return { ok: true };
  }, `collapsed sidebar (${lang})`);

  await capture(page, outDir, `sidebar-collapsed-${lang}.png`, { lang, theme: 'cyber-dark', view: 'sidebar-collapsed' }, manifest);

  // Re-expand sidebar for subsequent captures.
  await page.keyboard.press('Alt+i');
  await page.waitForTimeout(400);
}

async function captureEmojiPanelView(page, lang, outDir, manifest) {
  const clicked = await page.evaluate(() => {
    const btn = document.querySelector('.formatting-toolbar svg.lucide-smile')?.closest('button');
    if (!btn) return false;
    btn.click();
    return true;
  });
  if (!clicked) {
    await page.keyboard.press('Alt+e');
  }
  const modal = page.locator('.emoji-picker-modal[role="dialog"]');
  await modal.waitFor({ state: 'visible', timeout: 10000 });
  // Wait for async emoji compatibility scan to finish before asserting the grid.
  await page.waitForFunction(
    () => !document.querySelector('.emoji-picker-compatibility'),
    undefined,
    { timeout: 25000 },
  );
  const initialCount = await page.evaluate(
    () => document.querySelectorAll('.emoji-picker-grid button[data-emoji-index]').length,
  );
  if (initialCount < 10) {
    // If default tab is empty (e.g. Recent on a fresh profile), switch to Smileys.
    const tabs = modal.locator('.character-map-categories [role="tab"]');
    const tabCount = await tabs.count();
    if (tabCount > 2) await tabs.nth(2).click();
  }
  await page.waitForFunction(
    () => document.querySelectorAll('.emoji-picker-grid button[data-emoji-index]').length >= 10,
    undefined,
    { timeout: 15000 },
  );
  await page.mouse.move(12, 12);
  await page.waitForTimeout(350);

  await assertScene(page, () => {
    const dialog = document.querySelector('.emoji-picker-modal[role="dialog"]');
    if (!dialog) return { ok: false, why: 'emoji picker modal is not open' };
    const tabs = dialog.querySelectorAll('.character-map-categories [role="tab"]').length;
    const gridItems = dialog.querySelectorAll('.emoji-picker-grid button[data-emoji-index]').length;
    const tooltips = document.querySelectorAll('[role="tooltip"]').length;
    if (tabs < 6) return { ok: false, why: `expected >= 6 emoji categories, found ${tabs}` };
    if (gridItems < 10) return { ok: false, why: `expected populated emoji grid, found ${gridItems} items` };
    const titleInput = document.querySelector('.title-input');
    if (titleInput && titleInput.scrollWidth > titleInput.clientWidth + 2) {
      return {
        ok: false,
        why: `video note title overflows horizontally (${titleInput.scrollWidth} > ${titleInput.clientWidth})`,
      };
    }
    if (tooltips > 0) return { ok: false, why: `${tooltips} tooltips are open` };
    return { ok: true };
  }, `emoji panel (${lang})`);

  await capture(page, outDir, `emoji-panel-${lang}.png`, { lang, theme: 'cyber-dark', view: 'emoji-panel' }, manifest);

  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden', timeout: 5000 });
}

async function captureLockScreenView(page, lang, outDir, manifest) {
  await page.evaluate(async () => {
    const api = window.cyberNotesAPI;
    await api.setSetting('auth_method', 'password');
    await api.setPassword('CyberNotes2026!', 'password');
    await api.setSessionLocked(true);
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.lock-screen-card').waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('.lock-screen-submit').waitFor({ state: 'visible', timeout: 15000 });
  await page.mouse.move(12, 12);
  await page.waitForTimeout(450);

  await assertScene(page, () => {
    const card = document.querySelector('.lock-screen-card');
    const pw = document.querySelector('.lock-screen-card input[type="password"]');
    const submit = document.querySelector('.lock-screen-submit');
    const tooltips = document.querySelectorAll('[role="tooltip"]').length;
    if (!card || !pw || !submit) {
      return { ok: false, why: 'lock screen card, password input, or submit button missing' };
    }
    const titleInput = document.querySelector('.title-input');
    if (titleInput && titleInput.scrollWidth > titleInput.clientWidth + 2) {
      return {
        ok: false,
        why: `video note title overflows horizontally (${titleInput.scrollWidth} > ${titleInput.clientWidth})`,
      };
    }
    if (tooltips > 0) return { ok: false, why: `${tooltips} tooltips are open` };
    return { ok: true };
  }, `lock screen (${lang})`);

  await capture(page, outDir, `lock-screen-${lang}.png`, { lang, theme: 'cyber-dark', view: 'lock-screen' }, manifest);
}

async function captureMainView(page, lang, theme, outDir, manifest, expectedRects = null) {
  await page.mouse.move(12, 12);
  await page.waitForTimeout(350);

  await assertScene(page, () => {
    const editor = document.querySelector('.editor-glass');
    const prose = document.querySelector('.ProseMirror');
    const titleInput = document.querySelector('.title-input');
    const folderRows = document.querySelectorAll('.note-drop-target .folder-row, .sidebar-folder-row');
    const allDropTargets = document.querySelectorAll('.note-drop-target');
    const noteItems = document.querySelectorAll('.note-item');
    const tabs = document.querySelectorAll('.editor-tab');
    const tooltips = document.querySelectorAll('[role="tooltip"]');
    const bodyText = document.body.innerText || '';
    if (!editor) return { ok: false, why: 'editor panel (.editor-glass) missing' };
    if (!prose?.querySelector('h2') || !prose?.querySelector('pre') || !prose?.querySelector('ul')) {
      return { ok: false, why: 'formatted ProseMirror content (h2, pre, ul) missing' };
    }
    if (allDropTargets.length < 10 && folderRows.length < 6) {
      return { ok: false, why: `expected 6 custom folders, found ${allDropTargets.length} sidebar targets` };
    }
    if (noteItems.length < 6) {
      return { ok: false, why: `expected >= 6 visible note items, found ${noteItems.length}` };
    }
    if (tabs.length < 3) {
      return { ok: false, why: `expected 3 open tabs, found ${tabs.length}` };
    }
    if (/ori[oó]n/i.test(bodyText)) {
      return { ok: false, why: 'workspace contains retired Orion text' };
    }
    if (tooltips.length > 0) {
      return { ok: false, why: `${tooltips.length} hover tooltips are open` };
    }
    if (titleInput && titleInput.scrollWidth > titleInput.clientWidth + 2) {
      return {
        ok: false,
        why: `note title overflows horizontally (${titleInput.scrollWidth} > ${titleInput.clientWidth})`,
      };
    }
    return { ok: true };
  }, `main workspace (${lang}, ${theme})`);

  const rects = await page.evaluate(() => {
    const editor = document.querySelector('.editor-glass')?.getBoundingClientRect();
    const note = document.querySelector('.note-item')?.getBoundingClientRect();
    return {
      editor: editor ? { x: editor.x, y: editor.y, w: editor.width, h: editor.height } : null,
      note: note ? { x: note.x, y: note.y, w: note.width, h: note.height } : null,
    };
  });

  if (expectedRects?.editor && rects.editor && expectedRects?.note && rects.note) {
    const deltas = [
      Math.abs(rects.editor.x - expectedRects.editor.x),
      Math.abs(rects.editor.y - expectedRects.editor.y),
      Math.abs(rects.editor.w - expectedRects.editor.w),
      Math.abs(rects.editor.h - expectedRects.editor.h),
      Math.abs(rects.note.x - expectedRects.note.x),
      Math.abs(rects.note.y - expectedRects.note.y),
      Math.abs(rects.note.w - expectedRects.note.w),
      Math.abs(rects.note.h - expectedRects.note.h),
    ];
    const maxDelta = Math.max(...deltas);
    if (maxDelta >= 0.5) {
      throw new Error(`Pixel-lock failed between main and main-light (${lang}): maxDelta=${maxDelta.toFixed(2)}px`);
    }
    console.log(`Pixel-lock OK for main-light-${lang}: maxDelta=${maxDelta.toFixed(3)}px`);
  }

  const filename = theme === 'light' ? `main-light-${lang}.png` : `main-${lang}.png`;
  const view = theme === 'light' ? 'main-light' : 'main';
  await capture(page, outDir, filename, { lang, theme, view }, manifest);
  return rects;
}

async function captureFloatingNotesView(app, page, lang, seed, outDir, manifest) {
  const composites = [];
  const tempFiles = [];

  try {
    for (const sticky of seed.stickies) {
      await page.evaluate(
        async ({ id, color }) => {
          await window.cyberNotesAPI.saveStickyConfig(id, {
            color,
            opacity: 1.0,
            pinned_top: true,
            zoom: 100,
          });
          await window.cyberNotesAPI.openStickyNote(id);
        },
        { id: sticky.id, color: sticky.color },
      );

      let stickyPage = null;
      const needle = `sticky=${encodeURIComponent(sticky.id)}`;
      for (let attempt = 0; attempt < 40; attempt++) {
        stickyPage = app.windows().find((w) => w.url().includes(needle)) || null;
        if (stickyPage) break;
        await new Promise((r) => setTimeout(r, 150));
      }
      if (!stickyPage) throw new Error(`Sticky window never opened for ${sticky.id}`);

      await stickyPage.waitForLoadState('domcontentloaded');
      await app.evaluate(
        ({ BrowserWindow }, { match, width, height }) => {
          const win = BrowserWindow.getAllWindows().find(
            (w) => !w.isDestroyed() && w.webContents.getURL().includes(match),
          );
          if (!win) return;
          win.setSize(width, height);
          win.center();
          win.show();
        },
        { match: needle, width: STICKY_BOUNDS.width, height: STICKY_BOUNDS.height },
      );

      await stickyPage.locator('.ProseMirror').waitFor({ state: 'visible', timeout: 15000 });
      await stickyPage.waitForFunction(
        () => (document.querySelector('.ProseMirror')?.textContent || '').trim().length > 10,
        undefined,
        { timeout: 10000 },
      );
      await stickyPage.mouse.move(4, 4);
      await stickyPage.waitForTimeout(350);

      await assertScene(stickyPage, () => {
        const bodyText = document.body.innerText || '';
        if (/ori[oó]n/i.test(bodyText)) {
          return { ok: false, why: 'sticky note contains retired Orion text' };
        }
        const tooltips = document.querySelectorAll('[role="tooltip"]').length;
        if (tooltips > 0) {
          return { ok: false, why: `sticky note has ${tooltips} open tooltip(s)` };
        }
        return { ok: true };
      }, `sticky note ${sticky.id}`);

      const tempPng = path.join(outDir, `.tmp-${lang}-${sticky.id}.png`);
      await stickyPage.screenshot({ path: tempPng, omitBackground: true });
      tempFiles.push(tempPng);

      const resizedBuf = await sharp(tempPng)
        .resize(STICKY_BOUNDS.width, STICKY_BOUNDS.height, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer();

      composites.push({ input: resizedBuf, left: sticky.x, top: sticky.y });

      await page.evaluate(async (id) => {
        await window.cyberNotesAPI.closeStickyNote(id);
      }, sticky.id);
      await new Promise((r) => setTimeout(r, 200));
    }

    const outPath = path.join(outDir, `floating-note-${lang}.png`);
    await sharp({
      create: {
        width: 1260,
        height: 710,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite(composites)
      .png()
      .toFile(outPath);

    const stat = fs.statSync(outPath);
    manifest.push({
      file: `floating-note-${lang}.png`,
      lang,
      theme: 'dark',
      view: 'floating-note',
      bytes: stat.size,
    });
    console.log(`Captured floating-note-${lang}.png (${Math.round(stat.size / 1024)} KB)`);
  } finally {
    for (const f of tempFiles) {
      fs.rmSync(f, { force: true });
    }
  }
}

async function captureEncryptionView(app, page, lang, locale, outDir, manifest) {
  await configureMainBounds(app, ENCRYPTION_BOUNDS.width, ENCRYPTION_BOUNDS.height);
  await page.locator('.welcome-options').waitFor({ state: 'visible', timeout: 10000 });
  const encryptBtn = page.locator('.welcome-options button').nth(2);
  await encryptBtn.click();
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await page.mouse.move(12, 12);
  await page.waitForTimeout(350);

  await assertScene(
    page,
    (expected) => {
      const overlay = document.querySelector('.onboarding-overlay');
      const heading = document.querySelector('#onboarding-title')?.textContent?.trim() || '';
      const options = Array.from(document.querySelectorAll('.welcome-options button'));
      const tooltips = document.querySelectorAll('[role="tooltip"]').length;
      if (!overlay) return { ok: false, why: 'onboarding overlay missing' };
      if (options.length !== 3) return { ok: false, why: `expected 3 protection options, found ${options.length}` };
      const selected = options[2];
      if (selected.getAttribute('aria-pressed') !== 'true') {
        return { ok: false, why: 'Full encryption option is not selected' };
      }
      const selectedText = selected.textContent || '';
      if (!selectedText.includes(expected.encryptionTitle)) {
        return { ok: false, why: `selected option missing title ${JSON.stringify(expected.encryptionTitle)}` };
      }
      if (!selectedText.includes(expected.encryptionHelp)) {
        return { ok: false, why: `selected option missing help ${JSON.stringify(expected.encryptionHelp)}` };
      }
      if (heading !== expected.heading) {
        return { ok: false, why: `heading mismatch: ${JSON.stringify(heading)} !== ${JSON.stringify(expected.heading)}` };
      }
      if (/ori[oó]n/i.test(document.body.innerText || '')) {
        return { ok: false, why: 'protection step contains retired Orion text' };
      }
      if (tooltips > 0) return { ok: false, why: `${tooltips} tooltips are open` };
      return { ok: true };
    },
    `full encryption protection step (${lang})`,
    [
      {
        heading: locale.onboarding.protectNotes,
        encryptionTitle: locale.security.encryption,
        encryptionHelp: locale.onboarding.encryptHelp,
      },
    ],
  );

  await capture(page, outDir, `encryption-${lang}.png`, { lang, theme: 'cyber-dark', view: 'encryption' }, manifest);

  // Restore "No protection" so subsequent workspace views open unlocked.
  await page.locator('.welcome-options button').nth(0).click();
  await page.waitForTimeout(150);
}

async function captureLang(lang, outDir, manifest, views = null) {
  const should = (name) => !views || views.includes(name);
  const needsWorkspace = !views || views.some((v) => v !== 'encryption');
  const needsMain = should('main') || should('main-light');
  const needsSettingsOrAppearance = should('settings') || should('appearance');

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), `cybernotes-shots-${lang}-`));
  let app;

  try {
    const env = { ...process.env, CYBERNOTES_USER_DATA_DIR: dataDir };
    delete env.ELECTRON_RUN_AS_NODE;

    app = await electron.launch({
      args: [ROOT],
      env,
    });

    const locale = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'src', 'locales', `${lang}.json`), 'utf8'),
    );

    const page = await waitForMainWindow(app);
    await configureMainBounds(
      app,
      needsWorkspace ? MAIN_BOUNDS.width : ENCRYPTION_BOUNDS.width,
      needsWorkspace ? MAIN_BOUNDS.height : ENCRYPTION_BOUNDS.height,
    );

    // 1. Complete onboarding in target language (optionally capturing the Full Encryption step).
    await page.locator('.onboarding-overlay').waitFor({ state: 'visible', timeout: 20000 });
    await page.locator('.onboarding-languages button', { hasText: LANG_LABELS[lang] }).click();
    await page.locator('.onboarding-themes button').nth(0).click();
    await page.locator('.modal-action-btn.is-save').click();

    if (should('encryption')) {
      await captureEncryptionView(app, page, lang, locale, outDir, manifest);
    }

    if (!needsWorkspace) return;

    await configureMainBounds(app, MAIN_BOUNDS.width, MAIN_BOUNDS.height);
    await page.locator('.onboarding-card:has(.welcome-options) .modal-action-btn.is-save').click();
    await page.locator('.titlebar-btn').first().waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(450);

    // 2. Seed rich CyberGems workspace (6 folders, 10 notes, 3 open tabs) and reload.
    const seed = await seedRichWorkspace(page, lang);
    await configureMainBounds(app, MAIN_BOUNDS.width, MAIN_BOUNDS.height);
    await page.waitForTimeout(400);

    // 3. Main Dark (1520x814).
    let mainRects = null;
    if (needsMain) {
      mainRects = await captureMainView(page, lang, 'cyber-dark', outDir, manifest);
    }

    // 4. Main Light (pixel-locked 1520x814).
    if (should('main-light')) {
      await page.evaluate(async () => {
        await window.cyberNotesAPI.setSetting('theme', 'light');
      });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.locator('.titlebar-btn').first().waitFor({ state: 'visible', timeout: 15000 });
      await page.locator('.ProseMirror h2').first().waitFor({ state: 'visible', timeout: 15000 });
      await page.waitForTimeout(500);
      await captureMainView(page, lang, 'light', outDir, manifest, mainRects);

      // Switch back to cyber-dark for subsequent views.
      await page.evaluate(async () => {
        await window.cyberNotesAPI.setSetting('theme', 'cyber-dark');
      });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.locator('.titlebar-btn').first().waitFor({ state: 'visible', timeout: 15000 });
      await page.locator('.ProseMirror h2').first().waitFor({ state: 'visible', timeout: 15000 });
    }

    // 5. Settings & Appearance (1360x760).
    if (needsSettingsOrAppearance) {
      await configureMainBounds(app, SETTINGS_BOUNDS.width, SETTINGS_BOUNDS.height);
      await page.waitForTimeout(450);

      await page.keyboard.press('Control+,');
      const settingsPanel = page.locator('.settings-panel[role="dialog"]');
      await settingsPanel.waitFor({ state: 'visible', timeout: 8000 });
      await page.mouse.move(12, 12);
      await page.waitForTimeout(350);

      if (should('settings')) {
        await assertSettingsGeneralScene(page, lang, locale);
        await capture(page, outDir, `settings-${lang}.png`, { lang, theme: 'cyber-dark', view: 'settings' }, manifest);
      }

      if (should('appearance')) {
        await page.locator('.settings-nav-btn').nth(1).click();
        await page.locator('.settings-theme-option').first().waitFor({ state: 'visible', timeout: 8000 });
        await page.mouse.move(12, 12);
        await page.waitForTimeout(350);
        await assertScene(page, () => {
          const themeCards = document.querySelectorAll('.settings-theme-option').length;
          const tooltips = document.querySelectorAll('[role="tooltip"]').length;
          if (themeCards < 3) return { ok: false, why: `expected 3 theme cards, found ${themeCards}` };
          const titleInput = document.querySelector('.title-input');
          if (titleInput && titleInput.scrollWidth > titleInput.clientWidth + 2) {
            return {
              ok: false,
              why: `video note title overflows horizontally (${titleInput.scrollWidth} > ${titleInput.clientWidth})`,
            };
          }
          if (tooltips > 0) return { ok: false, why: `${tooltips} tooltips are open` };
          return { ok: true };
        }, 'settings appearance tab');
        await capture(page, outDir, `appearance-${lang}.png`, { lang, theme: 'cyber-dark', view: 'appearance' }, manifest);
      }

      await page.keyboard.press('Escape');
      await settingsPanel.waitFor({ state: 'hidden', timeout: 5000 });
    }

    // 6. Collapsed sidebar, Emoji Picker, and Video Embed note views.
    if (should('sidebar-collapsed')) await captureSidebarCollapsedView(page, lang, outDir, manifest);
    if (should('emoji-panel')) await captureEmojiPanelView(page, lang, outDir, manifest);
    if (should('video-note')) await captureVideoNoteView(page, lang, outDir, manifest);

    // 7. Real transparent floating sticky notes composited in a 2x2 grid.
    if (should('floating-note')) await captureFloatingNotesView(app, page, lang, seed, outDir, manifest);

    // 8. Lock Screen (run last so password lock never interferes with earlier views).
    if (should('lock-screen')) await captureLockScreenView(page, lang, outDir, manifest);
  } finally {
    if (app) await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(process.cwd(), opts.out);
  fs.mkdirSync(outDir, { recursive: true });
  if (!opts.skipBuild) buildApp();

  const manifest = [];
  for (const lang of opts.langs) {
    console.log(`Capturing ${lang}...`);
    await captureLang(lang, outDir, manifest, opts.views);
  }

  fs.writeFileSync(
    path.join(outDir, 'manifest.json'),
    JSON.stringify({ app: 'CyberNotes', generatedAt: new Date().toISOString(), shots: manifest }, null, 2),
  );
  console.log(`Done: ${manifest.length} screenshots written to ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
