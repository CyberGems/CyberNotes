import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from '@playwright/test';

const SUPPORTED_LANGS = ['en', 'es', 'de', 'fr', 'it', 'pt'];
const LANG_LABELS = {
  en: 'English',
  es: 'Español',
  de: 'Deutsch',
  fr: 'Français',
  it: 'Italiano',
  pt: 'Português (Brasil)',
};
const THEMES = ['cyber-dark', 'graphite', 'light'];

function parseArgs(argv) {
  const opts = {
    out: 'test-results/shots',
    langs: ['en', 'es'],
    themes: ['cyber-dark', 'graphite', 'light'],
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (arg === '--langs' && argv[i + 1]) {
      opts.langs = argv[++i]
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => SUPPORTED_LANGS.includes(s));
    } else if (arg === '--themes' && argv[i + 1]) {
      opts.themes = argv[++i]
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => THEMES.includes(s));
    }
  }
  if (!opts.langs.length) throw new Error(`No valid languages specified. Supported: ${SUPPORTED_LANGS.join(', ')}`);
  if (!opts.themes.length) throw new Error(`No valid themes specified. Supported: ${THEMES.join(', ')}`);
  return opts;
}

async function waitForMainWindow(app) {
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  return page;
}

async function configureBounds(app, width = 1280, height = 800) {
  await app.evaluate(({ BrowserWindow }, dims) => {
    const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
    if (!win) return;
    win.setSize(dims.width, dims.height);
    win.center();
    win.show();
  }, { width, height });
}

