const assert = require('node:assert/strict');
const path = require('node:path');
const crypto = require('node:crypto');
const Database = require('better-sqlite3');
const db = new Database(':memory:', { nativeBinding: path.join(process.argv[2], 'better_sqlite3.node') });
db.pragma('key = "x\'' + crypto.randomBytes(32).toString('hex') + '\'"');
assert.match(db.pragma('cipher_version', {simple:true}), /^4\./);
assert.equal(db.pragma('cipher_provider', {simple:true}), 'openssl');
const { hashRawSync, Algorithm } = require('@node-rs/argon2');
const testKey = hashRawSync('CyberNotes', {
  algorithm: Algorithm.Argon2id, salt: Buffer.alloc(16), memoryCost: 65536, timeCost: 3, parallelism: 1, outputLen: 32,
});
assert.equal(testKey.toString('hex'), '145288e9096e18159079b4caee12e672bce52d9a27c0239274b2526fc5ceb70b');
db.close();
console.log('SQLCipher, OpenSSL and Argon2 available');
