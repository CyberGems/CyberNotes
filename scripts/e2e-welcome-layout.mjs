// Run the real Electron renderer with the native launch size and Chromium
// device metrics for common Windows display scales. All dimensions are DIPs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from '@playwright/test';
import { ROOT } from './e2e-helpers.mjs';

const languages = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/languages.json'), 'utf8')).languages;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cybernotes-layout-'));
const env = { ...process.env, CYBERNOTES_USER_DATA_DIR: profile };
delete env.ELECTRON_RUN_AS_NODE;
delete env.VITE_DEV_SERVER_URL;
let app;

async function assertVisible(page, label) {
  const errors = await page.evaluate(async () => {
    await document.fonts.ready;
    const card = document.querySelector('.onboarding-card');
    const body = card.querySelector('.onboarding-body');
    const failures = [];
    const bounds = body.getBoundingClientRect();
    for (const el of [card, body, ...card.querySelectorAll('button, input, label, legend, p, h1, small, .settings-theme-preview, .welcome-code, .modal-actions')]) {
      const r = el.getBoundingClientRect();
      const name = el.className || el.tagName;
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || !r.width || !r.height ||
          r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) failures.push(name + ' outside viewport');
      if (el !== body && body.contains(el) && (r.top < bounds.top - 1 || r.bottom > bounds.bottom + 1 ||
          r.left < bounds.left - 1 || r.right > bounds.right + 1)) failures.push(name + ' clipped by body');
      if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)
        failures.push(name + ' overflow ' + (el.scrollWidth - el.clientWidth) + 'x' + (el.scrollHeight - el.clientHeight));
    }
    if (body.scrollTop || body.scrollLeft) failures.push('unexpected scroll');
    return failures;
  });
  assert.deepEqual(errors, [], label + ': ' + errors.join(', '));
}

try {
  app = await electron.launch({ args: [ROOT], env });
  const page = await app.firstWindow();
  await page.locator('.onboarding-language-grid').waitFor();
  const session = await page.context().newCDPSession(page);
  const click = selector => page.locator(selector).evaluate(button => button.click());
  const next = () => click('.onboarding-card .is-save');
  const back = () => click('.onboarding-card .is-cancel');
  const native = await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]);
  const themes = await page.locator('.onboarding-themes button').count();
  assert.equal(themes, 3);
  assert.equal(await page.locator('.onboarding-accent button').count(), 10);
  for (const metrics of [null, [1100, 700, 1], [980, 671, 1], [980, 670, 1.25], [1100, 626, 1.25],
    [900, 624, 1.25], [900, 620, 1.25], [900, 600, 1.5], [840, 591, 1.5],
    [840, 590, 1.75], [840, 560, 1.75], [819, 560, 2]]) {
    const [width, height, deviceScaleFactor] = metrics ?? native;
    if (metrics) await session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
    const viewport = await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]);
    assert.deepEqual(viewport.slice(0, 2), [width, height]);
    // Chromium multiplies the emulated scale by the host display's inverse zoom.
    assert(Math.abs(viewport[2] - deviceScaleFactor) < 0.001, 'Unexpected display scale');
    const size = width + 'x' + height + ' @' + deviceScaleFactor;
    for (const [lang, { nativeName }] of Object.entries(languages)) {
      await page.locator('.onboarding-language-grid button', { hasText: nativeName }).evaluate(button => button.click());
      for (let i = 0; i < themes; i++) {
        await page.locator('.onboarding-themes button').nth(i).evaluate(button => button.click());
        const label = size + ' ' + lang + ' theme ' + i;
        await assertVisible(page, label + ' appearance');
        if (process.env.CYBERNOTES_LAYOUT_SHOTS && lang === process.env.CYBERNOTES_LAYOUT_SHOTS) {
          await page.waitForTimeout(220);
          await page.locator('.onboarding-card').screenshot({ path: path.join(ROOT, 'release', 'layout-' + height + '-' + i + '.png') });
        }
        await next();
        await page.locator('.welcome-options').waitFor();
        await assertVisible(page, label + ' security');
        if (i === 0) {
          await page.locator('.welcome-options button').last().evaluate(button => button.click());
          await next();
          const fields = page.locator('.onboarding-body input[type=password]');
          await fields.first().waitFor();
          await assertVisible(page, label + ' credentials');
          await fields.first().fill('CyberGems layout test');
          await fields.last().fill('CyberGems layout test');
          await next();
          await page.locator('.welcome-code').waitFor();
          await assertVisible(page, label + ' recovery');
          await back();
          await back();
        }
        await back();
        await page.locator('.onboarding-themes').waitFor();
      }
    }
    console.log('Welcome layout passed:', size);
  }
} finally {
  await app?.close();
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