async function capture(page, outDir, filename, meta, manifest) {
  const target = path.join(outDir, filename);
  await page.waitForTimeout(250);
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
async function assertScene(page, check, what) {
  const result = await page.evaluate(check);
  if (!result?.ok) throw new Error(`Capture assertion failed: ${result?.why || what}.`);
}

async function openSettingsAppearance(page) {
  await page.keyboard.press('Control+,');
  await page.locator('.settings-nav-btn').nth(1).waitFor({ state: 'visible' });
  await page.locator('.settings-nav-btn').nth(1).click();
  await page.locator('.settings-theme-option').first().waitFor({ state: 'visible' });
}

async function captureLang(lang, opts, outDir, manifest) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), `cybernotes-shots-${lang}-`));
  let app;

  try {
    const env = { ...process.env, CYBERNOTES_USER_DATA_DIR: dataDir };
    delete env.ELECTRON_RUN_AS_NODE;

    app = await electron.launch({
      args: [path.resolve(import.meta.dirname, '..')],
      env,
    });

    const page = await waitForMainWindow(app);
    await configureBounds(app, 1280, 800);

    // 1. Onboarding in target language + default theme.
    await page.locator('.onboarding-overlay').waitFor({ state: 'visible' });
    await page.locator('.onboarding-languages button', { hasText: LANG_LABELS[lang] }).click();
    await page.locator('.onboarding-themes button').nth(0).click();
    await capture(page, outDir, `onboarding-${lang}-cyber-dark.png`, { lang, theme: 'cyber-dark', view: 'onboarding' }, manifest);

    // Complete onboarding -> localized welcome notes load automatically.
    await page.locator('.modal-action-btn.is-save').click();
    await page.locator('.titlebar-btn').first().waitFor({ state: 'visible' });
    await page.waitForTimeout(450);

    // The seed stores the notes but opens none; select the all-notes view and
    // open the welcome note so the workspace promise (formatted note plus
    // rich toolbar) is actually true on screen.
    const allNotes = {
      en: 'All notes',
      es: 'Todas las notas',
      de: 'Alle Notizen',
      fr: 'Toutes les notes',
      it: 'Tutte le note',
      pt: 'Todas as notas',
    }[lang] || 'All notes';
    await page.locator('.note-drop-target', { hasText: allNotes }).first().click();
    await page.waitForTimeout(350);
    const welcomeRow = page.locator('.note-item', { hasText: /welcome|bienvenid/i }).first();
    await welcomeRow.waitFor({ state: 'visible', timeout: 5000 });
    await welcomeRow.click();
    await page.waitForTimeout(450);

    // 2. Capture main workspace for every requested theme.
    for (const theme of opts.themes) {
      const themeIndex = THEMES.indexOf(theme);
      await openSettingsAppearance(page);
      await page.locator('.settings-theme-option').nth(themeIndex).click();
      await page.waitForTimeout(250);

      if (theme === opts.themes[0]) {
        await capture(
          page,
          outDir,
          `settings-appearance-${lang}-${theme}.png`,
          { lang, theme, view: 'settings-appearance' },
          manifest,
        );
      }

      await page.keyboard.press('Escape');
      await page.locator('.settings-nav-btn').first().waitFor({ state: 'hidden' });
      // The note body can still be mounting after the settings round trip;
      // wait for the formatted content, then refuse if it never arrives.
      await page.waitForFunction(
        () => {
          const prose = document.querySelector('.ProseMirror');
          return !!prose && !!prose.querySelector('h1, h2, ul, strong');
        },
        undefined,
        { timeout: 10000 },
      ).catch(() => {});
      // The workspace promise keeps an open formatted note, the colorful
      // folders and a rich toolbar visible; refuse placeholder pixels.
      await assertScene(
        page,
        () => {
          const editor = document.querySelector('.editor-glass');
          const prose = document.querySelector('.ProseMirror');
          const formatted = prose && prose.querySelector('h1, h2, ul, strong');
          const folders = [...document.querySelectorAll('.note-drop-target, .sidebar-rail-btn')]
            .filter((el) => (el.textContent || '').includes('CyberGems Suite')).length;
          const toolbarBtns = document.querySelectorAll('.formatting-toolbar .toolbar-btn').length;
          if (!editor) return { ok: false, why: 'no editor panel is visible' };
          if (!formatted) return { ok: false, why: 'the open note shows no formatted content' };
          if (folders < 1) return { ok: false, why: 'the CyberGems Suite folder is not visible' };
          if (toolbarBtns < 5) return { ok: false, why: 'the formatting toolbar is not populated' };
          return { ok: true };
        },
        'workspace scene',
      );
      await capture(page, outDir, `workspace-${lang}-${theme}.png`, { lang, theme, view: 'workspace' }, manifest);

      // Keyboard shortcuts sheet across every requested theme; the default
      // theme shot is the wiki illustration. Verify localized copy and groups
      // before saving pixels.
      const shortcutsCopy = JSON.parse(
        fs.readFileSync(path.resolve(import.meta.dirname, '..', 'src', 'locales', `${lang}.json`), 'utf8'),
      ).shortcuts;
      await page.keyboard.press('Control+/');
      const shortcutsModal = page.locator('.shortcuts-modal[role="dialog"]');
      await shortcutsModal.waitFor({ state: 'visible', timeout: 8000 });
      const shortcutsTitle = (await shortcutsModal.locator('h2').first().textContent())?.trim();
      if (shortcutsTitle !== shortcutsCopy.title) {
        throw new Error(
          `Shortcuts sheet title failed for ${lang}: expected "${shortcutsCopy.title}", got "${shortcutsTitle}"`,
        );
      }
      const searchPlaceholder = await shortcutsModal
        .locator('.shortcuts-search input')
        .getAttribute('placeholder');
      if (searchPlaceholder !== shortcutsCopy.searchPlaceholder) {
        throw new Error(
          `Shortcuts search placeholder failed for ${lang}: expected "${shortcutsCopy.searchPlaceholder}", got "${searchPlaceholder}"`,
        );
      }
      const shortcutGroups = await shortcutsModal.locator('.shortcuts-group').count();
      if (shortcutGroups < 6) {
        throw new Error(`Shortcuts sheet shows only ${shortcutGroups} groups for ${lang} (${theme})`);
      }
      await capture(
        page,
        outDir,
        `shortcuts-modal-${lang}-${theme}.png`,
        { lang, theme, view: 'shortcuts-modal' },
        manifest,
      );
      await page.keyboard.press('Escape');
      await shortcutsModal.waitFor({ state: 'hidden', timeout: 5000 });
    }
  } finally {
    if (app) await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(process.cwd(), opts.out);
  fs.mkdirSync(outDir, { recursive: true });

  const manifest = [];
  for (const lang of opts.langs) {
    await captureLang(lang, opts, outDir, manifest);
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
