#!/usr/bin/env node
/**
 * Measures what a change to the bundled assets costs in the shipped installer.
 *
 * The NSIS installers pack a solid LZMA2 block, so compressing one file and
 * reading its size overstates the cost: the emoji catalog is 1 MB of JSON on
 * disk but adds ~77 KB to the setup executable. This script compresses a built
 * `dist/assets` folder the same way and reports the delta against another one.
 *
 * Usage:
 *   node scripts/measure-bundle.mjs [--baseline <dir>] [--compare <dir>] [--keep]
 *
 * Both arguments are asset folders. With no arguments it measures `dist/assets`
 * alone; pass `--baseline` to compare two builds. It needs 7-Zip on PATH and
 * refuses to print a number it could not produce, instead of guessing.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const flag = (name) => {
  const index = args.indexOf(name);
  return index === -1 ? null : args[index + 1] ?? null;
};

function sevenZip() {
  for (const candidate of ['7z', '7za', 'C:/Program Files/7-Zip/7z.exe']) {
    try {
      execFileSync(candidate, ['i'], { stdio: 'ignore' });
      return candidate;
    } catch {
      /* try the next one */
    }
  }
  console.error('measure-bundle: 7-Zip is not available; cannot measure compression');
  process.exit(2);
}

/** Solid LZMA2 over a folder, the way NSIS packs the installer payload. */
function solidSize(sevenZipPath, folder, workDir) {
  const archive = path.join(workDir, `measure-${path.basename(folder)}-${Date.now()}.7z`);
  execFileSync(sevenZipPath, ['a', '-t7z', '-m0=lzma2', '-mx=9', archive, path.join(folder, '*')], {
    stdio: 'ignore',
  });
  return fs.statSync(archive).size;
}

function requireDir(dir) {
  if (!fs.existsSync(dir)) {
    console.error(`measure-bundle: ${dir} does not exist`);
    process.exit(2);
  }
  return dir;
}

const current = requireDir(flag('--compare') ?? 'dist/assets');
const baselineDir = flag('--baseline');
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cybernotes-measure-'));
const seven = sevenZip();

try {
  const currentSize = solidSize(seven, current, workDir);
  console.log(`current  (${current}): ${(currentSize / 1024).toFixed(0)} KB solid`);

  if (baselineDir) {
    const baselineSize = solidSize(seven, requireDir(baselineDir), workDir);
    const delta = currentSize - baselineSize;
    console.log(`baseline (${baselineDir}): ${(baselineSize / 1024).toFixed(0)} KB solid`);
    console.log(
      `delta: ${delta >= 0 ? '+' : ''}${(delta / 1024).toFixed(0)} KB ` +
        `(${((delta / baselineSize) * 100).toFixed(1)}% of the bundled assets)`
    );
  } else {
    console.log('pass --baseline <assets-dir> to compare against another build');
  }
} finally {
  if (!args.includes('--keep')) fs.rmSync(workDir, { recursive: true, force: true });
}
