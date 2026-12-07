/**
 * The folder colour palette. It lives in its own module because both the
 * picker (Sidebar) and the duplicate check (MainApp) read it: a second copy in
 * MainApp drifted, repeating `#06b6d4` and dropping `#e2e8f0`, and the README
 * promised a uniqueness the code could not enforce.
 */
export const FOLDER_COLORS: string[] = [
  '#7c3aed', '#06b6d4', '#10b981', '#f59e0b',
  '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6',
  '#3b82f6', '#d946ef', '#f97316', '#e2e8f0',
  '#84cc16', '#0891b2', '#7c2d12', '#831843',
  '#4c0519', '#3730a3', '#1e40af', '#0d9488',
];
