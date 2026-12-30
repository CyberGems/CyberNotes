import { describe, expect, it } from 'vitest';
import {
  normalizeNoteTimestamps,
  parseFolderInput,
  parseStickyConfigInput,
  toImageBuffer,
} from './ipcValidation';

const validFolder = {
  id: 'folder-1',
  name: 'Work',
  icon: 'briefcase',
  color: '#7c3aed',
  sort_order: 0,
  created_at: '2026-12-30T00:00:00.000Z',
};

describe('IPC input validation', () => {
  it('accepts a valid folder and rejects malformed or missing fields', () => {
    expect(parseFolderInput(validFolder)).toEqual(validFolder);
    expect(parseFolderInput(null)).toBeNull();
    expect(parseFolderInput({})).toBeNull();
    expect(parseFolderInput({ ...validFolder, name: '   ' })).toBeNull();
    expect(parseFolderInput({ ...validFolder, sort_order: Number.NaN })).toBeNull();
    expect(parseFolderInput({ ...validFolder, id: 'x'.repeat(101) })).toBeNull();
  });

  it('accepts sparse sticky patches and rejects wrong types', () => {
    expect(parseStickyConfigInput({})).toEqual({});
    expect(parseStickyConfigInput({ opacity: 0.8, pinned_top: true })).toEqual({ opacity: 0.8, pinned_top: true });
    expect(parseStickyConfigInput(null)).toBeNull();
    expect(parseStickyConfigInput({ opacity: '0.8' })).toBeNull();
    expect(parseStickyConfigInput({ pinned_top: 1 })).toBeNull();
    expect(parseStickyConfigInput({ zoom: Number.POSITIVE_INFINITY })).toBeNull();
  });

  it('accepts only byte-sized image buffers and unsigned byte views', () => {
    expect(toImageBuffer(new ArrayBuffer(2))).toEqual(Buffer.from([0, 0]));
    expect(toImageBuffer(new Uint8Array([1, 2]))).toEqual(Buffer.from([1, 2]));
    expect(toImageBuffer(new DataView(new ArrayBuffer(4)))).toBeNull();
    expect(toImageBuffer(new Int32Array([1, 2]))).toBeNull();
    expect(toImageBuffer('not bytes')).toBeNull();
  });

  it('fills missing or invalid note timestamps instead of throwing', () => {
    const now = '2026-12-30T12:00:00.000Z';
    expect(normalizeNoteTimestamps({ created_at: 'c', updated_at: 'u' }, now)).toEqual({ created_at: 'c', updated_at: 'u' });
    expect(normalizeNoteTimestamps({}, now)).toEqual({ created_at: now, updated_at: now });
    expect(normalizeNoteTimestamps({ created_at: 42, updated_at: '' }, now)).toEqual({ created_at: now, updated_at: now });
    expect(normalizeNoteTimestamps({ created_at: 'c', updated_at: null }, now)).toEqual({ created_at: 'c', updated_at: now });
  });
});
