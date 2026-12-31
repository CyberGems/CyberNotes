import type { ThemeId } from './types';

export interface ThemeColors {
  id: ThemeId;
  name: string;
  nameEs?: string;
  nameEn?: string;
  emoji: string;
  preview: string;
  /** Esquema nativo de controles (popups de select, checkboxes). */
  colorScheme: 'dark' | 'light';
  vars: Record<string, string>;
}

export const THEMES: ThemeColors[] = [
  {
    id: 'cyber-dark',
    name: 'CyberNotes',
    nameEs: 'CyberNotes',
    nameEn: 'CyberNotes',
    emoji: '🌌',
    preview: '#00d4ff',
    colorScheme: 'dark',
    vars: {
      '--bg-app': '#0c0c12',
      '--bg-sidebar': '#0e0e18',
      '--bg-notelist': '#10101e',
      '--bg-editor': '#121220',
      '--bg-surface': '#181828',
      '--bg-hover': 'rgba(255,255,255,0.04)',
      '--bg-active': 'rgba(115,104,230,0.18)',
      '--bg-input': '#10101e',
      '--bg-modal': '#121220',
      '--border': '#282838',
      '--border-focus': '#6c63e6',
      '--tab-hover-bg': 'rgba(255,255,255,0.05)',
      '--tab-hover-border': 'rgba(255,255,255,0.15)',
      '--block-surface': '#181828',
      '--block-border': '#282838',
      '--accent': '#6c63e6',
      '--accent-light': '#968fff',
      '--accent-dim': 'rgba(108,99,230,0.14)',
      '--accent-glow': 'rgba(108,99,230,0.22)',
      '--text-primary': '#eeeef5',
      '--text-secondary': '#a8a8c0',
      '--text-muted': '#9090a8',
      '--text-accent': '#968fff',
      '--text-on-accent': '#ffffff',
      '--scrollbar-track': '#0e0e18',
      '--scrollbar-thumb': '#282838',
      '--bg-sidebar-glass': 'rgba(14,14,24,0.8)',
      '--bg-notelist-glass': 'rgba(16,16,30,0.7)',
      '--bg-editor-glass': 'rgba(18,18,32,0.6)',
      '--update-rgb': '0,255,255',
      '--gutter-bg': 'rgba(0,0,0,0.15)',
      '--gutter-number-opacity': '0.55',
      '--tooltip-rgb': '15,15,20',
      '--tooltip-shadow': 'initial',
      '--update-notice-bg': 'initial',
      '--update-notes-bg': 'initial',
      '--editor-menu-rgb': '10,10,18',
      '--menu-hover-bg': 'rgba(255,255,255,0.07)',
      '--menu-hover-text': '#ffffff',
      '--folder-count-text': '#ffffff',
      '--badge-glow-size': '6px',
      '--badge-color-share': '100%',
      '--dialog-rgb': '15,15,22',
      // CSS-wide initial keeps each surface's original dark fallback.
      '--overlay-bg': 'initial',
      '--inset-bg': 'initial',
      '--shadow-elevated': 'initial',
      '--switch-off-bg': '#5e6672',
      '--switch-off-thumb': '#12161e',
      '--switch-off-border': 'transparent',
      '--minimap-rgb': '8,8,16',
      '--minimap-viewport-bg': 'color-mix(in srgb, var(--accent) 15%, transparent)',
      '--minimap-viewport-opacity': '1',
      '--minimap-viewport-border': 'var(--accent)',
      '--status-color-share': '100%',
      '--danger': '#ef4444',
      '--danger-dim': 'rgba(239,68,68,0.15)',
      '--danger-text': '#fca5a5',
      '--danger-hover-text': '#ffffff',
      '--danger-fill-text': '#ffffff',
      '--danger-rgb': '239,68,68',
      '--warning-rgb': '234,88,12',
      '--success-rgb': '34,197,94',
      '--pin-rgb': '245,158,11',
      '--floating-rgb': '34,211,238',
      '--loader-bg': 'radial-gradient(ellipse at 50% 45%, color-mix(in srgb, var(--accent) 16%, transparent) 0%, color-mix(in srgb, var(--bg-app) 96%, transparent) 55%, var(--loader-edge) 100%)',
      '--loader-edge': '#08090e',
      '--loader-title-start': '#ffffff',
      '--loader-track': 'rgba(255,255,255,0.08)',
      '--loader-icon-filter': 'grayscale(0)',
      '--loader-ring-track': 'rgba(255,255,255,0.06)',
      '--preloader-accent': 'var(--accent)',
      '--preloader-accent-light': 'var(--accent-light)',
      '--preloader-title-end': 'var(--accent-light)',
      '--preloader-glow-low': 'color-mix(in srgb, var(--accent) 40%, transparent)',
      '--preloader-glow-high': 'color-mix(in srgb, var(--accent) 70%, transparent)',
      '--preloader-runner-glow': 'color-mix(in srgb, var(--accent) 60%, transparent)',
      '--primary-fill': 'initial',
      '--primary-fill-hover': 'initial',
      '--modal-key-bg': 'rgba(255,255,255,0.08)',
      '--modal-key-border': 'rgba(255,255,255,0.16)',
      '--danger-hover-bg': 'rgba(239,68,68,0.14)',
      '--pulse-1': '#6477d9',
      '--pulse-2': '#8c70d8',
      '--pulse-3': '#7064d8',
      '--brand-accent': '#00d4ff',
      '--brand-base': '#11161f',
      '--brand-mid': '#249bb3',
      '--brand-bright': '#5fd4e8',
      '--brand-tab': '#7bc6d4',
      '--brand-line': '#e6e8ec',
      '--brand-wordmark-suffix': 'color-mix(in srgb, var(--brand-bright) 55%, var(--text-primary))',
    },
  },
  {
    id: 'graphite',
    name: 'Gris',
    nameEs: 'Gris',
    nameEn: 'Gray',
    emoji: '📽️',
    preview: '#a8a8a8',
    colorScheme: 'dark',
    vars: {
      '--bg-app': '#1a1a1a',
      '--bg-sidebar': '#121212',
      '--bg-notelist': '#161616',
      '--bg-editor': '#1a1a1a',
      '--bg-surface': '#242424',
      '--bg-hover': '#2c2c2c',
      '--bg-active': '#333333',
      '--bg-input': '#121212',
      '--bg-modal': '#1e1e1e',
      '--border': '#484848',
      '--border-focus': '#a8a8a8',
      '--tab-hover-bg': 'rgba(255,255,255,0.05)',
      '--tab-hover-border': 'rgba(255,255,255,0.15)',
      '--block-surface': '#242424',
      '--block-border': '#484848',
      '--accent': '#a8a8a8',
      '--accent-light': '#d4d4d4',
      '--accent-dim': 'rgba(168,168,168,0.12)',
      '--accent-glow': 'rgba(168,168,168,0.08)',
      '--text-primary': '#f2f2f2',
      '--text-secondary': '#c7c7c7',
      '--text-muted': '#a0a0a0',
      '--text-accent': '#c7c7c7',
      '--text-on-accent': '#ffffff',
      '--scrollbar-track': '#121212',
      '--scrollbar-thumb': '#484848',
      '--bg-sidebar-glass': 'rgba(18,18,18,0.85)',
      '--bg-notelist-glass': 'rgba(22,22,22,0.75)',
      '--bg-editor-glass': 'rgba(26,26,26,0.65)',
      '--update-rgb': '168,168,168',
      '--gutter-bg': 'rgba(0,0,0,0.15)',
      '--gutter-number-opacity': '0.55',
      '--tooltip-rgb': '20,20,20',
      '--tooltip-shadow': 'initial',
      '--update-notice-bg': 'initial',
      '--update-notes-bg': 'initial',
      '--editor-menu-rgb': '20,20,20',
      '--menu-hover-bg': '#303030',
      '--menu-hover-text': '#ffffff',
      '--folder-count-text': '#e5e5e5',
      '--badge-glow-size': '0px',
      '--badge-color-share': '0%',
      '--dialog-rgb': '30,30,30',
      '--overlay-bg': 'rgba(0,0,0,0.64)',
      '--inset-bg': '#161616',
      '--shadow-elevated': '0 16px 40px rgba(0,0,0,0.5)',
      '--switch-off-bg': '#737373',
      '--switch-off-thumb': '#161616',
      '--switch-off-border': '#858585',
      '--minimap-rgb': '24,24,24',
      '--minimap-viewport-bg': 'rgba(168,168,168,0.10)',
      '--minimap-viewport-opacity': '1',
      '--minimap-viewport-border': '#8a8a8a',
      '--status-color-share': '0%',
      // Excepciones cromáticas del gris: rojo apagado para acciones
      // destructivas y verde/ámbar desaturados para éxito/aviso, sin romper
      // la sobriedad del resto de la interfaz.
      '--danger': '#d97777',
      '--danger-dim': 'rgba(217,119,119,0.15)',
      '--danger-text': '#e5a3a3',
      '--danger-hover-text': '#ffffff',
      '--danger-fill-text': '#161616',
      '--danger-rgb': '217,119,119',
      '--warning-rgb': '194,162,107',
      '--success-rgb': '127,174,142',
      '--pin-rgb': '190,190,190',
      '--floating-rgb': '190,190,190',
      '--loader-bg': 'radial-gradient(ellipse at 50% 45%, color-mix(in srgb, var(--accent) 8%, transparent) 0%, color-mix(in srgb, var(--bg-app) 96%, transparent) 55%, var(--loader-edge) 100%)',
      '--loader-edge': '#141414',
      '--loader-title-start': '#f2f2f2',
      '--loader-track': 'rgba(255,255,255,0.12)',
      '--loader-icon-filter': 'grayscale(0)',
      '--loader-ring-track': 'rgba(255,255,255,0.12)',
      '--preloader-accent': 'var(--accent)',
      '--preloader-accent-light': 'var(--accent-light)',
      '--preloader-title-end': 'var(--accent-light)',
      '--preloader-glow-low': 'color-mix(in srgb, var(--accent) 40%, transparent)',
      '--preloader-glow-high': 'color-mix(in srgb, var(--accent) 70%, transparent)',
      '--preloader-runner-glow': 'color-mix(in srgb, var(--accent) 60%, transparent)',
      '--primary-fill': 'initial',
      '--primary-fill-hover': 'initial',
      '--modal-key-bg': 'color-mix(in srgb, currentColor 8%, transparent)',
      '--modal-key-border': 'color-mix(in srgb, currentColor 16%, transparent)',
      '--danger-hover-bg': 'var(--danger-dim)',
      '--pulse-1': '#8a8a8a',
      '--pulse-2': '#a0a0a0',
      '--pulse-3': '#909090',
      '--brand-accent': '#00d4ff',
      '--brand-base': '#1c1c1c',
      '--brand-mid': '#8e8e8e',
      '--brand-bright': '#c2c2c2',
      '--brand-tab': '#d6d6d6',
      '--brand-line': '#e2e2e2',
      '--brand-wordmark-suffix': 'color-mix(in srgb, var(--brand-bright) 55%, var(--text-primary))',
    },
  },
  {
    id: 'light',
    name: 'Claro',
    nameEs: 'Claro',
    nameEn: 'Light',
    emoji: '☀️',
    preview: '#6a60a0',
    colorScheme: 'light',
    vars: {
      '--bg-app': '#f4f5f9',
      '--bg-sidebar': '#e8eaf2',
      '--bg-notelist': '#f6f7fb',
      '--bg-editor': '#ffffff',
      '--bg-surface': '#ffffff',
      '--bg-hover': '#f0f2f6',
      '--bg-active': '#e2e4ea',
      '--bg-input': '#f0f2f6',
      '--bg-modal': '#ffffff',
      '--border': '#d8dae0',
      '--border-focus': '#6a60a0',
      '--tab-hover-bg': '#f0f2f6',
      '--tab-hover-border': '#a6abbb',
      '--block-surface': '#f1f3f8',
      '--block-border': '#c3c7d4',
      '--accent': '#6a60a0',
      '--accent-light': '#5f548e',
      '--accent-dim': 'rgba(106,96,160,0.08)',
      '--accent-glow': 'rgba(106,96,160,0.10)',
      '--text-primary': '#1a1a2e',
      '--text-secondary': '#5a5a72',
      '--text-muted': '#626277',
      '--text-accent': '#6a60a0',
      '--text-on-accent': '#ffffff',
      '--scrollbar-track': '#e8eaf2',
      '--scrollbar-thumb': '#838793',
      '--bg-sidebar-glass': 'rgba(232,234,242,0.8)',
      '--bg-notelist-glass': 'rgba(246,247,251,0.7)',
      '--bg-editor-glass': 'rgba(255,255,255,0.6)',
      '--update-rgb': '0,102,112',
      '--gutter-bg': '#f3f5fa',
      '--gutter-number-opacity': '0.85',
      '--tooltip-rgb': '30,30,36',
      '--tooltip-shadow': '0 4px 12px rgba(30,34,48,0.20), 0 0 4px color-mix(in srgb, var(--accent-glow) 40%, transparent)',
      '--update-notice-bg': '#faf8f4',
      '--update-notes-bg': '#e8edf4',
      '--editor-menu-rgb': '255,255,255',
      '--menu-hover-bg': '#eceef4',
      '--menu-hover-text': '#1a1a2e',
      '--folder-count-text': '#24243a',
      '--badge-glow-size': '0px',
      '--badge-color-share': '55%',
      '--dialog-rgb': '255,255,255',
      '--overlay-bg': 'rgba(32,36,48,0.28)',
      '--inset-bg': '#f3f4f8',
      '--shadow-elevated': '0 16px 40px rgba(30,34,48,0.16)',
      '--switch-off-bg': '#d1d5de',
      '--switch-off-thumb': '#5a6270',
      '--switch-off-border': '#939ba8',
      '--minimap-rgb': '241,243,248',
      '--minimap-viewport-bg': 'rgba(106,96,160,0.12)',
      '--minimap-viewport-opacity': '1',
      '--minimap-viewport-border': '#6a60a0',
      '--status-color-share': '75%',
      '--danger': '#b42318',
      '--danger-dim': 'rgba(180,35,24,0.10)',
      '--danger-text': '#a91f27',
      '--danger-hover-text': '#a91f27',
      '--danger-fill-text': '#ffffff',
      '--danger-rgb': '180,35,24',
      '--warning-rgb': '234,88,12',
      '--success-rgb': '20,125,67',
      '--pin-rgb': '245,158,11',
      '--floating-rgb': '34,211,238',
      '--loader-bg': 'radial-gradient(ellipse at 50% 45%, color-mix(in srgb, var(--accent) 10%, transparent) 0%, color-mix(in srgb, var(--bg-app) 96%, transparent) 55%, var(--loader-edge) 100%)',
      '--loader-edge': '#f4f5f9',
      '--loader-title-start': '#1a1a2e',
      '--loader-track': 'color-mix(in srgb, var(--accent) 15%, transparent)',
      '--loader-icon-filter': 'grayscale(0)',
      '--loader-ring-track': 'color-mix(in srgb, var(--accent) 15%, transparent)',
      '--preloader-accent': 'var(--accent)',
      '--preloader-accent-light': 'var(--accent-light)',
      '--preloader-title-end': 'var(--accent-light)',
      '--preloader-glow-low': 'color-mix(in srgb, var(--accent) 40%, transparent)',
      '--preloader-glow-high': 'color-mix(in srgb, var(--accent) 70%, transparent)',
      '--preloader-runner-glow': 'color-mix(in srgb, var(--accent) 60%, transparent)',
      '--primary-fill': 'initial',
      '--primary-fill-hover': 'initial',
      '--modal-key-bg': 'color-mix(in srgb, currentColor 8%, transparent)',
      '--modal-key-border': 'color-mix(in srgb, currentColor 16%, transparent)',
      '--danger-hover-bg': 'var(--danger-dim)',
      '--pulse-1': '#5a8a8a',
      '--pulse-2': '#8a6a8a',
      '--pulse-3': '#7a5a9a',
      '--brand-accent': '#007a99',
      '--brand-base': '#1a2430',
      '--brand-mid': '#1f8499',
      '--brand-bright': '#1993ad',
      '--brand-tab': '#5cb3c4',
      '--brand-line': '#f0f3f7',
      '--brand-wordmark-suffix': 'color-mix(in srgb, var(--brand-bright) 55%, var(--text-primary))',
    },
  },
];

