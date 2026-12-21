import type { CSSProperties } from 'react';

/**
 * A miniature of the app window painted from a theme palette and the live
 * accent tint. Purely decorative: the theme card's own label names the option.
 */
export default function ThemePreview({ palette }: { palette: Record<string, string> }) {
  const style = {
    '--preview-bg': palette['--bg-app'],
    '--preview-sidebar': palette['--bg-sidebar'],
    '--preview-border': palette['--border'],
    '--preview-text': palette['--text-primary'],
    '--preview-subtext': palette['--text-secondary'],
    '--preview-accent': palette['--accent'],
  } as CSSProperties;

  return (
    <span className="settings-theme-preview" style={style} aria-hidden="true">
      <span className="theme-preview-rail">
        <span className="theme-preview-pip is-accent" />
        <span className="theme-preview-pip" />
        <span className="theme-preview-pip is-short" />
      </span>
      <span className="theme-preview-body">
        <span className="theme-preview-line" />
        <span className="theme-preview-line is-dim" />
        <span className="theme-preview-line is-short" />
        <span className="theme-preview-chip" />
      </span>
    </span>
  );
}
