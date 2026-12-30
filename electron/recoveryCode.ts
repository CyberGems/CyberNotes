export const RECOVERY_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const RECOVERY_CODE_GROUPS = 4;
export const RECOVERY_CODE_GROUP_LEN = 4;

export function normalizeRecoveryCode(code: unknown): string {
  if (typeof code !== 'string') return '';
  return code.trim().toUpperCase().replace(/[^A-Z2-9]/g, '');
}

/**
 * Formats a recovery code without modulo bias. Only byte values below the
 * largest multiple of the alphabet length are accepted; rejected bytes are
 * skipped by drawing the next value from the supplied source.
 */
export function formatRecoveryCode(nextByte: () => number): string {
  const alphabetLen = RECOVERY_CODE_ALPHABET.length;
  const acceptLimit = 256 - (256 % alphabetLen);
  const nextChar = (): string => {
    for (;;) {
      const byte = nextByte();
      if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
        throw new RangeError('Recovery code byte source must return 0-255 integers');
      }
      if (byte < acceptLimit) return RECOVERY_CODE_ALPHABET[byte % alphabetLen];
    }
  };

  const groups: string[] = [];
  for (let g = 0; g < RECOVERY_CODE_GROUPS; g++) {
    let part = '';
    for (let k = 0; k < RECOVERY_CODE_GROUP_LEN; k++) part += nextChar();
    groups.push(part);
  }
  return groups.join('-');
}

/** Byte source backed by crypto.randomBytes, passed in from the main process. */
export function randomByteSource(randomBytes: (size: number) => Buffer): () => number {
  let buffer = randomBytes(32);
  let index = 0;
  return () => {
    if (index >= buffer.length) {
      buffer = randomBytes(32);
      index = 0;
    }
    return buffer[index++];
  };
}
