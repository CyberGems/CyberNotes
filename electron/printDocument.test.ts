import { describe, expect, it } from 'vitest';
import {
  PRINT_CONTENT_SECURITY_POLICY,
  PRINT_WINDOW_WEB_PREFERENCES,
  withPrintContentSecurityPolicy,
} from './printDocument';

describe('print document hardening', () => {
  it('inserts the CSP meta first inside an existing head', () => {
    const html = '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>x</title></head><body></body></html>';
    const result = withPrintContentSecurityPolicy(html);
    expect(result).toContain(`<meta http-equiv="Content-Security-Policy" content="${PRINT_CONTENT_SECURITY_POLICY}">`);
    expect(result.indexOf('Content-Security-Policy')).toBeLessThan(result.indexOf('<title>'));
  });

  it('prepends the CSP meta when there is no head element', () => {
    expect(withPrintContentSecurityPolicy('<p>hello</p>')).toMatch(/^<meta http-equiv="Content-Security-Policy"/);
  });

  it('disables JavaScript and Node in the hidden print window', () => {
    expect(PRINT_WINDOW_WEB_PREFERENCES).toMatchObject({
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      javascript: false,
    });
  });
});
