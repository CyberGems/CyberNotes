import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { CornerDownLeft } from 'lucide-react';
import { restoreFocusWithoutTooltip } from '../utils/focusModality';

export const modalOverlayMotion = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.12, ease: [0.22, 1, 0.36, 1] as const } },
  exit: { opacity: 0, transition: { duration: 0.1, ease: [0.4, 0, 1, 1] as const } },
};

export const modalCardMotion = {
  initial: { opacity: 0, scale: 0.97, y: 8 },
  animate: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.14, ease: [0.22, 1, 0.36, 1] as const } },
  exit: { opacity: 0, scale: 0.98, y: 4, transition: { duration: 0.1, ease: [0.4, 0, 1, 1] as const } },
};

export const modalOverlayStyle: CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'var(--overlay-bg, rgba(5, 5, 8, 0.72))',
  backdropFilter: 'blur(8px)',
  WebkitBackdropFilter: 'blur(8px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

/** Hint de tecla estilo suite (CyberClock): chip kbd con texto o glifo. */
export function KeyHint({ children }: { children: ReactNode }) {
  return <kbd className="modal-key">{children}</kbd>;
}

const DIALOG_FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

function dialogFocusableElements(dialog: HTMLElement): HTMLElement[] {
  return Array.from(dialog.querySelectorAll<HTMLElement>(DIALOG_FOCUSABLE)).filter((el) => {
    if (el.closest('[hidden]')) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });
}

function topmostDialog(): HTMLElement | null {
  const dialogs = Array.from(
    document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]'),
  ).filter((el) => el.isConnected);
  return dialogs[dialogs.length - 1] ?? null;
}

function initialDialogFocusTarget(dialog: HTMLElement): HTMLElement | null {
  const focusable = dialogFocusableElements(dialog);
  if (!focusable.length) return null;
  const marked = focusable.find((el) => el.hasAttribute('data-initial-focus'));
  if (marked) return marked;
  const field = focusable.find((el) =>
    el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
  if (field) return field;
  const primary = focusable.find((el) => el.classList.contains('is-save'));
  if (primary) return primary;
  // Window chrome (minimize/close) comes first in several headers; starting
  // there would make the first Enter close or minimize the window.
  const body = focusable.find((el) => !el.classList.contains('settings-header-close') && !el.classList.contains('titlebar-btn'));
  return body ?? focusable[0];
}

let trapSubscribers = 0;

function handleDialogTrapKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Tab') return;
  const dialog = topmostDialog();
  if (!dialog) return;
  const focusable = dialogFocusableElements(dialog);
  if (!focusable.length) {
    event.preventDefault();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement as HTMLElement | null;
  if (!active || !dialog.contains(active)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  } else if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * Shared focus trap for every `role="dialog" aria-modal="true"` surface.
 * One subscriber (the always-mounted hosts in MainApp/Sidebar/NoteList/
 * NoteEditor) is enough to keep Tab inside whichever dialog is topmost,
 * including nested secondary overlays; dialog components additionally pass
 * `initialFocus` to move focus in on open and restore it on close.
 * Elements with `data-initial-focus` win over the heuristic order
 * (marked → first field → primary action → first non-chrome control).
 */
export function useDialogFocusTrap(options?: { enabled?: boolean; initialFocus?: boolean }) {
  const enabled = options?.enabled ?? true;
  const initialFocus = options?.initialFocus ?? false;
  const savedFocusRef = useRef<HTMLElement | null>(null);

  // Capture runs in a layout effect, before any passive effect, including
  // child autofocus effects (for example the settings search field
  // focusing itself on mount). It therefore still sees the element that
  // opened the dialog; capturing in the passive effect below could
  // already see an element inside the dialog, which is gone by close
  // time and would leave focus on <body> instead of restoring it
  // (the same class of bug as CyberLauncher KB-002).
  useLayoutEffect(() => {
    if (!enabled || !initialFocus) return;
    const active = document.activeElement;
    savedFocusRef.current = active instanceof HTMLElement && !topmostDialog()?.contains(active)
      ? active
      : null;
  }, [enabled, initialFocus]);

  useEffect(() => {
    if (!enabled) return;
    trapSubscribers += 1;
    if (trapSubscribers === 1) {
      window.addEventListener('keydown', handleDialogTrapKeyDown, true);
    }

    let focusTimer: ReturnType<typeof setTimeout> | undefined;
    if (initialFocus) {
      focusTimer = setTimeout(() => {
        const dialog = topmostDialog();
        if (!dialog) return;
        const active = document.activeElement;
        // An autoFocus inside the dialog already won the race.
        if (active && active !== document.body && dialog.contains(active)) return;
        initialDialogFocusTarget(dialog)?.focus();
      }, 0);
    }

    return () => {
      if (focusTimer) clearTimeout(focusTimer);
      trapSubscribers -= 1;
      if (trapSubscribers <= 0) {
        trapSubscribers = 0;
        window.removeEventListener('keydown', handleDialogTrapKeyDown, true);
      }
      if (initialFocus) {
        const saved = savedFocusRef.current;
        savedFocusRef.current = null;
        if (saved && saved.isConnected) restoreFocusWithoutTooltip(saved);
      }
    };
  }, [enabled, initialFocus]);
}

/** Suite-wide Enter glyph: the lucide return arrow, matching CyberFiles' DialogButton. */
export function EnterGlyph() {
  return (
    <KeyHint>
      <CornerDownLeft className="modal-key-glyph" strokeWidth={2.5} aria-hidden="true" />
    </KeyHint>
  );
}

/** Suite-standard settings close key: Esc, shown as the word "Esc" like CyberGo. */
export function EscHint() {
  return <KeyHint>Esc</KeyHint>;
}

export function useModalKeys(opts: {
  enabled: boolean;
  onEsc?: () => void;
  onEnter?: () => void;
}) {
  const { enabled, onEsc, onEnter } = opts;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onEsc?.();
        return;
      }
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      if ((e.target as HTMLElement | null)?.tagName === 'BUTTON') return;
      if ((e.target as HTMLElement | null)?.tagName === 'TEXTAREA') return;
      e.preventDefault();
      onEnter?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, onEsc, onEnter]);
}
