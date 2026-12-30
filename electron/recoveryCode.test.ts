import { describe, expect, it } from 'vitest';
import {
  RECOVERY_CODE_ALPHABET,
  formatRecoveryCode,
  normalizeRecoveryCode,
  randomByteSource,
} from './recoveryCode';

describe('recovery code formatting', () => {
  it('normalizes user input to the canonical alphabet', () => {
    expect(normalizeRecoveryCode(' abcd-efgh 2345 ')).toBe('ABCDEFGH2345');
    expect(normalizeRecoveryCode(null)).toBe('');
  });

  it('formats 16 characters in 4 groups of 4', () => {
    let byte = 0;
    const code = formatRecoveryCode(() => byte++ % 256);
    expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(code.replace(/-/g, '')).toHaveLength(16);
    for (const ch of code.replace(/-/g, '')) expect(RECOVERY_CODE_ALPHABET).toContain(ch);
  });

  it('rejects biased bytes instead of taking them modulo the alphabet length', () => {
    // 248 is the first byte >= 256 - (256 % alphabet.length); it must be skipped.
    const bytes = [248, ...Array.from({ length: 16 }, () => 0)];
    let i = 0;
    const code = formatRecoveryCode(() => bytes[i++]);
    expect(code).toBe('AAAA-AAAA-AAAA-AAAA');
  });

  it('maps bytes deterministically through the new alphabet', () => {
    let byte = 0;
    const code = formatRecoveryCode(() => byte++ % 256);
    const expected = Array.from({ length: 16 }, (_, i) => RECOVERY_CODE_ALPHABET[i % RECOVERY_CODE_ALPHABET.length]).join('');
    expect(code.replace(/-/g, '')).toBe(expected);
  });

  it('refills the buffer from a random source when it runs out', () => {
    const chunks = [Buffer.from([0]), Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])];
    const source = randomByteSource((size) => {
      expect(size).toBe(32);
      return chunks.shift() ?? Buffer.alloc(size);
    });
    expect(source()).toBe(0);
    const code = formatRecoveryCode(source);
    expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  });
});
