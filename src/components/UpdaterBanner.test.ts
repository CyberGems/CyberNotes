import { describe, it, expect } from 'vitest';
import { releaseNotesHighlights } from './UpdaterBanner';

const RENDERED_HTML_NOTES = `<p align="center">
<a target="_blank" rel="noopener noreferrer nofollow" href="https://raw.githubusercontent.com/CyberGems/CyberNotes/main/public/icon.png"><img src="https://raw.githubusercontent.com/CyberGems/CyberNotes/main/public/icon.png" width="120" alt="CyberNotes" style="max-width: 100%;"></a>
</p>
<h2>📰 CyberNotes v1.12.0: Release Notes</h2>
<h3>🚀 What's new in this release</h3>
<p>Word-style font controls arrive in the editor and floating notes.</p>
<h3>✨ Key Features &amp; Highlights</h3>
<ul>
<li>🪟 <strong>Floating sticky notes</strong>: independent always-on-top stickies.</li>
<li>🗂️ <strong>Organization</strong>: tabs, folders and note list.</li>
</ul>
<h3>📦 Downloads &amp; Packages</h3>`;

const RAW_MARKDOWN_NOTES = `<p align="center">
  <img src="https://raw.githubusercontent.com/CyberGems/CyberNotes/main/public/icon.png" width="120" alt="CyberNotes">
</p>

## CyberNotes v1.12.0: Release Notes

### What's new in this release

Word-style font controls arrive in the editor and floating notes.

### Key Features & Highlights

- Floating sticky notes with [docs](https://example.com/docs)
- Organization: tabs, folders and note list

### Downloads & Packages`;

describe('releaseNotesHighlights', () => {
  it('never leaks HTML tags, attributes or bare URLs', () => {
    const items = releaseNotesHighlights(RENDERED_HTML_NOTES);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item).not.toMatch(/[<>]/);
      expect(item).not.toMatch(/https?:\/\//);
      expect(item).not.toMatch(/align=|target=|href=/);
    }
    console.log('HTML peek:', JSON.stringify(items));
  });

  it('extracts bullets from raw template markdown', () => {
    const items = releaseNotesHighlights(RAW_MARKDOWN_NOTES);
    expect(items.length).toBe(2);
    expect(items[0]).toContain('Floating sticky notes');
    expect(items[0]).not.toContain('**');
    expect(items[1]).toContain('Organization');
    expect(items.some((i) => /[<>]/.test(i))).toBe(false);
  });

  it('keeps link text and drops the URL', () => {
    const items = releaseNotesHighlights('### Highlights\n\n- See the [docs](https://example.com/docs) page\n');
    expect(items[0]).toBe('See the docs page');
  });

  it('returns empty on blank input', () => {
    expect(releaseNotesHighlights(undefined)).toEqual([]);
    expect(releaseNotesHighlights('')).toEqual([]);
  });

  const BILINGUAL_NOTES = `## CyberNotes v1.13.0: Release Notes

### What's new in this release

English summary paragraph.

### Key Features & Highlights

- English first feature with [docs](https://example.com/docs)
- English second feature

<details>
<summary><b>🇪🇸 Ver notas de la versión en Español</b></summary>

### Novedades de esta versión

Resumen en español.

### Novedades destacadas

- Primera novedad en español
- Segunda novedad en español

</details>

### Downloads & Packages`;

  it('shows the Spanish block when language is es', () => {
    const items = releaseNotesHighlights(BILINGUAL_NOTES, 'es');
    expect(items.length).toBe(2);
    expect(items[0]).toContain('Primera novedad');
    expect(items[1]).toContain('Segunda novedad');
    expect(items.some((i) => /english/i.test(i))).toBe(false);
  });

  it('excludes the Spanish block when language is en', () => {
    const items = releaseNotesHighlights(BILINGUAL_NOTES, 'en');
    expect(items.length).toBe(2);
    expect(items[0]).toBe('English first feature with docs');
    expect(items[1]).toContain('English second feature');
    expect(items.some((i) => /español|novedad/i.test(i))).toBe(false);
  });

  // The GitHub release body only publishes English plus a Spanish details
  // block, so the other shipped languages necessarily read the English notes.
  it.each(['de', 'fr', 'it', 'pt'] as const)('reads the English notes for %s without the Spanish block', (language) => {
    const items = releaseNotesHighlights(BILINGUAL_NOTES, language);
    expect(items.length).toBe(2);
    expect(items[0]).toBe('English first feature with docs');
    expect(items.some((i) => /español|novedad/i.test(i))).toBe(false);
  });

  it('falls back to English notes for es when no Spanish block exists', () => {
    const items = releaseNotesHighlights(RAW_MARKDOWN_NOTES, 'es');
    expect(items.length).toBe(2);
    expect(items[0]).toContain('Floating sticky notes');
  });

  const RENDERED_BILINGUAL_NOTES = `<h2>📰 CyberNotes v1.21.0: Release Notes</h2>
<h3>🚀 What's new in this release</h3>
<p>English summary paragraph.</p>
<h3>✨ Key Features &amp; Highlights</h3>
<ul>
<li>⌨️ <strong>First English feature</strong>: with <code>Ctrl+/</code>.</li>
<li>🔒 <strong>Second English feature</strong>: more details.</li>
</ul>
<details>
<summary><b>🇪🇸 Ver notas de la versión en Español</b></summary>
<h3>🚀 Novedades de esta versión</h3>
<p>Resumen en español.</p>
<h3>✨ Novedades destacadas</h3>
<ul>
<li>⌨️ <strong>Primera novedad</strong>: con <code>Ctrl+/</code>.</li>
<li>🔒 <strong>Segunda novedad</strong>: más detalles.</li>
</ul>
<h3>ℹ️ Antes de instalar</h3>
<ul>
<li><strong>Windows:</strong> esta versión aún no está firmada.</li>
</ul>
</details>
<h3>ℹ️ Before you install</h3>
<ul>
<li><strong>Windows:</strong> this release is not code-signed yet.</li>
</ul>`;

  it('reads every highlight from HTML rendered notes without the summary or install bullets', () => {
    const es = releaseNotesHighlights(RENDERED_BILINGUAL_NOTES, 'es');
    expect(es).toEqual(['⌨️ Primera novedad: con Ctrl+/.', '🔒 Segunda novedad: más detalles.']);
    const en = releaseNotesHighlights(RENDERED_BILINGUAL_NOTES, 'en');
    expect(en).toEqual(['⌨️ First English feature: with Ctrl+/.', '🔒 Second English feature: more details.']);
    for (const item of [...es, ...en]) {
      expect(item).not.toMatch(/Resumen|Summary|Windows|Antes de instalar|Before you install|Novedades de esta/);
    }
  });

  it('drops the install notice from raw markdown notes', () => {
    const notes = `### ✨ Key Features & Highlights

- First real highlight
- Second real highlight

### ℹ️ Before you install

- **Windows:** this release is not code-signed yet.`;
    expect(releaseNotesHighlights(notes, 'en')).toEqual(['First real highlight', 'Second real highlight']);
  });
});
