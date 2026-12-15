import { describe, expect, it } from 'vitest';
import { parseDisplayImageUrl, toDisplayImageUrls, toStoredImageUrls } from './imageUrls';

const IMAGES = 'C:\\Users\\CARLOS\\AppData\\Roaming\\CyberNotes\\images';

describe('dev image URLs', () => {
  it('rewrites stored file URLs in HTML and thumbnails to the custom scheme', () => {
    const html = '<p><img class="editor-image" src="file:///C:/Users/CARLOS/AppData/Roaming/CyberNotes/images/abc-123.png"></p>';
    expect(toDisplayImageUrls(html, true)).toBe(
      '<p><img class="editor-image" src="cybernotes-image://images/abc-123.png"></p>',
    );
    expect(toDisplayImageUrls('file:///C:/Users/CARLOS/AppData/Roaming/CyberNotes/images/thumb_1.webp', true))
      .toBe('cybernotes-image://images/thumb_1.webp');
  });

  it('leaves non-image file URLs and other protocols untouched', () => {
    const text = 'file:///C:/Users/CARLOS/Documents/report.pdf https://example.com/images/a.png data:image/png;base64,AAAA';
    expect(toDisplayImageUrls(text, true)).toBe(text);
  });

  it('rewrites image paths with raw spaces without swallowing a following URL', () => {
    const html = '<img src="file:///C:/Users/Carlos Smith/AppData/Roaming/CyberNotes/images/a.png">'
      + '<img src="file:///C:/Users/Carlos Smith/Documents/report.pdf">'
      + '<img src="https://example.com/images/b.png">';
    expect(toDisplayImageUrls(html, true)).toBe(
      '<img src="cybernotes-image://images/a.png">'
      + '<img src="file:///C:/Users/Carlos Smith/Documents/report.pdf">'
      + '<img src="https://example.com/images/b.png">',
    );
  });

  it('is a no-op when disabled (packaged app keeps file URLs)', () => {
    const html = '<img src="file:///C:/Users/CARLOS/AppData/Roaming/CyberNotes/images/a.png">';
    expect(toDisplayImageUrls(html, false)).toBe(html);
    expect(toStoredImageUrls('cybernotes-image://images/a.png', IMAGES, false)).toBe('cybernotes-image://images/a.png');
  });

  it('restores stored file URLs before writing to the database', () => {
    const html = '<img src="cybernotes-image://images/abc-123.png">';
    expect(toStoredImageUrls(html, IMAGES, true)).toBe(
      '<img src="file:///C:/Users/CARLOS/AppData/Roaming/CyberNotes/images/abc-123.png">',
    );
  });

  it('round-trips several images and paths with spaces', () => {
    const stored = '<img src="file:///C:/Users/John%20Doe/AppData/Roaming/CyberNotes/images/one.png">'
      + '<img src="file:///C:/Users/John%20Doe/AppData/Roaming/CyberNotes/images/two.jpg">';
    const display = toDisplayImageUrls(stored, true);
    expect(display).toContain('cybernotes-image://images/one.png');
    expect(display).toContain('cybernotes-image://images/two.jpg');
    expect(toStoredImageUrls(display, IMAGES, true)).toContain('file:///C:/Users/CARLOS/AppData/Roaming/CyberNotes/images/one.png');
  });

  it('parses only safe image names from display URLs', () => {
    expect(parseDisplayImageUrl('cybernotes-image://images/abc-123.png')).toBe('abc-123.png');
    expect(parseDisplayImageUrl('cybernotes-image://images/..%2Fsecret.png')).toBeNull();
    expect(parseDisplayImageUrl('cybernotes-image://images/..')).toBeNull();
    expect(parseDisplayImageUrl('cybernotes-image://other/abc.png')).toBeNull();
    expect(parseDisplayImageUrl('file:///C:/a/images/abc.png')).toBeNull();
  });
});
