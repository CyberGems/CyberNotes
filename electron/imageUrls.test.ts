import { describe, expect, it } from 'vitest';
import {
  fromPortableImageRefs,
  hasLegacyImageUrls,
  normalizeImportedImageValue,
  parseImageUrl,
  toImageSchemeUrls,
  toPortableImageRefs,
} from './imageUrls';

describe('attached image URLs', () => {
  it('rewrites legacy file URLs in HTML and thumbnails to the app scheme', () => {
    const html = '<p><img class="editor-image" src="file:///C:/Users/CARLOS/AppData/Roaming/CyberNotes/images/abc-123.png"></p>';
    expect(toImageSchemeUrls(html)).toBe(
      '<p><img class="editor-image" src="cybernotes-image://images/abc-123.png"></p>',
    );
    expect(toImageSchemeUrls('file:///C:/Users/CARLOS/AppData/Roaming/CyberNotes/images/thumb_1.webp'))
      .toBe('cybernotes-image://images/thumb_1.webp');
  });

  it('leaves non-image file URLs and other protocols untouched', () => {
    const text = 'file:///C:/Users/CARLOS/Documents/report.pdf https://example.com/images/a.png data:image/png;base64,AAAA';
    expect(toImageSchemeUrls(text)).toBe(text);
    expect(hasLegacyImageUrls(text)).toBe(false);
  });

  it('rewrites image paths with raw spaces without swallowing a following URL', () => {
    const html = '<img src="file:///C:/Users/Carlos Smith/AppData/Roaming/CyberNotes/images/a.png">'
      + '<img src="file:///C:/Users/Carlos Smith/Documents/report.pdf">'
      + '<img src="https://example.com/images/b.png">';
    expect(toImageSchemeUrls(html)).toBe(
      '<img src="cybernotes-image://images/a.png">'
      + '<img src="file:///C:/Users/Carlos Smith/Documents/report.pdf">'
      + '<img src="https://example.com/images/b.png">',
    );
  });

  it('is idempotent and reports legacy references', () => {
    const legacy = '<img src="file:///C:/Users/CARLOS/AppData/Roaming/CyberNotes/images/a.png">';
    expect(hasLegacyImageUrls(legacy)).toBe(true);
    const canonical = toImageSchemeUrls(legacy);
    expect(canonical).toBe('<img src="cybernotes-image://images/a.png">');
    expect(toImageSchemeUrls(canonical)).toBe(canonical);
    expect(hasLegacyImageUrls(canonical)).toBe(false);
  });

  it('round-trips several images through the portable backup form', () => {
    const stored = '<img src="file:///C:/Users/John%20Doe/AppData/Roaming/CyberNotes/images/one.png">'
      + '<img src="cybernotes-image://images/two.jpg">';
    const seen: string[] = [];
    const portable = toPortableImageRefs(toImageSchemeUrls(stored), (name) => seen.push(name));
    expect(portable).toBe('<img src="images/one.png"><img src="images/two.jpg">');
    expect(seen).toEqual(['one.png', 'two.jpg']);
    expect(toPortableImageRefs('plain text')).toBe('plain text');
  });

  it('restores a backup payload back to canonical scheme references', () => {
    const stored = '<p><img class="editor-image" src="cybernotes-image://images/a.png"></p>';
    const portable = toPortableImageRefs(toImageSchemeUrls(stored));
    expect(portable).toBe('<p><img class="editor-image" src="images/a.png"></p>');
    const urls = new Map([['a.png', 'cybernotes-image://images/a.png']]);
    expect(fromPortableImageRefs(portable, urls)).toBe(stored);
    // Missing images keep their portable ref instead of inventing a URL.
    expect(fromPortableImageRefs(portable, new Map())).toBe(portable);
    // Already canonical references are not rewritten a second time.
    expect(fromPortableImageRefs(stored, urls)).toBe(stored);
  });

  it('normalizes an imported image setting and rejects unusable values', () => {
    const urls = new Map([['bg.png', 'cybernotes-image://images/bg.png']]);
    expect(normalizeImportedImageValue('images/bg.png', urls, 100_000)).toBe('cybernotes-image://images/bg.png');
    expect(normalizeImportedImageValue('cybernotes-image://images/bg.png', new Map(), 100_000))
      .toBe('cybernotes-image://images/bg.png');
    expect(normalizeImportedImageValue('', urls, 100_000)).toBe('');
    expect(normalizeImportedImageValue('data:image/png;base64,AAAA', urls, 100_000)).toBe('data:image/png;base64,AAAA');
    expect(normalizeImportedImageValue('https://example.com/bg.jpg', urls, 100_000)).toBe('https://example.com/bg.jpg');
    // Missing embedded images, unsafe URLs, oversized values and wrong types are rejected.
    expect(normalizeImportedImageValue('images/missing.png', urls, 100_000)).toBeNull();
    expect(normalizeImportedImageValue('javascript:alert(1)', urls, 100_000)).toBeNull();
    expect(normalizeImportedImageValue('cybernotes-image://images/..%2Fsecret.png', urls, 100_000)).toBeNull();
    expect(normalizeImportedImageValue('https://example.com/bg.jpg', urls, 10)).toBeNull();
    expect(normalizeImportedImageValue(42, urls, 100_000)).toBeNull();
  });

  it('parses only safe image names from scheme URLs', () => {
    expect(parseImageUrl('cybernotes-image://images/abc-123.png')).toBe('abc-123.png');
    expect(parseImageUrl('cybernotes-image://images/..%2Fsecret.png')).toBeNull();
    expect(parseImageUrl('cybernotes-image://images/..')).toBeNull();
    expect(parseImageUrl('cybernotes-image://other/abc.png')).toBeNull();
    expect(parseImageUrl('file:///C:/a/images/abc.png')).toBeNull();
  });
});
