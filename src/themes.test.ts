// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { ACCENTS, BRAND_ICON_PALETTES, COLOR_INTENSITY_SCALE, COLOR_INTENSITY_TOP_CALIBRATION, DEFAULT_COLOR_INTENSITY, MIN_COLOR_INTENSITY_MULTIPLIER, normalizeAccentId, applyThemeVars, DEFAULT_THEME, getAccentSwatchColor, getPreviewColor, getThemeVars, migrateColorIntensity, normalizeColorIntensity, normalizeThemeId, resolveStoredColorIntensity, THEMES } from './themes';

function saturation(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const l = (max + min) / 2;
  const d = max - min;
  return Math.round((l > 0.5 ? d / (2 - max - min) : d / (max + min)) * 100);
}

describe('suite themes', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('style');
    delete document.documentElement.dataset.theme;
  });

  it('offers exactly CyberNotes, Gray and Light with matching Spanish names', () => {
    expect(THEMES.map(theme => [theme.id, theme.nameEs, theme.nameEn])).toEqual([
      ['cyber-dark', 'CyberNotes', 'CyberNotes'], ['graphite', 'Gris', 'Gray'], ['light', 'Claro', 'Light'],
    ]);
    expect(DEFAULT_THEME).toBe('cyber-dark');
  });

  it.each(['midnight', 'forest', 'neon', 'unknown', '', null, undefined])('normalizes retired or missing preference %s to the default', value => {
    expect(normalizeThemeId(value)).toBe(DEFAULT_THEME);
  });

  it.each(['cyber-dark', 'graphite', 'light'])('preserves the supported preference %s', id => {
    expect(normalizeThemeId(id)).toBe(id);
  });

  it.each([0, 50, 100])('keeps Gray neutral with Silver at color intensity %s', intensity => {
    applyThemeVars('graphite', intensity, 'silver');
    const vars = THEMES.find(theme => theme.id === 'graphite')!.vars;
    for (const key of Object.keys(vars)) {
      // --danger, --success, --warning and --brand-accent are the deliberate
      // semantic exceptions over monochrome Gray.
      if (key.startsWith('--danger') || key.startsWith('--success') || key.startsWith('--warning') || key === '--brand-accent') continue;
      const value = document.documentElement.style.getPropertyValue(key);
      if (/^#[0-9a-f]{6}$/i.test(value)) {
        expect(value.slice(1, 3), key).toBe(value.slice(3, 5));
        expect(value.slice(3, 5), key).toBe(value.slice(5, 7));
      } else if (/^(?:rgba?\()?\d+,\d+,\d+/.test(value)) {
        const channels = value.match(/\d+/g)!;
        expect(channels[0], key).toBe(channels[1]);
        expect(channels[1], key).toBe(channels[2]);
      }
    }
    expect(document.documentElement.style.getPropertyValue('--brand-accent')).toBe('#00d4ff');
    expect(getPreviewColor('graphite', intensity)).toBe('#a8a8a8');
    expect(vars['--danger']).toBe('#d97777');
    expect(vars['--danger-rgb']).toBe('217,119,119');
    expect(vars['--success-rgb']).toBe('127,174,142');
    expect(vars['--warning-rgb']).toBe('194,162,107');
    expect(vars['--success-rgb']).not.toBe(vars['--warning-rgb']);
  });

  it('resets every theme token and native color scheme when switching themes', () => {
    const keys = Object.keys(THEMES[0].vars).sort();
    for (const theme of THEMES) expect(Object.keys(theme.vars).sort()).toEqual(keys);
    for (const id of ['light', 'graphite', 'cyber-dark', 'light']) {
      applyThemeVars(id);
      const theme = THEMES.find(theme => theme.id === id)!;
      expect(document.documentElement.dataset.theme).toBe(id);
      expect(document.documentElement.style.colorScheme).toBe(theme.colorScheme);
      expect(document.documentElement.style.getPropertyValue('--update-rgb')).toBe(theme.vars['--update-rgb']);
      expect(document.documentElement.style.getPropertyValue('--badge-color-share')).toBe(theme.vars['--badge-color-share']);
    }
    applyThemeVars('forest');
    expect(document.documentElement.dataset.theme).toBe(DEFAULT_THEME);
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('provides the same palette to independent windows without changing the renderer theme', () => {
    applyThemeVars('light');
    for (const theme of THEMES) {
      for (const intensity of [0, 50, 100]) {
        const vars = getThemeVars(theme.id, intensity);
        expect(document.documentElement.dataset.theme).toBe('light');
        applyThemeVars(theme.id, intensity);
        for (const [key, value] of Object.entries(vars)) {
          expect(document.documentElement.style.getPropertyValue(key), key).toBe(value);
        }
        applyThemeVars('light');
      }
    }
  });

  it('keeps the original dark tokens for tab hover and block wrappers', () => {
    const dark = getThemeVars('cyber-dark');
    expect(dark['--tab-hover-bg']).toBe('rgba(255,255,255,0.05)');
    expect(dark['--tab-hover-border']).toBe('rgba(255,255,255,0.15)');
    expect(dark['--block-surface']).toBe(dark['--bg-surface']);
    expect(dark['--block-border']).toBe(dark['--border']);
  });

  it('gives the light theme a visible tab hover outline and distinct quote/code wrappers', () => {
    const light = getThemeVars('light');
    expect(light['--tab-hover-border']).toBe('#a6abbb');
    expect(light['--tab-hover-border']).not.toBe(light['--border']);
    expect(light['--block-surface']).not.toBe(light['--bg-editor']);
    expect(light['--block-border']).not.toBe(light['--border']);
  });

  it('tints the light note list column between the sidebar and the editor', () => {
    const light = getThemeVars('light');
    expect(light['--bg-notelist']).toBe('#f6f7fb');
    expect(light['--bg-notelist']).not.toBe(light['--bg-editor']);
    expect(light['--bg-notelist']).not.toBe(light['--bg-sidebar']);
    expect(light['--bg-notelist-glass']).toBe('rgba(246,247,251,0.7)');
  });

  it('tints the startup loader with the selected theme and accent', () => {
    for (const theme of THEMES) {
      const vars = getThemeVars(theme.id);
      expect(vars['--loader-bg'], theme.id).toContain('var(--accent)');
      expect(vars['--preloader-accent'], theme.id).toBe('var(--accent)');
      expect(vars['--preloader-accent-light'], theme.id).toBe('var(--accent-light)');
      expect(vars['--preloader-title-end'], theme.id).toBe('var(--accent-light)');
      for (const key of Object.keys(vars).filter(key => /^--(?:loader|preloader)-/.test(key))) {
        expect(vars[key], `${theme.id}/${key}`).not.toMatch(/#(?:6366f1|818cf8|c7d2fe|e8e5f2|6c63e6|968fff)\b|rgba\(99,\s*102,\s*241/i);
      }
    }
  });

  it.each([0, 50, 100])('keeps the original fixed CyberNotes control colors at intensity %s', intensity => {
    const vars = getThemeVars('cyber-dark', intensity);
    expect(vars['--switch-off-bg']).toBe('#5e6672');
    expect(vars['--switch-off-thumb']).toBe('#12161e');
    expect(vars['--danger']).toBe('#ef4444');
    expect(vars['--loader-edge']).toBe('#08090e');
    expect(vars['--loader-ring-track']).toBe('rgba(255,255,255,0.06)');
  });

  it.each(['cyber-dark', 'graphite', 'light'])('changes only the accent family with intensity in %s', theme => {
    const base = THEMES.find(item => item.id === theme)!;
    const low = getThemeVars(theme, 0, 'blue');
    const high = getThemeVars(theme, 100, 'blue');
    expect(getThemeVars(theme, DEFAULT_COLOR_INTENSITY, 'blue')['--accent']).toBe(high['--accent']);
    expect(low['--accent']).not.toBe(high['--accent']);
    for (const intensity of [0, 50, 100]) {
      const vars = getThemeVars(theme, intensity, 'blue');
      for (const key of ['--bg-app', '--bg-sidebar', '--bg-editor', '--bg-surface', '--border', '--text-primary', '--danger', '--switch-off-bg', '--brand-base']) {
        expect(vars[key], `${theme}/${intensity}/${key}`).toBe(getThemeVars(theme, 0, 'blue')[key]);
      }
      expect(vars['--bg-app'], `${theme}/${intensity}`).toBe(base.vars['--bg-app']);
    }
  });

  it.each(['cyber-dark', 'graphite', 'light'])('calibrates slider 100 to the shared scale 85 saturation in %s', theme => {
    const accent = ACCENTS.find(item => item.id === 'blue')!;
    const top = saturation(getThemeVars(theme, 100, accent.id)['--accent']);
    expect(top).toBe(Math.round(saturation(accent.color) * (MIN_COLOR_INTENSITY_MULTIPLIER + COLOR_INTENSITY_TOP_CALIBRATION * (1 - MIN_COLOR_INTENSITY_MULTIPLIER))));
    if (theme === 'graphite') expect(getPreviewColor(theme, 100)).toBe(THEMES.find(item => item.id === theme)!.preview);
    else expect(getPreviewColor(theme, 100)).not.toBe(THEMES.find(item => item.id === theme)!.preview);
  });

  it('paints accent swatches with the live accent for the active theme and intensity', () => {
    for (const theme of THEMES) {
      for (const accent of ACCENTS) {
        expect(getAccentSwatchColor(theme.id, 100, accent.id)).toBe(getThemeVars(theme.id, 100, accent.id)['--accent']);
        const soft = getAccentSwatchColor(theme.id, 0, accent.id);
        expect(soft).toBe(getThemeVars(theme.id, 0, accent.id)['--accent']);
        if (accent.id !== 'silver') expect(soft, `${theme.id}/${accent.id}`).not.toBe(getAccentSwatchColor(theme.id, 100, accent.id));
      }
    }
  });

  it('keeps the primary hover button lighter or equal to the base in every theme, accent and intensity', () => {
    const luminance = (hex: string) => [1, 3, 5].map(i => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    for (const theme of ['cyber-dark', 'graphite', 'light']) {
      for (const accent of ACCENTS) {
        for (const intensity of [0, 50, 100]) {
          const vars = getThemeVars(theme, intensity, accent.id);
          expect(luminance(vars['--primary-fill-hover']), `${theme}/${accent.id}/${intensity}`)
            .toBeGreaterThanOrEqual(luminance(vars['--primary-fill']) - 0.0001);
        }
      }
    }
  });

  it('keeps accent text contrast against every surface stable at every intensity', () => {
    const luminance = (hex: string) => [1, 3, 5].map(i => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (a: string, b: string) => {
      const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (high + 0.05) / (low + 0.05);
    };
    const surfaceKeys = ['--bg-app', '--bg-sidebar', '--bg-notelist', '--bg-editor', '--bg-surface', '--bg-modal', '--bg-input'];
    for (const theme of THEMES) {
      for (const accent of ACCENTS) {
        const base = getThemeVars(theme.id, 100, accent.id);
        for (const intensity of [0, 50]) {
          const vars = getThemeVars(theme.id, intensity, accent.id);
          for (const key of ['--text-accent', '--accent-light']) {
            for (const surfaceKey of surfaceKeys) {
              const surface = theme.vars[surfaceKey];
              if (!/^#[0-9a-f]{6}$/i.test(surface)) continue;
              expect(contrast(vars[key], surface), `${theme.id}/${accent.id}/${intensity}/${key}/${surfaceKey}`)
                .toBeGreaterThanOrEqual(contrast(base[key], surface) - 0.15);
            }
          }
        }
      }
    }
  });
});

describe('color intensity scale', () => {
  it('defaults to 100 and rounds or clamps stored values to the five point step', () => {
    expect(DEFAULT_COLOR_INTENSITY).toBe(100);
    expect(normalizeColorIntensity(undefined)).toBe(100);
    expect(normalizeColorIntensity('62')).toBe(60);
    expect(normalizeColorIntensity(140)).toBe(100);
    expect(normalizeColorIntensity(-5)).toBe(0);
  });

  it('migrates the retired 50 = identity scale once', () => {
    expect(migrateColorIntensity('50')).toBe(100);
    expect(migrateColorIntensity('30')).toBe(70);
    expect(migrateColorIntensity('80')).toBe(100);
    expect(resolveStoredColorIntensity('50', null)).toBe(100);
    expect(resolveStoredColorIntensity('30', undefined)).toBe(70);
    expect(resolveStoredColorIntensity('50', COLOR_INTENSITY_SCALE)).toBe(50);
    expect(resolveStoredColorIntensity(null, null)).toBe(100);
    expect(resolveStoredColorIntensity('', null)).toBe(100);
  });

  it('turns the previous 85 level into the calibrated 100', () => {
    expect(resolveStoredColorIntensity('85', '2')).toBe(100);
    expect(resolveStoredColorIntensity('100', '2')).toBe(100);
    expect(resolveStoredColorIntensity('50', '2')).toBe(60);
    expect(resolveStoredColorIntensity('0', '2')).toBe(0);
    expect(resolveStoredColorIntensity('85', COLOR_INTENSITY_SCALE)).toBe(85);
  });
});

describe('accent palettes', () => {
  it('uses Cyan by default, keeps Blue second, and offers Silver last', () => {
    expect(ACCENTS).toHaveLength(10);
    expect(ACCENTS[0]).toEqual({ id: 'cyan', color: '#00d4ff' });
    expect(ACCENTS[1]).toEqual({ id: 'blue', color: '#4d8dff' });
    expect(ACCENTS[ACCENTS.length - 1]).toEqual({ id: 'silver', color: '#a8a8a8' });
    expect(normalizeAccentId('default')).toBe('cyan');
    expect(getThemeVars('cyber-dark')['--accent']).toBe(getThemeVars('cyber-dark', 100, 'cyan')['--accent']);
    // The ids that left the set resolve to their successor instead of falling back.
    expect(normalizeAccentId('indigo')).toBe('violet');
    expect(normalizeAccentId('orange')).toBe('amber');
    expect(normalizeAccentId('mint')).toBe('green');
  });
  it('falls back safely for missing or invalid saved accents', () => {
    for (const value of [null, undefined, '', '#ff0000', 'unknown']) {
      expect(normalizeAccentId(value)).toBe('cyan');
      expect(getThemeVars('cyber-dark', 100, value)).toEqual(getThemeVars('cyber-dark'));
    }
  });
  it('keeps every pair of accents visibly apart', () => {
    // The colour is the whole control, so a pair that differs only in name is
    // a trap. The floor is the one SUITE-TINTS.md sets (CIE Lab distance 20).
    const lab = (hex: string) => {
      const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
      const [r, g, b] = rgb.map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
      const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
      return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
    };
    for (let i = 0; i < ACCENTS.length; i++) {
      for (let j = i + 1; j < ACCENTS.length; j++) {
        const a = lab(ACCENTS[i].color);
        const b = lab(ACCENTS[j].color);
        const distance = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        expect(distance, `${ACCENTS[i].id}/${ACCENTS[j].id} are only ${distance.toFixed(1)} apart`).toBeGreaterThanOrEqual(20);
      }
    }
  });
  it('applies chromatic accents on Gray while preserving neutral surfaces and Silver monochrome', () => {
    const silverGray = getThemeVars('graphite', 100, 'silver');
    expect(silverGray['--accent']).toBe('#a8a8a8');
    expect(silverGray['--text-accent']).toBe('#c7c7c7');
    for (const accent of ACCENTS) {
      const grayVars = getThemeVars('graphite', 100, accent.id);
      expect(grayVars['--bg-app']).toBe('#1a1a1a');
      expect(grayVars['--bg-sidebar']).toBe('#121212');
      expect(grayVars['--bg-surface']).toBe('#242424');
      expect(grayVars['--border']).toBe('#484848');
      if (accent.id !== 'silver') {
        expect(grayVars['--accent']).not.toBe(silverGray['--accent']);
        expect(saturation(grayVars['--accent'])).toBeGreaterThan(0);
      }
      for (const theme of THEMES) {
        applyThemeVars(theme.id, 100, accent.id);
        applyThemeVars(theme.id, 100, 'default');
        expect(document.documentElement.style.getPropertyValue('--accent')).toBe(getThemeVars(theme.id, 100)['--accent']);
      }
    }
  });
  it('adapts every accent across all three themes with readable buttons, constant branding, and neutral Silver', () => {
    const luminance = (hex: string) => [1, 3, 5].map(i => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
    }).reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
    for (const theme of ['cyber-dark', 'graphite', 'light']) for (const accent of ACCENTS) for (const intensity of [0, 50, 100]) {
      const vars = getThemeVars(theme, intensity, accent.id);
      if (accent.id !== 'cyan') expect(vars['--accent']).not.toBe(getThemeVars(theme, intensity)['--accent']);
      expect(vars['--bg-app']).toBe(getThemeVars(theme, intensity)['--bg-app']);
      expect(vars['--brand-accent']).toBe(theme === 'light' ? '#007a99' : '#00d4ff');
      if (accent.id === 'silver') {
        for (const key of ['--accent', '--accent-light', '--primary-fill', '--primary-fill-hover']) {
          const hex = vars[key];
          expect(hex.slice(1, 3), `${theme}/${key}`).toBe(hex.slice(3, 5));
          expect(hex.slice(3, 5), `${theme}/${key}`).toBe(hex.slice(5, 7));
        }
      }
      for (const key of ['--primary-fill', '--primary-fill-hover']) {
        expect(1.05 / (luminance(vars[key]) + .05), `${theme}/${accent.id}/${key}`).toBeGreaterThanOrEqual(4.5);
      }
      applyThemeVars(theme, intensity, accent.id);
      expect(document.documentElement.style.getPropertyValue('--accent')).toBe(vars['--accent']);
    }
  });
  it('provides decoupled brand icon tokens and soft wordmark mix across every theme and accent', () => {
    for (const theme of THEMES) {
      for (const accent of ACCENTS) {
        const expected = BRAND_ICON_PALETTES[theme.id][accent.id];
        const low = getThemeVars(theme.id, 0, accent.id);
        const mid = getThemeVars(theme.id, 50, accent.id);
        const high = getThemeVars(theme.id, 100, accent.id);
        for (const vars of [low, mid, high]) {
          expect(vars['--brand-base'], `${theme.id}/${accent.id}/base`).toBe(expected.base);
          expect(vars['--brand-mid'], `${theme.id}/${accent.id}/mid`).toBe(expected.mid);
          expect(vars['--brand-bright'], `${theme.id}/${accent.id}/bright`).toBe(expected.bright);
          expect(vars['--brand-tab'], `${theme.id}/${accent.id}/tab`).toBe(expected.tab);
          expect(vars['--brand-line'], `${theme.id}/${accent.id}/line`).toBe(expected.line);
          expect(vars['--brand-wordmark-suffix'], `${theme.id}/${accent.id}/suffix`).toBe(
            'color-mix(in srgb, var(--brand-bright) 55%, var(--text-primary))',
          );
          expect(vars['--brand-accent'], `${theme.id}/${accent.id}/brand-accent`).toBe(
            theme.id === 'light' ? '#007a99' : '#00d4ff',
          );
        }
      }
    }
  });
});
