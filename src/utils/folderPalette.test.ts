import { describe, expect, it } from 'vitest';
import { FOLDER_COLORS } from './folderPalette';

describe('FOLDER_COLORS', () => {
  it('has 20 entries, the count the README advertises', () => {
    expect(FOLDER_COLORS).toHaveLength(20);
  });

  it('holds no duplicates, so two folders can never share a colour', () => {
    expect(new Set(FOLDER_COLORS).size).toBe(FOLDER_COLORS.length);
  });

  it('lists every colour as a lowercase six-digit hex value', () => {
    for (const color of FOLDER_COLORS) expect(color).toMatch(/^#[0-9a-f]{6}$/);
  });
});