export const ACCENTS = [
  { id: 'cyan', color: '#00d4ff' },
  { id: 'blue', color: '#4d8dff' },
  { id: 'violet', color: '#b967ff' },
  { id: 'pink', color: '#ff2d78' },
  { id: 'rose', color: '#be123c' },
  { id: 'red', color: '#ff5c6c' },
  { id: 'coral', color: '#fb7b54' },
  { id: 'amber', color: '#ffd866' },
  { id: 'green', color: '#a8ff3e' },
  { id: 'silver', color: '#a8a8a8' },
] as const;
export type AccentId = typeof ACCENTS[number]['id'];

export interface BrandIconPalette {
  base: string;
  mid: string;
  bright: string;
  tab: string;
  line: string;
}

// Mirrors C:/CyberGems/_Branding/palette.json (global decoupled icon tokens).
// Keeping graphite.silver strictly monochrome preserves the Gray neutrality contract.
export const BRAND_ICON_PALETTES: Record<ThemeId, Record<AccentId, BrandIconPalette>> = {
  'cyber-dark': {
    cyan:   { base: '#11161f', mid: '#249bb3', bright: '#5fd4e8', tab: '#7bc6d4', line: '#e6e8ec' },
    blue:   { base: '#11161f', mid: '#4b83d6', bright: '#7caef5', tab: '#9fc2f5', line: '#e6e8ec' },
    violet: { base: '#11161f', mid: '#8c6dc7', bright: '#b89ced', tab: '#cab5f2', line: '#e6e8ec' },
    pink:   { base: '#11161f', mid: '#c45b8f', bright: '#e88cb8', tab: '#f0b0ce', line: '#e6e8ec' },
    rose:   { base: '#11161f', mid: '#c2526b', bright: '#e88298', tab: '#f0a8b8', line: '#e6e8ec' },
    red:    { base: '#11161f', mid: '#c45454', bright: '#eb8383', tab: '#f2a8a8', line: '#e6e8ec' },
    coral:  { base: '#11161f', mid: '#c76d50', bright: '#eb977a', tab: '#f2b8a2', line: '#e6e8ec' },
    amber:  { base: '#11161f', mid: '#bf8b38', bright: '#e5b865', tab: '#edd093', line: '#e6e8ec' },
    green:  { base: '#11161f', mid: '#439c68', bright: '#76cc98', tab: '#9fd9b6', line: '#e6e8ec' },
    silver: { base: '#11161f', mid: '#87919e', bright: '#bcc5d1', tab: '#d2d8e0', line: '#e6e8ec' },
  },
  graphite: {
    cyan:   { base: '#1c1c20', mid: '#249bb3', bright: '#5fd4e8', tab: '#7bc6d4', line: '#e2e2e6' },
    blue:   { base: '#1c1c20', mid: '#4b83d6', bright: '#7caef5', tab: '#9fc2f5', line: '#e2e2e6' },
    violet: { base: '#1c1c20', mid: '#8c6dc7', bright: '#b89ced', tab: '#cab5f2', line: '#e2e2e6' },
    pink:   { base: '#1c1c20', mid: '#c45b8f', bright: '#e88cb8', tab: '#f0b0ce', line: '#e2e2e6' },
    rose:   { base: '#1c1c20', mid: '#c2526b', bright: '#e88298', tab: '#f0a8b8', line: '#e2e2e6' },
    red:    { base: '#1c1c20', mid: '#c45454', bright: '#eb8383', tab: '#f2a8a8', line: '#e2e2e6' },
    coral:  { base: '#1c1c20', mid: '#c76d50', bright: '#eb977a', tab: '#f2b8a2', line: '#e2e2e6' },
    amber:  { base: '#1c1c20', mid: '#bf8b38', bright: '#e5b865', tab: '#edd093', line: '#e2e2e6' },
    green:  { base: '#1c1c20', mid: '#439c68', bright: '#76cc98', tab: '#9fd9b6', line: '#e2e2e6' },
    silver: { base: '#1c1c1c', mid: '#8e8e8e', bright: '#c2c2c2', tab: '#d6d6d6', line: '#e2e2e2' },
  },
  light: {
    cyan:   { base: '#1a2430', mid: '#1f8499', bright: '#1993ad', tab: '#5cb3c4', line: '#f0f3f7' },
    blue:   { base: '#19202e', mid: '#3b6fc2', bright: '#3f78d1', tab: '#7fa6e0', line: '#f0f4fa' },
    violet: { base: '#1e1a2b', mid: '#7658b5', bright: '#7e5ec2', tab: '#a892d6', line: '#f4f1fa' },
    pink:   { base: '#241821', mid: '#b0487c', bright: '#bd4d85', tab: '#d689b0', line: '#f8f0f5' },
    rose:   { base: '#24181e', mid: '#b0405a', bright: '#bd4560', tab: '#d68396', line: '#f8f0f3' },
    red:    { base: '#241818', mid: '#b04545', bright: '#bd4a4a', tab: '#d68989', line: '#f8f1f1' },
    coral:  { base: '#211c1e', mid: '#b55b3e', bright: '#c46243', tab: '#d99882', line: '#f5f2f0' },
    amber:  { base: '#241e16', mid: '#a67326', bright: '#b87e28', tab: '#cfa96b', line: '#f8f5ee' },
    green:  { base: '#18241e', mid: '#338556', bright: '#37945e', tab: '#76b891', line: '#f0f7f2' },
    silver: { base: '#1f242c', mid: '#7a8391', bright: '#626c7a', tab: '#a5adb8', line: '#f1f3f6' },
  },
};

