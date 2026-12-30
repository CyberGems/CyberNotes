import type { CSSProperties } from 'react';

/**
 * Named layering scale for overlays, menus and modals. The values live in
 * `src/index.css` as custom properties; keep these names in sync with it.
 */
export type ZLayer =
  | 'word-overlay'
  | 'word-menu'
  | 'editor-modal'
  | 'picker-modal'
  | 'app-modal'
  | 'recovery-modal'
  | 'sidebar-modal'
  | 'popover'
  | 'context-menu'
  | 'confirm-modal'
  | 'tooltip';

/** Returns the CSS custom property reference for a named stacking layer. */
export function zVar(layer: ZLayer): CSSProperties['zIndex'] {
  return `var(--z-${layer})` as CSSProperties['zIndex'];
}
