export const PRINT_CONTENT_SECURITY_POLICY =
  "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:";

/**
 * Adds a restrictive CSP to the note HTML shown in the hidden print/PDF
 * window. The document has no preload and runs with javascript disabled, so
 * this is a second barrier against note HTML loading remote resources or
 * executing scripts during printing.
 */
export function withPrintContentSecurityPolicy(html: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${PRINT_CONTENT_SECURITY_POLICY}">`;
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (head) => `${head}\n  ${meta}`);
  }
  return `${meta}\n${html}`;
}

/** Locked-down preferences for the hidden print/PDF renderer window. */
export const PRINT_WINDOW_WEB_PREFERENCES = {
  sandbox: true,
  contextIsolation: true,
  nodeIntegration: false,
  webSecurity: true,
  javascript: false,
} as const;
