// Build a second binding. Never replace the stock SQLite addon used by plain profiles.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import zlib from 'node:zlib';

const require = createRequire(import.meta.url);
if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('SQLCipher requires Windows x64');
const root = path.resolve('node_modules/.cybernotes-sqlcipher');
const output = path.join(root, 'runtime');
const sqlite = path.dirname(require.resolve('better-sqlite3/package.json'));
const electron = require('electron/package.json').version;
const fingerprint = createHash('sha256').update(fs.readFileSync(new URL(import.meta.url)))
  .update(electron).update(require('better-sqlite3/package.json').version).digest('hex');
const marker = path.join(root, 'verified');
const files = ['better_sqlite3.node', 'libcrypto-3-x64.dll', 'SQLCipher-LICENSE.txt', 'OpenSSL-LICENSE.txt'];
function signature() {
  return createHash('sha256').update(fingerprint).update(Buffer.concat(files.map(f => fs.readFileSync(path.join(output, f))))).digest('hex');
}
if (fs.existsSync(marker) && files.every(f => fs.existsSync(path.join(output, f))) &&
    fs.readFileSync(marker, 'utf8') === signature()) {
  execFileSync(require('electron'), [path.resolve('scripts/check-sqlcipher.cjs'), output], {
    stdio: 'inherit', env: {...process.env, ELECTRON_RUN_AS_NODE: '1'},
  });
  console.log('Verified cached SQLCipher binding for Electron ' + electron);
  process.exit(0);
}
fs.mkdirSync(output, { recursive: true });
const run = (exe, args, cwd = root, env = process.env) => execFileSync(exe, args, { cwd, env, stdio: 'inherit' });
async function download(url, file, digest) {
  const dest = path.join(root, file);
  if (!fs.existsSync(dest)) {
    const res = await fetch(url);
    if (!res.ok) throw Error(url + ' HTTP ' + res.status);
    const data = Buffer.from(await res.arrayBuffer());
    if (createHash('sha256').update(data).digest('hex') !== digest) throw Error('Unexpected download: ' + file);
    fs.writeFileSync(dest, data);
  }
  if (createHash('sha256').update(fs.readFileSync(dest)).digest('hex') !== digest) throw Error('Invalid cache: ' + dest);
}
await download('https://registry.npmjs.org/electron-better-sqlite3-sqlcipher/-/electron-better-sqlite3-sqlcipher-0.6.0.tgz',
  'cipher-0.6.0.tgz', '98c103a30801f2bfa52746fd679a6b974698ab4c914809993f05b11b720ac4dd');
const ssl = 'openssl-3.5.10-hcddeb53_0';
await download('https://conda.anaconda.org/conda-forge/win-64/' + ssl + '.conda', ssl + '.conda',
  '9573f874b2873e225e42fff83afa3c37dadab6d4cdf7b511385dbcaef3248d61');
const tar = path.join(process.env.SystemRoot, 'System32/tar.exe');
run(tar, ['-xf', 'cipher-0.6.0.tgz', 'package/vendor/sqlcipher-amalgamation']);
run(tar, ['-xf', ssl + '.conda']);
for (const type of ['pkg', 'info']) {
  const archive = path.join(root, type + '-' + ssl + '.tar');
  fs.writeFileSync(archive, zlib.zstdDecompressSync(fs.readFileSync(archive + '.zst')));
  run(tar, ['-xf', archive, type === 'pkg' ? 'Library' : 'info/licenses']);
}
const native = path.join(root, 'native');
fs.mkdirSync(native, { recursive: true });
for (const name of ['src', 'deps', 'binding.gyp']) fs.cpSync(path.join(sqlite, name), path.join(native, name), { recursive: true });
const source = path.join(root, 'package/vendor/sqlcipher-amalgamation');
for (const ext of ['c','h']) fs.copyFileSync(path.join(source,'sqlite3.' + ext), path.join(native,'deps/sqlite3/sqlite3.' + ext));
function inject(file, anchor, settings) {
  const dest = path.join(native, file);
  const code = fs.readFileSync(dest, 'utf8');
  if (code.split(anchor).length !== 2) throw Error('Review upstream gyp changes: ' + file);
  fs.writeFileSync(dest, code.replace(anchor, anchor + '\n' + settings));
}
inject('deps/sqlite3.gyp', "'type': 'static_library',", [
  "'defines': ['SQLITE_HAS_CODEC','SQLITE_TEMP_STORE=2','SQLITE_EXTRA_INIT=sqlcipher_extra_init',",
  "'SQLITE_EXTRA_SHUTDOWN=sqlcipher_extra_shutdown','SQLCIPHER_CRYPTO_OPENSSL'],",
  "'include_dirs+': ['../../Library/include'],",
].join('\n'));
inject('binding.gyp', "'target_name': 'better_sqlite3',", "'libraries': ['<(module_root_dir)/../Library/lib/libcrypto.lib'],");
run(process.execPath, [require.resolve('node-gyp/bin/node-gyp.js'), 'rebuild', '--target=' + electron,
  '--dist-url=https://electronjs.org/headers', '--arch=x64'], native);
fs.copyFileSync(path.join(native,'build/Release/better_sqlite3.node'), path.join(output, files[0]));
fs.copyFileSync(path.join(root,'Library/bin', files[1]), path.join(output,files[1]));
fs.copyFileSync(path.join(source, 'LICENSE'), path.join(output, files[2]));
const licenses = path.join(root, 'info/licenses');
fs.writeFileSync(path.join(output, files[3]), fs.readdirSync(licenses).map(f => fs.readFileSync(path.join(licenses,f),'utf8')).join('\n'));
run(require('electron'), [path.resolve('scripts/check-sqlcipher.cjs'), output], process.cwd(), {...process.env, ELECTRON_RUN_AS_NODE:'1'});
fs.writeFileSync(marker, signature());
