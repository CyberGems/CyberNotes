import { describe, expect, it } from 'vitest';
import { capitalizeDateWords } from './WelcomeGreeting';

describe('capitalizeDateWords', () => {
  it('capitalizes only the first letter of each word, keeping accents in place', () => {
    expect(capitalizeDateWords('mié, 16 dic')).toBe('Mié, 16 Dic');
    expect(capitalizeDateWords('lun, 1 ene')).toBe('Lun, 1 Ene');
    expect(capitalizeDateWords('Wed, Dec 16')).toBe('Wed, Dec 16');
  });
});
