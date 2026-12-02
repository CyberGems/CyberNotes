import { factoryNoteTexts } from './factoryNotes.catalog';

export interface FactoryNote {
  id: string;
  title: string;
  content: string;
  preview: string;
  folderId: string | null;
  pinned: number;
  floating?: boolean;
}

/** Templates for a new profile or an explicit restoration, never a migration of user notes. */
export function getFactoryNotes(language: string): FactoryNote[] {
  const text = factoryNoteTexts(language);
  return [
    { id: 'welcome-note', folderId: 'folder-getting-started', pinned: 1, ...text['welcome-note'] },
    { id: 'quickstart-note', folderId: 'folder-getting-started', pinned: 0, ...text['quickstart-note'] },
    { id: 'cybergems-suite-note', folderId: 'folder-cybergems', pinned: 0, ...text['cybergems-suite-note'] },
    { id: 'floating-demo-note', folderId: null, pinned: 0, floating: true, ...text['floating-demo-note'] },
  ];
}
