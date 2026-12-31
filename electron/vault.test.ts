import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { Vault, decodeBackup, encodeBackup, imageBytes, unwrap, wrap, type Envelope } from './vault';

describe('encrypted storage', () => {
  const key = crypto.randomBytes(32);
  const password = 'correct password';
  const recovery = 'BCDE-FGHJ-KMNP-QRST';
  const meta: Envelope = {
    version:1, language:'en', theme:'graphite',
    password: wrap(key, password, 'password'),
    recovery: wrap(key, recovery, 'recovery'),
  };
  it('binds each key slot to its purpose', () => {
    expect(unwrap(meta, password, 'password')).toEqual(key);
    expect(unwrap(meta, recovery, 'recovery')).toEqual(key);
    expect(unwrap({...meta, password:meta.recovery}, recovery.replace(/-/g,''), 'password')).toBeNull();
    expect(unwrap(meta, 'wrong', 'password')).toBeNull();
  });
  it('authenticates image names and uses independent nonces', () => {
    const body = Buffer.from('image content');
    const box = imageBytes(key,'a.png',body,true);
    expect(imageBytes(key,'a.png',body,true)).not.toEqual(box);
    expect(imageBytes(key,'a.png',box,false)).toEqual(body);
    expect(() => imageBytes(key,'b.png',box,false)).toThrow();
    box[14] ^= 1;
    expect(() => imageBytes(key,'a.png',box,false)).toThrow();
  });
  it('authenticates backup metadata and restores with either original credential', () => {
    const payload = { notes:[{title:'Private note'}] };
    const data = encodeBackup(meta,key,payload);
    expect(data.includes('Private note')).toBe(false);
    expect(decodeBackup(data,null,password)).toEqual(payload);
    expect(decodeBackup(data,null,recovery)).toEqual(payload);
    expect(decodeBackup(data,key)).toEqual(payload);
    data[data.indexOf('graphite')] ^= 1;
    expect(() => decodeBackup(data,key)).toThrow();
  });
  it.each([false,true])('recovers a conversion after a crash, committed=%s', committed => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(),'cybernotes-convert-'));
    try {
      const stage = path.join(dir,'.cybernotes-conversion');
      fs.mkdirSync(stage);
      fs.writeFileSync(path.join(stage,'CONVERSION'),'1');
      fs.writeFileSync(path.join(stage,'old-cybernotes.db'),'before');
      fs.writeFileSync(path.join(stage,'enabling'),'');
      fs.mkdirSync(path.join(stage,'old-images'));
      fs.writeFileSync(path.join(stage,'old-images','one'),'before');
      fs.mkdirSync(path.join(dir,'images'));
      fs.writeFileSync(path.join(dir,'images','one'),'after');
      fs.writeFileSync(path.join(dir,'cybernotes.db'),'after');
      fs.writeFileSync(path.join(dir,'cybernotes.keys'),JSON.stringify(meta));
      if (committed) fs.writeFileSync(path.join(stage,'COMMITTED'),'');
      const vault = new Vault(dir,null,'');
      vault.recover();
      vault.recover();
      for (const name of ['cybernotes.db','images/one']) {
        expect(fs.readFileSync(path.join(dir,name),'utf8')).toBe(committed ? 'after' : 'before');
      }
      expect(!!vault.meta).toBe(committed);
    } finally { fs.rmSync(dir,{recursive:true,force:true}); }
  });
});
