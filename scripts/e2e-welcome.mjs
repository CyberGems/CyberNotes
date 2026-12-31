// Real first-run profiles. Never run these scenarios against the user's data.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from '@playwright/test';
import { ROOT, runDb } from './e2e-helpers.mjs';

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cybernotes-welcome-'));
async function session(profile, test) {
  const env = { ...process.env, CYBERNOTES_USER_DATA_DIR: profile };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.VITE_DEV_SERVER_URL;
  const app = await electron.launch({ args: [ROOT], env });
  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(30000);
    await page.waitForFunction(() => !!window.cyberNotesAPI);
    const call = (name, ...args) => page.evaluate(([key, params]) => window.cyberNotesAPI[key](...params), [name, args]);
    await test(page, call);
  } finally {
    await app.close();
  }
}

const notice = '.encryption-notice';
const ready = page => page.locator('.titlebar-branding-btn').waitFor();
async function replayWelcome(page, call, mode) {
  const ids = async () => (await call('getAllNotes')).map(note => note.id).sort();
  const before = await ids();
  await page.getByRole('button', { name: 'General settings (Ctrl+,)' }).click();
  const open = page.locator('[id="general.welcomeGuide"]');
  await open.waitFor();
  await page.locator('.settings-search input').fill('Quick setup');
  await page.locator('.settings-search-results').first().waitFor();
  await open.click();
  const card = page.locator('.onboarding-card');
  const name = card.locator('.onboarding-name input');
  assert.equal(await name.inputValue(), 'CyberGems');
  const swatches = card.locator('.settings-accent-option');
  assert.equal(await swatches.nth(2).getAttribute('aria-pressed'), 'true');
  await swatches.nth(4).click();
  await name.fill('Discard me');
  await page.keyboard.press('Escape');
  await card.waitFor({ state: 'detached' });
  await open.waitFor();
  assert.equal(await call('getSetting', 'welcome_name'), 'CyberGems');
  assert.equal(await call('getSetting', 'accent'), 'violet');
  await page.locator('.settings-search input').fill('');
  await page.locator('.settings-search-results').first().waitFor({ state: 'hidden' });
  await open.click();
  await swatches.nth(7).click();
  await name.fill('CyberGems replay');
  await card.locator('.is-save').click();
  const choices = card.locator('.welcome-options button');
  await choices.first().waitFor();
  assert.equal(await choices.count(), mode === 'none' ? 3 : 2);
  if (mode !== 'none') await choices.last().click();
  await card.locator('.is-save').click();
  await card.waitFor({ state: 'detached' });
  if (mode !== 'none') await page.getByText('Full encryption', { exact: true }).first().waitFor();
  assert.equal(await call('getSetting', 'welcome_name'), 'CyberGems replay');
  assert.equal(await call('getSetting', 'accent'), 'amber');
  assert.deepEqual(await ids(), before);
  assert.equal(await call('encryptionStatus'), mode === 'encrypt');
  assert.equal(await call('hasPassword'), mode !== 'none');
  assert.equal(await call('getSetting', 'onboarding_pending'), null);
}

async function setup(mode, theme) {
  console.log('Welcome:', mode);
  const profile = path.join(base, mode);
  const dbPath = path.join(profile, 'cybernotes.db');
  const secret = mode === 'pin' ? '4859' : 'CyberNotes sample passphrase';
  await session(profile, async (page, call) => {
    const next = () => page.locator('.onboarding-card .is-save').click();
    await page.locator('.onboarding-languages button', { hasText: 'English' }).click();
    await call('setSetting', 'sticky_restore_on_startup', 'false');
    await call('setSetting', 'auto_backup_enabled', 'false');
    await page.locator('.onboarding-themes button').nth(theme).click();
    const previews = () => page.locator('.settings-theme-preview').evaluateAll(items => items.map(el => el.style.getPropertyValue('--preview-accent')));
    const previous = await previews();
    await page.locator('.settings-accent-option').nth(2).click();
    const updated = await previews();
    assert.equal(updated.length, 3);
    assert(updated.every((color, i) => color && color !== previous[i]));
    await page.locator('.onboarding-name input').fill('CyberGems');
    await next();
    const choices = page.locator('.welcome-options button');
    await choices.first().waitFor();
    assert.equal(await choices.count(), 3);
    await choices.nth(mode === 'none' ? 0 : mode === 'encrypt' ? 2 : 1).click();
    assert(await page.locator('.onboarding-card').evaluate(el => el.scrollWidth <= el.clientWidth));
    if (mode !== 'none') {
      await next();
      if (mode === 'pin') await page.locator('.onboarding-languages button').last().click();
      const fields = page.locator('.onboarding-card input[type=password]');
      for (const input of [fields.first(), fields.last()]) {
        await input.fill(secret);
        await input.click({ button: 'right' });
        await page.locator('[role=menu]').waitFor();
        assert.equal(await page.locator('[role=menuitem]').count(), 7);
        await page.keyboard.press('Escape');
        await page.locator('[role=menu]').waitFor({ state: 'detached' });
      }
      await next();
      const ack = page.locator('.settings-recovery-ack input');
      await ack.waitFor();
      assert(await page.locator('.onboarding-card .is-save').isDisabled());
      assert.equal(await call('hasPassword'), false);
      assert.equal(await call('encryptionStatus'), false);
      await ack.check();
    }
    await next();
    await ready(page);
    assert.equal(await call('getSetting', 'welcome_name'), 'CyberGems');
    assert.equal(await call('getSetting', 'encryption_notice_seen'), 'true');
    assert.equal(await call('hasPassword'), mode !== 'none');
    assert.equal(await call('hasRecoveryCode'), mode !== 'none');
    assert.equal(await call('encryptionStatus'), mode === 'encrypt');
    assert.equal(await page.locator(notice).count(), 0);
    await replayWelcome(page, call, mode);
  });
  if (mode !== 'none') {
    if (mode === 'encrypt') assert(!fs.readFileSync(dbPath).includes('SQLite format'));
    await session(profile, async (page, call) => {
      const field = page.locator('.lock-screen-root input[type=password]').first();
      await field.fill(secret);
      await field.press('Enter');
      await ready(page);
      assert.equal(await call('isSessionLocked'), false);
      assert.equal(await call('getSetting', 'accent'), 'amber');
      assert.equal(await call('getSetting', 'welcome_name'), 'CyberGems replay');
    });
    return;
  }
  for (const review of [false, true]) {
    runDb('seed', { dbPath, deleteSettings: ['encryption_notice_seen'] });
    await session(profile, async (page, call) => {
      const banner = page.locator(notice);
      await banner.locator(review ? '.btn' : '.btn-icon').click();
      await banner.waitFor({ state: 'detached' });
      if (review) await page.getByText('Full encryption', { exact: true }).first().waitFor();
      assert.equal(await call('getSetting', 'encryption_notice_seen'), 'true');
      assert.equal(await call('encryptionStatus'), false);
    });
    await session(profile, async (page, call) => {
      await ready(page);
      assert.equal(await call('getSetting', 'encryption_notice_seen'), 'true');
      assert.equal(await page.locator(notice).count(), 0);
    });
  }
}
try {
  await setup('encrypt', 0);
  await setup('pin', 1);
  await setup('password', 2);
  await setup('none', 0);
} finally {
  fs.rmSync(base, { recursive: true, force: true, maxRetries: 5 });
}
