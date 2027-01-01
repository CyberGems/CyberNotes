// Launches vitest through its canonical on-disk path.
//
// Why this exists: on Windows this checkout is reachable through two drive
// paths (C:\CyberGems is a junction to E:\CyberGems). Vitest loads its worker
// runtime from the path as invoked, while Vite resolves the test files'
// "vitest" imports through fs.realpathSync, which canonicalizes the junction
// to its real drive. When the two spellings differ (for example when the
// command is launched from the lowercase e: path), the runner chunk is
// instantiated twice and every suite dies during collection with
// "TypeError: Cannot read properties of undefined (reading 'config')":
// the module-level runner variable is set in one instance but read from the
// other. Canonicalizing the entry path before spawning keeps a single
// instance no matter how the command was invoked or how the drive letter is
// cased. On Linux (CI) realpathSync.native is a no-op and the wrapper just
// forwards the arguments.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pkgPath = require.resolve('vitest/package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const bin = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin.vitest;
const entry = fs.realpathSync.native(path.join(path.dirname(pkgPath), bin));

const result = spawnSync(process.execPath, [entry, ...process.argv.slice(2)], {
  stdio: 'inherit',
});
process.exit(result.status ?? 1);
