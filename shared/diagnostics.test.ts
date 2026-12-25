import { describe, expect, it } from 'vitest';
import { formatDiagnosticReport, platformLabel } from './diagnostics';

describe('diagnostic report', () => {
  it('formats the same report in every surface', () => {
    const report = formatDiagnosticReport(
      {
        app: '1.21.0',
        electron: '42.11.18',
        chrome: '142.0.0.0',
        node: '22.0.0',
        platform: 'win32',
        arch: 'x64',
        osRelease: '10.0.19045',
      },
      'es'
    );
    expect(report).toBe(
      [
        'CyberNotes 1.21.0',
        'Electron: 42.11.18',
        'Chrome: 142.0.0.0',
        'Node: 22.0.0',
        'OS: Windows 10.0.19045 (x64)',
        'Locale: es',
      ].join('\n')
    );
  });

  it('maps the supported platforms and keeps unknown ones', () => {
    expect(platformLabel('win32')).toBe('Windows');
    expect(platformLabel('darwin')).toBe('macOS');
    expect(platformLabel('linux')).toBe('Linux');
    expect(platformLabel('freebsd')).toBe('freebsd');
  });
});
