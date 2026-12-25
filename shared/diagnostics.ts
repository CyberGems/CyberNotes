/**
 * Shared diagnostic report used by the About dialog and the Help menus.
 *
 * The renderer builds it from `app:getVersions` and the tray action builds it
 * from the same Electron facts in the main process, so both copy identically.
 */
export interface DiagnosticVersions {
  app: string;
  electron: string;
  chrome: string;
  node: string;
  platform: string;
  arch: string;
  osRelease: string;
}

export function platformLabel(platform: string): string {
  if (platform === 'win32') return 'Windows';
  if (platform === 'darwin') return 'macOS';
  if (platform === 'linux') return 'Linux';
  return platform;
}

export function formatDiagnosticReport(
  versions: DiagnosticVersions,
  language: string
): string {
  return [
    `CyberNotes ${versions.app}`,
    `Electron: ${versions.electron}`,
    `Chrome: ${versions.chrome}`,
    `Node: ${versions.node}`,
    `OS: ${platformLabel(versions.platform)} ${versions.osRelease} (${versions.arch})`,
    `Locale: ${language}`,
  ].join('\n');
}
