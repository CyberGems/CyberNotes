/**
 * Renderer logging that stays quiet in packaged builds unless the user opts
 * into diagnostics with `localStorage.cybernotes_debug = 'true'`. Development
 * and tests keep printing to the console, where the output is useful.
 */
function isLoggingEnabled(): boolean {
  try {
    return !import.meta.env.PROD || localStorage.getItem('cybernotes_debug') === 'true';
  } catch {
    return true;
  }
}

export function logError(...args: unknown[]): void {
  if (isLoggingEnabled()) console.error(...args);
}

export function logWarn(...args: unknown[]): void {
  if (isLoggingEnabled()) console.warn(...args);
}
