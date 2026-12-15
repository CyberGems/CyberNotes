import { describe, expect, it } from 'vitest';
import { foldSearchText, matchesNoteSearch } from './noteSearch';

describe('note search folding', () => {
  it('folds case and diacritics', () => {
    expect(foldSearchText('Auditoría')).toBe('auditoria');
    expect(foldSearchText('AUDITORÍA')).toBe('auditoria');
    expect(foldSearchText('añadir')).toBe('anadir');
    expect(foldSearchText('Straße')).toBe('strasse');
  });

  it('matches a title regardless of accents or case', () => {
    const note = { title: 'Haz una auditoría de la documentación', preview: '', content: '' };
    expect(matchesNoteSearch(note, foldSearchText('auditoria'), true)).toBe(true);
    expect(matchesNoteSearch(note, foldSearchText('AUDITORÍA'), true)).toBe(true);
    expect(matchesNoteSearch(note, foldSearchText('documentacion'), true)).toBe(true);
  });

  it('matches an empty note by its title', () => {
    const note = { title: 'Mi nota vacía', preview: '', content: '<p></p>' };
    expect(matchesNoteSearch(note, foldSearchText('nota vacia'), true)).toBe(true);
  });

  it('searches content only when the query has two or more trimmed characters', () => {
    const note = { title: 'Otra', preview: 'vista previa', content: 'contenido distinto' };
    expect(matchesNoteSearch(note, foldSearchText('xy'), false)).toBe(false);
    expect(matchesNoteSearch(note, foldSearchText('xy'), true)).toBe(false);
    expect(matchesNoteSearch(note, foldSearchText('contenido'), false)).toBe(false);
    expect(matchesNoteSearch(note, foldSearchText('contenido'), true)).toBe(true);
    expect(matchesNoteSearch(note, foldSearchText('vista'), false)).toBe(true);
  });

  it('matches everything for an empty query', () => {
    expect(matchesNoteSearch({ title: 'Cualquiera' }, '', true)).toBe(true);
  });
});