// Ids that left the set when it was standardized to ten (SUITE-TINTS.md).
// Stored settings keep working: each one resolves to the tint that inherited
// its hue.
const LEGACY_ACCENT_IDS: Record<string, AccentId> = {
  default: 'cyan',
  indigo: 'violet',
  orange: 'amber',
  mint: 'green',
};

export function normalizeAccentId(value: unknown): AccentId {
  const id = typeof value === 'string' ? (LEGACY_ACCENT_IDS[value] ?? value) : value;
  return ACCENTS.some(accent => accent.id === id) ? id as AccentId : 'cyan';
}

export const DEFAULT_THEME: ThemeId = 'cyber-dark';

export function normalizeThemeId(value: unknown): ThemeId {
  return THEMES.some(theme => theme.id === value) ? value as ThemeId : DEFAULT_THEME;
}

function hexToHsl(hex: string) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) * 60; break;
      case g: h = ((b - r) / d + 2) * 60; break;
      case b: h = ((r - g) / d + 4) * 60; break;
    }
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToHex(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function parseRgba(rgba: string) {
  const m = rgba.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);
  if (!m) return null;
  return { r: parseInt(m[1]), g: parseInt(m[2]), b: parseInt(m[3]), a: parseFloat(m[4]) };
}

/** Scales HSL saturation while keeping WCAG relative luminance, so contrast ratios survive. */
function scaleSaturationAtLuminance(h: number, s: number, target: number): string {
  let low = 0;
  let high = 100;
  for (let step = 0; step < 24; step++) {
    const middle = (low + high) / 2;
    if (relativeLuminance(hslToHex(h, s, middle)) < target) low = middle;
    else high = middle;
  }
  return hslToHex(h, s, (low + high) / 2);
}

