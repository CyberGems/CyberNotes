import { hashRawSync } from '@node-rs/argon2';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeRecoveryCode } from './recoveryCode';

type Slot = { salt: string; box: string };
export type Envelope = { version: 1; password: Slot; recovery: Slot; language: string; theme: string };
const header = 'cybernotes.keys';
const database = 'cybernotes.db';
const items = [database, 'images', header];
const magic = Buffer.from('CNBAK01\n');

function scoped(key: Buffer, purpose: string) {
  return Buffer.from(crypto.hkdfSync('sha256', key, '', 'CyberNotes/v1/' + purpose, 32));
}

function seal(key: Buffer, plain: Buffer, context: string) {
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(Buffer.from(context));
  return Buffer.concat([nonce, cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
}

function unseal(key: Buffer, box: Buffer, context: string) {
  if (box.length < 28) throw Error('Invalid encrypted data');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, box.subarray(0,12));
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(box.subarray(-16));
  return Buffer.concat([decipher.update(box.subarray(12,-16)), decipher.final()]);
}

function derive(secret: string, salt: Buffer) {
  if (!secret || salt.length !== 16) throw Error('Invalid key parameters');
  return hashRawSync(secret, {
    // Argon2id = 2 in the binding's ambient const enum (isolatedModules).
    algorithm: 2, salt, memoryCost: 65536, timeCost: 3, parallelism: 1, outputLen: 32,
  });
}

export function wrap(master: Buffer, secret: string, role: 'password' | 'recovery'): Slot {
  const salt = crypto.randomBytes(16);
  const key = derive(role === 'recovery' ? normalizeRecoveryCode(secret) : secret, salt);
  try {
    return { salt: salt.toString('base64'), box: seal(key, master, 'CyberNotes/v1/' + role).toString('base64') };
  } finally { key.fill(0); }
}

export function unwrap(meta: Envelope, secret: string, role: 'password' | 'recovery'): Buffer | null {
  try {
    if (meta.version !== 1 || typeof secret !== 'string') return null;
    const slot = meta[role];
    const key = derive(role === 'recovery' ? normalizeRecoveryCode(secret) : secret, Buffer.from(slot.salt, 'base64'));
    try {
      const master = unseal(key, Buffer.from(slot.box, 'base64'), 'CyberNotes/v1/' + role);
      return master.length === 32 ? master : null;
    } finally { key.fill(0); }
  } catch { return null; }
}

export function imageBytes(key: Buffer, name: string, bytes: Buffer, encrypt: boolean) {
  const subkey = scoped(key, 'images');
  try { return (encrypt ? seal : unseal)(subkey, bytes, 'image/' + name); }
  finally { subkey.fill(0); }
}

export function encodeBackup(meta: Envelope, key: Buffer, payload: unknown) {
  const info = JSON.stringify(meta);
  const subkey = scoped(key, 'backups');
  try {
    return Buffer.concat([magic, Buffer.from(info + '\n'), seal(subkey, Buffer.from(JSON.stringify(payload)), info)]);
  } finally { subkey.fill(0); }
}

export function decodeBackup(bytes: Buffer, key: Buffer | null, secret?: string, encrypted = true) {
  if (!bytes.subarray(0,magic.length).equals(magic)) {
    if (encrypted) throw Error('Invalid encrypted backup');
    return JSON.parse(bytes.toString('utf8'));
  }
  const end = bytes.indexOf(10, magic.length);
  if (end < 0 || end > 4096) throw Error('Invalid backup header');
  const info = bytes.subarray(magic.length, end).toString('utf8');
  const read = (master: Buffer) => {
    const subkey = scoped(master, 'backups');
    try { return JSON.parse(unseal(subkey, bytes.subarray(end+1), info).toString('utf8')); }
    finally { subkey.fill(0); }
  };
  if (key) {
    try { return read(key); } catch (error) { if (!secret) throw error; }
  }
  const meta = JSON.parse(info);
  const master = secret && (unwrap(meta, secret, 'password') || unwrap(meta, secret, 'recovery'));
  if (!master) throw Error('Backup credentials required');
  try { return read(master); } finally { master.fill(0); }
}

function rawKey(master: Buffer) {
  const key = scoped(master, 'database');
  try { return '"x\'' + key.toString('hex') + '\'"'; }
  finally { key.fill(0); }
}

export class Vault {
  meta: Envelope | null = null;
  key: Buffer | null = null;
  private stage: string;
  constructor(private root: string, private Database: any, private nativeBinding: string) {
    this.stage = path.join(root, '.cybernotes-conversion');
  }
  private file(name: string) { return path.join(this.root, name); }
  private temp(name: string) { return path.join(this.stage, name); }

  // A rename never crosses volumes. Until COMMITTED exists, every moved original wins.
  recover() {
    const cleanup = this.stage + '-complete';
    if (fs.existsSync(cleanup)) fs.rmSync(cleanup, { recursive:true, force:true });
    if (fs.existsSync(this.stage)) {
      if (!fs.lstatSync(this.stage).isDirectory() || !fs.existsSync(this.temp('CONVERSION'))) {
        throw Error('Unknown conversion directory');
      }
      if (!fs.existsSync(this.temp('COMMITTED'))) {
        for (const item of items) {
          const old = this.temp('old-' + item);
          if (fs.existsSync(old)) {
            if (fs.existsSync(this.file(item))) fs.renameSync(this.file(item), this.temp('discard-' + item));
            fs.renameSync(old, this.file(item));
          } else if (item === header && fs.existsSync(this.temp('enabling')) && !fs.existsSync(this.temp(header))) {
            fs.rmSync(this.file(header), { force:true });
          }
        }
      }
      fs.renameSync(this.stage, cleanup);
      fs.rmSync(cleanup, { recursive:true, force:true });
    }
    this.meta = fs.existsSync(this.file(header)) ? JSON.parse(fs.readFileSync(this.file(header),'utf8')) : null;
    if (fs.existsSync(this.file(header)) && (!this.meta || this.meta.version !== 1 || !fs.existsSync(this.file(database)))) throw Error('Incomplete encrypted profile');
  }

  update(meta: Envelope) {
    const temp = this.file(header + '.part');
    fs.writeFileSync(temp, JSON.stringify(meta), {flush:true});
    fs.renameSync(temp,this.file(header));
    this.meta = meta;
  }

  forget() { this.key?.fill(0); this.key = null; }

  open(key: Buffer | null, file = this.file(database)) {
    const db = new this.Database(file, { nativeBinding:this.nativeBinding, fileMustExist:true });
    try {
      if (key) db.pragma('key = ' + rawKey(key));
      if (!db.pragma('cipher_version',{simple:true})) throw Error('SQLCipher unavailable');
      db.prepare('SELECT count(*) FROM sqlite_master').get();
      return db;
    } catch (error) { db.close(); throw error; }
  }

  convert(next: Envelope | null, nextKey: Buffer | null, passwordHash: string) {
    if (!!next !== !!nextKey || !!this.meta === !!next || (!!this.meta !== !!this.key)) throw Error('Invalid conversion');
    if (['-wal','-shm','-journal'].some(ext => fs.existsSync(this.file(database + ext)))) throw Error('Database still in use');
    fs.mkdirSync(this.stage);
    fs.writeFileSync(this.temp('CONVERSION'), '1', {flag:'wx',flush:true});
    try {
      if (!fs.lstatSync(this.file('images')).isDirectory()) throw Error('Unexpected image location');
      const source = this.open(this.key);
      const target = this.temp(database);
      try {
        // ATTACH inherits the source connection's no-create flag.
        fs.closeSync(fs.openSync(target, 'wx'));
        source.exec("ATTACH DATABASE '" + target.replace(/'/g, "''") + "' AS converted KEY " + (nextKey ? rawKey(nextKey) : "''"));
        source.prepare("SELECT sqlcipher_export('converted')").get();
        source.pragma('converted.user_version=' + source.pragma('user_version',{simple:true}));
        for (const {name} of source.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all()) {
          const table = '"' + name.replace(/"/g,'""') + '"';
          if (!source.prepare('SELECT (SELECT count(*) FROM main.'+table+') = (SELECT count(*) FROM converted.'+table+') AS ok').get().ok) throw Error('Incomplete transfer');
        }
        source.exec('DETACH DATABASE converted');
      } finally { source.close(); }
      const check = this.open(nextKey,target);
      try {
        if (check.pragma('integrity_check',{simple:true}) !== 'ok') throw Error('Database integrity failure');
        check.prepare("INSERT OR REPLACE INTO settings VALUES ('password_hash', ?)").run(passwordHash);
        check.exec("DELETE FROM settings WHERE key='recovery_code_hash'");
      } finally { check.close(); }

      fs.mkdirSync(this.temp('images'));
      for (const entry of fs.readdirSync(this.file('images'), {withFileTypes:true})) {
        if (!entry.isFile()) throw Error('Unexpected image directory entry');
        const bytes = fs.readFileSync(path.join(this.file('images'), entry.name));
        const converted = imageBytes((nextKey || this.key)!, entry.name, bytes, !!nextKey);
        const dest = path.join(this.temp('images'), entry.name);
        fs.writeFileSync(dest, converted, {flush:true});
        const stored = fs.readFileSync(dest);
        if (nextKey ? !imageBytes(nextKey,entry.name,stored,false).equals(bytes) : !stored.equals(converted)) throw Error('Image verification failed');
      }
      if (next) {
        fs.writeFileSync(this.temp(header), JSON.stringify(next), {flush:true});
        fs.writeFileSync(this.temp('enabling'), '', {flush:true});
      }
      for (const item of items) {
        if (fs.existsSync(this.file(item))) fs.renameSync(this.file(item), this.temp('old-' + item));
        if (fs.existsSync(this.temp(item))) fs.renameSync(this.temp(item),this.file(item));
      }
      fs.writeFileSync(this.temp('COMMITTED'), '', {flush:true});
    } finally { this.recover(); }
  }
}
