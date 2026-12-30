import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import { zVar, type ZLayer } from '../utils/zLayers';

interface ModalOverlayProps {
  children: ReactNode;
  layer?: ZLayer;
  tone?: 'backdrop' | 'editor-glass';
  className?: string;
  style?: CSSProperties;
  leaveGuard?: boolean;
  onClick?: (event: MouseEvent<HTMLDivElement>) => void;
  onMouseDown?: (event: MouseEvent<HTMLDivElement>) => void;
}

/**
 * Shared fixed backdrop for modals and full-surface overlays. Keeps the
 * backdrop color, blur and stacking layer consistent across surfaces.
 */
export default function ModalOverlay({
  children,
  layer = 'app-modal',
  tone = 'backdrop',
  className = '',
  style,
  leaveGuard = false,
  onClick,
  onMouseDown,
}: ModalOverlayProps) {
  const classes = [
    'app-overlay',
    tone === 'editor-glass' ? 'is-editor-glass' : '',
    className,
  ].filter(Boolean).join(' ');
  return (
    <div
      className={classes}
      data-leave-guard={leaveGuard ? 'modal' : undefined}
      style={{ zIndex: zVar(layer), ...style }}
      onClick={onClick}
      onMouseDown={onMouseDown}
    >
      {children}
    </div>
  );
}