function scaleColor(value: string, multiplier: number): string {
  if (multiplier === 1) return value;
  if (/^#[0-9a-fA-F]{6}$/.test(value)) {
    const hsl = hexToHsl(value);
    if (hsl.s === 0) return value;
    const newS = Math.max(5, Math.min(100, Math.round(hsl.s * multiplier)));
    return scaleSaturationAtLuminance(hsl.h, newS, relativeLuminance(value));
  }
  if (value.startsWith('rgba')) {
    const p = parseRgba(value);
    if (!p) return value;
    const hex = `#${p.r.toString(16).padStart(2, '0')}${p.g.toString(16).padStart(2, '0')}${p.b.toString(16).padStart(2, '0')}`;
    const hsl = hexToHsl(hex);
    if (hsl.s === 0) return value;
    const newS = Math.max(5, Math.min(100, Math.round(hsl.s * multiplier)));
    const newHex = scaleSaturationAtLuminance(hsl.h, newS, relativeLuminance(hex));
    return `rgba(${parseInt(newHex.slice(1, 3), 16)},${parseInt(newHex.slice(3, 5), 16)},${parseInt(newHex.slice(5, 7), 16)},${p.a})`;
  }
  return value;
}

/** Current intensity scale: 100 is the calibrated top and the slider only mutes the tint. */
export const COLOR_INTENSITY_SCALE = '3';
export const DEFAULT_COLOR_INTENSITY = 100;
/** Softest saturation multiplier at intensity 0. Confirmed by Carlos on 2026-12-31. */
export const MIN_COLOR_INTENSITY_MULTIPLIER = 0.35;
/** CyberNotes calibration: 100 renders the saturation the shared scale gave at 85. */
export const COLOR_INTENSITY_TOP_CALIBRATION = 0.85;

