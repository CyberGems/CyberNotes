import { describe, expect, it } from 'vitest';
import { isRenderedReleaseHtml } from './updaterNotes';

describe('isRenderedReleaseHtml', () => {
  it('detects HTML rendered from the releases Atom feed', () => {
    const rendered = '<h3>✨ Key Features &amp; Highlights</h3>\n<ul>\n<li>First highlight</li>\n</ul>';
    expect(isRenderedReleaseHtml(rendered)).toBe(true);
  });

  it('keeps raw markdown notes with inline HTML wrappers as markdown', () => {
    const raw = '<p align="center">\n  <img src="icon.png" alt="CyberNotes">\n</p>\n\n### Key Features & Highlights\n\n- First highlight\n';
    expect(isRenderedReleaseHtml(raw)).toBe(false);
  });

  it('ignores plain text notes', () => {
    expect(isRenderedReleaseHtml('- Improved notes')).toBe(false);
    expect(isRenderedReleaseHtml('')).toBe(false);
  });
});
