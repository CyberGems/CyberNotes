// Run after npm run build. This test only uses the suite's disposable E2E profile.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from '@playwright/test';
import { ROOT } from './e2e-helpers.mjs';

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cybernotes-session-'));
const env = { ...process.env, CYBERNOTES_USER_DATA_DIR: profile };
delete env.ELECTRON_RUN_AS_NODE;
delete env.VITE_DEV_SERVER_URL;
const app = await electron.launch({ args: [ROOT], env });
try {
  const page = await app.firstWindow();
  await page.waitForFunction(() => !!window.cyberNotesAPI);
  const call = (name, ...args) => page.evaluate(([key, params]) =>
    window.cyberNotesAPI[key](...params), [name, args]);
  assert.equal(await call('setPassword', 'session-test', 'password'), true);
  const code = await call('generateRecoveryCode');
  assert.equal(await call('setRecoveryCode', code), false);
  assert.equal(await call('setRecoveryCode', code, 'incorrect'), false);
  assert.equal(await call('setRecoveryCode', code, 'session-test'), true);
  assert.equal(await call('setSessionLocked', true), true);
  assert.equal(await call('setSessionLocked', false), false);
  assert.equal(await call('reportActivity'), false);
  assert.equal(await call('verifyPassword', 'session-test'), true);
  assert.equal(await call('isSessionLocked'), true);
  assert.equal(await call('unlockSession', 'incorrect'), false);
  for (const action of ['getAllNotes', 'getFolders', 'wipeAllData', 'resetSettings',
    'emptyTrash', 'deleteFolder', 'purgeNote', 'backupNow', 'restoreBackup',
    'setRecoveryCode', 'removePassword', 'setPassword', 'saveDraft']) {
    await assert.rejects(call(action), /Session locked/, action);
  }
  assert.equal(await call('unlockSession', 'session-test'), true);
  assert.equal(await call('isSessionLocked'), false);
  assert.ok(Array.isArray(await call('getAllNotes')));
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false });
  });
  assert.equal((await call('wipeAllData')).cancelled, true);
  assert.equal(await call('emptyTrash'), 0);
  assert.equal(await call('hasPassword'), true);
  assert.equal(await call('setSessionLocked', true), true);
  assert.equal((await call('resetPasswordWithRecoveryCode', code, 'replacement', 'password')).ok, true);
  assert.equal(await call('isSessionLocked'), false);
  assert.equal(await call('verifyPassword', 'replacement'), true);
  console.log('Session authorization and recovery passed.');
} finally {
  await app.close();
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
