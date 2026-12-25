import { formatDiagnosticReport } from '../../shared/diagnostics';
import type { Language } from '../languages';

/**
 * Copies the shared diagnostic report to the clipboard. The About dialog and
 * the More menu's Help flyout both call this helper, so the label and action
 * stay in one place.
 */
export async function copyDiagnosticInfo(language: Language): Promise<void> {
  const versions = await window.cyberNotesAPI.getVersions();
  await navigator.clipboard.writeText(formatDiagnosticReport(versions, language));
}
