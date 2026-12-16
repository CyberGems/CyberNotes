import { useState, useEffect, useLayoutEffect, useRef, useId, cloneElement, isValidElement } from 'react';
import type { ReactElement, ReactNode, MouseEvent as ReactMouseEvent, CSSProperties } from 'react';
import { createPortal } from 'react-dom';

type Placement = 'top' | 'bottom' | 'left' | 'right';

interface TooltipProps {
  label: ReactNode;
  placement?: Placement;
  delay?: number;
  maxWidth?: CSSProperties['maxWidth'];
  wrap?: boolean;
  children: ReactElement;
}

const VIEWPORT_MARGIN = 8; // separación mínima respecto al borde de la ventana
const GAP = 8;             // separación respecto al elemento ancla
const SHORTCUT_PATTERN = /(?:(?:Control|Ctrl|Alt|Shift|Mayús|Win|Meta)(?:\+(?:Control|Ctrl|Alt|Shift|Mayús|Win|Meta))*\+(?:F\d{1,2}|Enter|Space|Espacio|Supr|Delete|Del|Backspace|Tab|Escape|Esc|[A-Z0-9]|,|\.)(?![A-Za-z0-9]))|\b(?:F\d{1,2}|Enter|Space|Espacio|Supr|Backspace|Tab|Escape|Esc)\b/i;

// Última modalidad de entrada: solo el foco de teclado muestra el tooltip.
// Al cerrar un diálogo el foco vuelve de forma programática al botón que lo
// abrió; si el usuario venía usando el ratón ese foco no debe abrir un tooltip
// que se quedaría pegado hasta el siguiente blur.
let lastInputWasKeyboard = false;
// Un diálogo que devuelve el foco a su disparador al cerrarse no debe abrir
// su tooltip: el usuario cerró el diálogo, no enfocó ese botón.
let restoringDialogFocus = false;
export function restoreFocusWithoutTooltip(element: HTMLElement | null | undefined): void {
  if (!element || !element.isConnected) return;
  restoringDialogFocus = true;
  try {
    element.focus();
  } finally {
    restoringDialogFocus = false;
  }
}
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', () => { lastInputWasKeyboard = true; }, true);
  const markPointer = () => { lastInputWasKeyboard = false; };
  window.addEventListener('pointerdown', markPointer, true);
  window.addEventListener('mousedown', markPointer, true);
}

// Campos de texto: al hacer clic en ellos el foco es deliberado y el tooltip
// de ayuda (por ejemplo el atajo Esc de la búsqueda) debe seguir apareciendo.
function isTextEntryElement(el: Element): boolean {
  const tag = el.tagName;
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') {
    const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
    return !['button', 'checkbox', 'radio', 'submit', 'reset', 'file', 'image', 'range', 'color'].includes(type);
  }
  return (el as HTMLElement).isContentEditable === true;
}

function focusShowsTooltip(el: HTMLElement): boolean {
  if (restoringDialogFocus) return false;
  // En navegadores reales :focus-visible separa el foco de teclado o de un
  // campo de texto del foco devuelto por código tras un clic.
  try {
    if (!el.matches(':focus-visible')) return false;
  } catch {
    /* motores sin :focus-visible: decide la modalidad */
  }
  // jsdom trata :focus-visible como :focus; la modalidad mantiene el filtro.
  return lastInputWasKeyboard || isTextEntryElement(el);
}

export function TooltipShortcut({ children }: { children: ReactNode }) {
  return <kbd className="tooltip-shortcut-key">{children}</kbd>;
}

function formatTooltipLabel(label: ReactNode): ReactNode {
  if (typeof label !== 'string') return label;

  // Elimina los paréntesis que solo envuelven la combinación (y conserva los
  // detalles adicionales, como el número de vista, fuera del chip).
  const normalized = label.replace(/\(([^()]*)\)/g, (group, contents: string) => {
    const text = contents.trim();
    const match = SHORTCUT_PATTERN.exec(text);
    return match?.index === 0 ? text : group;
  });
  const matcher = new RegExp(SHORTCUT_PATTERN.source, 'gi');
  const parts: ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = matcher.exec(normalized)) !== null) {
    const prefix = normalized.slice(cursor, match.index);
    if (prefix) parts.push(<span key={`text-${cursor}`}>{prefix.trimEnd()}</span>);
    parts.push(
      <TooltipShortcut key={`shortcut-${match.index}`}>
        {match[0]}
      </TooltipShortcut>,
    );
    cursor = matcher.lastIndex;
  }

  if (cursor === 0) return label;
  if (cursor < normalized.length) {
    parts.push(<span key={`text-${cursor}`}>{normalized.slice(cursor)}</span>);
  }
  return <span className="tooltip-label-with-shortcuts">{parts}</span>;
}