export function normalizeColorIntensity(value: unknown): number {
  const parsed = typeof value === 'number' ? value : parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(parsed)) return DEFAULT_COLOR_INTENSITY;
  return Math.max(0, Math.min(100, Math.round(parsed / 5) * 5));
}

function applyTopCalibration(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value / COLOR_INTENSITY_TOP_CALIBRATION / 5) * 5));
}

/** Converts a value saved under the retired 50 = identity scale. */
export function migrateColorIntensity(value: unknown): number {
  return applyTopCalibration(Math.max(0, Math.min(100, normalizeColorIntensity(value) * 2)));
}

/** Reads a stored intensity under any retired scale; a missing value lands on the default. */
export function resolveStoredColorIntensity(value: unknown, scale: unknown): number {
  const version = String(scale ?? '');
  if (version === COLOR_INTENSITY_SCALE) return normalizeColorIntensity(value);
  const missing = value === null || value === undefined || String(value).trim() === '';
  if (missing) return DEFAULT_COLOR_INTENSITY;
  if (version === '2') return applyTopCalibration(normalizeColorIntensity(value));
  return migrateColorIntensity(value);
}

function intensityMultiplier(intensity: number): number {
  const top = MIN_COLOR_INTENSITY_MULTIPLIER
    + COLOR_INTENSITY_TOP_CALIBRATION * (1 - MIN_COLOR_INTENSITY_MULTIPLIER);
  return MIN_COLOR_INTENSITY_MULTIPLIER
    + (normalizeColorIntensity(intensity) / 100) * (top - MIN_COLOR_INTENSITY_MULTIPLIER);
}