function clamp(value: number, min: number, max: number) {
  if (max < min) return min; // el tooltip es más grande que el espacio: prioriza el margen
  return Math.max(min, Math.min(value, max));
}

// Tooltip elegante y reutilizable (mismo estilo que las pestañas del editor).
// Clona al hijo y le añade los handlers de hover sin envolverlo en otro nodo,
// de modo que no altera los layouts flex existentes. Se reposiciona para no
// salirse de la pantalla y la flecha se re-ancla al centro del elemento.
export default function Tooltip({ label, placement = 'bottom', delay = 250, maxWidth, wrap = false, children }: TooltipProps) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; arrow: CSSProperties } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const anchorElRef = useRef<HTMLElement | null>(null);
  const tooltipId = useId();

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => () => clearTimer(), []);

  // Medimos el tooltip ya renderizado y calculamos la posición con clamping.
  useLayoutEffect(() => {
    if (!anchor || !cardRef.current) { setPos(null); return; }
    const card = cardRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cx = anchor.left + anchor.width / 2;
    const cy = anchor.top + anchor.height / 2;
    let left = 0;
    let top = 0;
    let arrow: CSSProperties = {};

    if (placement === 'top' || placement === 'bottom') {
      left = clamp(cx - card.width / 2, VIEWPORT_MARGIN, vw - card.width - VIEWPORT_MARGIN);
      const spaceAbove = anchor.top - GAP - VIEWPORT_MARGIN;
      const spaceBelow = vh - anchor.bottom - GAP - VIEWPORT_MARGIN;
      let verticalPlacement = placement;
      if (placement === 'top' && card.height > spaceAbove && spaceBelow > spaceAbove) {
        verticalPlacement = 'bottom';
      } else if (placement === 'bottom' && card.height > spaceBelow && spaceAbove > spaceBelow) {
        verticalPlacement = 'top';
      }
      top = verticalPlacement === 'bottom' ? anchor.bottom + GAP : anchor.top - GAP - card.height;
      top = clamp(top, VIEWPORT_MARGIN, vh - card.height - VIEWPORT_MARGIN);
      const ax = clamp(cx - left, 12, card.width - 12); // flecha alineada al centro del ancla
      arrow = verticalPlacement === 'bottom'
        ? { top: -4, left: ax, marginLeft: -4, borderTop: '1px solid var(--border)', borderLeft: '1px solid var(--border)' }
        : { bottom: -4, left: ax, marginLeft: -4, borderBottom: '1px solid var(--border)', borderRight: '1px solid var(--border)' };
    } else {
      top = clamp(cy - card.height / 2, VIEWPORT_MARGIN, vh - card.height - VIEWPORT_MARGIN);
      left = placement === 'right' ? anchor.right + GAP : anchor.left - GAP - card.width;
      const ay = clamp(cy - top, 12, card.height - 12);
      arrow = placement === 'right'
        ? { left: -4, top: ay, marginTop: -4, borderBottom: '1px solid var(--border)', borderLeft: '1px solid var(--border)' }
        : { right: -4, top: ay, marginTop: -4, borderTop: '1px solid var(--border)', borderRight: '1px solid var(--border)' };
    }
    setPos({ left, top, arrow });
  }, [anchor, placement, label, maxWidth, wrap]);

  // Ocultar al hacer scroll para que el tooltip no quede "flotando".
  // También al perder el foco la ventana (minimizar): sin mouseleave que lo
  // oculte, quedaría pegado al restaurar.
  useEffect(() => {
    if (!anchor) return;
    const hide = () => { clearTimer(); setAnchor(null); };
    // Un tooltip abierto por foco (teclado) debe desaparecer en cuanto el
    // puntero se mueve fuera del control, aunque no haya pasado por hover.
    const hideIfPointerOutside = (event: PointerEvent) => {
      const el = anchorElRef.current;
      const target = event.target as Node | null;
      if (el && target && !el.contains(target)) hide();
    };
    window.addEventListener('scroll', hide, true);
    window.addEventListener('wheel', hide, true);
    window.addEventListener('blur', hide);
    window.addEventListener('pointermove', hideIfPointerOutside, true);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('wheel', hide, true);
      window.removeEventListener('blur', hide);
      window.removeEventListener('pointermove', hideIfPointerOutside, true);
    };
  }, [anchor]);

  if (!isValidElement(children)) return children;
  const child = children as ReactElement<any>;

  const show = (e: ReactMouseEvent<HTMLElement>) => {
    child.props.onMouseEnter?.(e);
    clearTimer();
    anchorElRef.current = e.currentTarget;
    if (!label) return;
    const rect = e.currentTarget.getBoundingClientRect();
    timerRef.current = setTimeout(() => {
      setAnchor(rect);
    }, delay);
  };
  const hide = (e: ReactMouseEvent<HTMLElement>) => {
    child.props.onMouseLeave?.(e);
    clearTimer();
    setAnchor(null);
  };
  const clickHide = (e: ReactMouseEvent<HTMLElement>) => {
    child.props.onClick?.(e);
    clearTimer();
    setAnchor(null);
  };

  // El foco de teclado muestra el mismo tooltip que el hover: sin esto, un
  // control alcanzado con Tab quedaba sin explicación posible. El foco
  // devuelto por código tras cerrar un diálogo no cuenta si el último input
  // fue del puntero.
  const focusShow = (e: React.FocusEvent<HTMLElement>) => {
    child.props.onFocus?.(e);
    if (!focusShowsTooltip(e.currentTarget)) return;
    clearTimer();
    anchorElRef.current = e.currentTarget;
    if (!label) return;
    const rect = e.currentTarget.getBoundingClientRect();
    timerRef.current = setTimeout(() => {
      setAnchor(rect);
    }, delay);
  };
  const focusHide = (e: React.FocusEvent<HTMLElement>) => {
    child.props.onBlur?.(e);
    clearTimer();
    setAnchor(null);
  };

  const cloned = cloneElement(child, {
    onMouseEnter: show,
    onMouseLeave: hide,
    onClick: clickHide,
    onFocus: focusShow,
    onBlur: focusHide,
    // Solo si el hijo no trae ya su propia descripción.
    ...(child.props['aria-describedby'] ? {} : { 'aria-describedby': tooltipId }),
  });

  return (
    <>
      {cloned}
      {anchor && label && createPortal(
        <div
          id={tooltipId}
          role="tooltip"
          style={{
          position: 'fixed',
          left: pos ? pos.left : -9999,
          top: pos ? pos.top : -9999,
          zIndex: 1000001,
          pointerEvents: 'none',
          visibility: pos ? 'visible' : 'hidden',
        }}>
          <div
            ref={cardRef}
            className="glass-effect"
            style={{
              position: 'relative',
              background: 'rgba(var(--tooltip-rgb, 15,15,20), 0.97)',
              backdropFilter: 'blur(10px)',
              border: '1px solid var(--border)',
              boxShadow: 'var(--tooltip-shadow, 0 8px 24px rgba(0, 0, 0, 0.5), 0 0 8px color-mix(in srgb, var(--accent-glow) 80%, transparent))',
              borderRadius: 8,
              padding: '6px 10px',
              maxWidth,
              color: 'rgba(255, 255, 255, 0.95)',
              fontSize: 11,
              fontWeight: 600,
              whiteSpace: wrap ? 'normal' : 'nowrap',
              overflowWrap: wrap ? 'anywhere' : undefined,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 3,
              animation: 'tooltipPop 0.14s cubic-bezier(0.4, 0, 0.2, 1)',
            }}
          >
            {formatTooltipLabel(label)}
            <div style={{
              position: 'absolute',
              width: 8,
              height: 8,
              background: 'rgba(var(--tooltip-rgb, 15,15,20), 0.97)',
              transform: 'rotate(45deg)',
              ...(pos?.arrow || {}),
            }} />
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