export function getPreviewColor(themeId: string, intensity: number = DEFAULT_COLOR_INTENSITY): string {
  const theme = THEMES.find(t => t.id === normalizeThemeId(themeId))!;
  return scaleColor(theme.preview, intensityMultiplier(intensity));
}

function relativeLuminance(hex: string): number {
  const linear = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
    .map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function darkenHex(hex: string, factor: number): string {
  return '#' + [1, 3, 5]
    .map(index => Math.round(parseInt(hex.slice(index, index + 2), 16) * factor))
    .map(channel => Math.max(0, Math.min(255, channel)).toString(16).padStart(2, '0'))
    .join('');
}

/** Keep the accent hue, darkening only as far as white button labels require. */
function withReadableWhiteText(hex: string): string {
  const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
  for (let step = 100; step >= 0; step--) {
    const rgb = channels.map(channel => Math.round(channel * step / 100));
    const linear = rgb.map(channel => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    const luminance = linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
    if (1.05 / (luminance + 0.05) >= 4.5) {
      return '#' + rgb.map(channel => channel.toString(16).padStart(2, '0')).join('');
    }
  }
  return '#000000';
}

/** Shared palette for renderer surfaces and the independent tray window. */
export function getThemeVars(themeId: string, intensity: number = DEFAULT_COLOR_INTENSITY, accentId: unknown = 'cyan'): Record<string, string> {
  const theme = THEMES.find(t => t.id === normalizeThemeId(themeId))!;
  const palette = { ...theme.vars };
  const accent = ACCENTS.find(item => item.id === normalizeAccentId(accentId))!;
  const brandIcon = BRAND_ICON_PALETTES[theme.id][accent.id];
  Object.assign(palette, {
    '--brand-base': brandIcon.base,
    '--brand-mid': brandIcon.mid,
    '--brand-bright': brandIcon.bright,
    '--brand-tab': brandIcon.tab,
    '--brand-line': brandIcon.line,
  });
  if (!(accent.id === 'silver' && theme.id === 'graphite')) {
    const { h, s } = hexToHsl(accent.color);
    const isLight = theme.colorScheme === 'light';
    const ink = isLight
      ? hslToHex(h, s, 30)
      : hslToHex(h, s, 72);
    const base = isLight ? ink : accent.color;
    const rgb = [1, 3, 5].map(index => parseInt(base.slice(index, index + 2), 16)).join(',');
    Object.assign(palette, {
      '--accent': base, '--accent-light': ink, '--text-accent': ink,
      '--border-focus': base,
      '--accent-dim': `rgba(${rgb},${isLight ? '0.09' : '0.14'})`,
      '--accent-glow': `rgba(${rgb},${isLight ? '0.14' : '0.22'})`,
      '--bg-active': `rgba(${rgb},${isLight ? '0.10' : '0.18'})`,
      '--minimap-viewport-bg': `rgba(${rgb},0.12)`, '--minimap-viewport-border': base,
      '--pulse-1': base, '--pulse-2': ink, '--pulse-3': base,
    });
  }
  const mult = intensityMultiplier(intensity);
  const accentIntensityKey = /^--(?:accent|text-accent|border-focus|pulse-|minimap-viewport-border$|bg-active$|primary-fill)/;
  const vars = Object.fromEntries(Object.entries(palette).map(([key, value]) => [
    // These controls used fixed colors before themes were consolidated.
    key,
    !/^--(?:switch-|danger|loader-|preloader-|brand-)/.test(key) && accentIntensityKey.test(key)
      ? scaleColor(value, mult)
      : value,
  ]));
  const fill = withReadableWhiteText(vars['--accent']);
  const hover = withReadableWhiteText(vars['--accent-light']);
  if (relativeLuminance(hover) > relativeLuminance(fill) + 0.001) {
    vars['--primary-fill'] = fill;
    vars['--primary-fill-hover'] = hover;
  } else {
    vars['--primary-fill'] = darkenHex(fill, 0.88);
    vars['--primary-fill-hover'] = hover;
  }
  return vars;
}

export function applyThemeVars(themeId: string, intensity: number = DEFAULT_COLOR_INTENSITY, accentId: unknown = 'cyan') {
  const theme = THEMES.find(t => t.id === normalizeThemeId(themeId))!;
  const root = document.documentElement;
  for (const [key, value] of Object.entries(getThemeVars(theme.id, intensity, accentId))) {
    root.style.setProperty(key, value);
  }
  root.dataset.theme = theme.id;
  root.style.colorScheme = theme.colorScheme;
}

/** Accent colour a picker swatch paints for the active theme and intensity. */
export function getAccentSwatchColor(themeId: string, intensity: number, accentId: unknown): string {
  return getThemeVars(themeId, intensity, accentId)['--accent'];
}
