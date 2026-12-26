import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { fill, TRANSLATIONS, type Language } from '../languages';
import { findShortcutConflict } from '../shortcuts';

export type GlobalHotkeyTarget = 'toggleWindow' | 'toggleSticky';

/** Atajo global por defecto (misma fuente que electron/main.ts). */
export const DEFAULT_TOGGLE_HOTKEY = 'Alt+Shift+N';
export const DEFAULT_STICKY_TOGGLE_HOTKEY = 'Alt+Shift+F';

interface HotkeyCaptureOptions {
  language: Language;
  /** Saved shortcut, empty string when the shortcut is disabled. */
  value: string;
  /** Shortcut restored by the reset button. */
  defaultValue: string;
  /** Persists a new chord; an empty string disables the shortcut. */
  onChange: (value: string) => void | Promise<void>;
  /** The other global shortcut, so a chord cannot be assigned twice. */
  otherHotkey: string;
  /** Message shown when the chord matches `otherHotkey`. */
  otherHotkeyMessage: string;
  /** Shortcut entry that receives the chord. */
  target: GlobalHotkeyTarget;
}

const MODIFIER_KEYS = ['Control', 'Alt', 'Shift', 'Meta', 'OS'];
const NON_PRINTABLE_KEY = /^(F\d{1,2}|Up|Down|Left|Right|Home|End|PageUp|PageDown|Insert|Tab|Enter|Space)$/;

/** Modifiers still held while capturing, e.g. "Ctrl + Shift + …". */
function formatHeldPreview(e: KeyboardEvent<HTMLInputElement>): string | null {
  const mods: string[] = [];
  if (e.ctrlKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (e.metaKey) mods.push('Meta');
  if (mods.length === 0) return null;
  return `${mods.join(' + ')} + …`;
}

/**
 * Click-to-record capture for one global shortcut: validates the chord,
 * rejects app conflicts and the other global shortcut, and saves on the
 * first complete combination. Escape cancels, Backspace/Delete clears.
 */
export function useHotkeyCapture({
  language,
  value,
  defaultValue,
  onChange,
  otherHotkey,
  otherHotkeyMessage,
  target,
}: HotkeyCaptureOptions) {
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const stopCapture = () => {
    setCapturing(false);
    setPreview(null);
  };

  const cancel = () => {
    setError(null);
    stopCapture();
  };

  const startCapture = () => {
    setError(null);
    setPreview(null);
    setCapturing(true);
  };

  const clear = () => {
    setError(null);
    stopCapture();
    void onChange('');
  };

  const restore = () => {
    setError(null);
    stopCapture();
    void onChange(defaultValue);
  };

  useEffect(() => {
    if (!capturing) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (inputRef.current && !inputRef.current.contains(e.target as Node)) {
        stopCapture();
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [capturing]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!capturing) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.key === 'Escape') {
      cancel();
      return;
    }

    if (e.key === 'Backspace' || e.key === 'Delete') {
      clear();
      return;
    }

    if (MODIFIER_KEYS.includes(e.key)) {
      setPreview(formatHeldPreview(e));
      return;
    }

    const mods: string[] = [];
    if (e.ctrlKey) mods.push('Ctrl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    if (e.metaKey) mods.push('Meta');

    let key = e.key;
    if (key.length === 1) key = key.toUpperCase();
    else if (key.startsWith('Arrow')) key = key.replace('Arrow', '');
    else if (key === ' ') key = 'Space';

    // A global shortcut without Ctrl/Alt/Win would steal keys from every app.
    // Shift alone is accepted only with non-printable keys (F1-F12, arrows...).
    const hasStrongModifier = e.ctrlKey || e.altKey || e.metaKey;
    if (!hasStrongModifier && !NON_PRINTABLE_KEY.test(key)) {
      setError(TRANSLATIONS[language].settings.addCtrlAltOrWinShiftAloneIs);
      return;
    }

    const acc = mods.concat(key).join('+');
    if (otherHotkey && acc.toLowerCase() === otherHotkey.toLowerCase()) {
      setError(otherHotkeyMessage);
      return;
    }

    const conflict = findShortcutConflict(acc, target, {
      toggleWindow: target === 'toggleWindow' ? value : otherHotkey,
      toggleSticky: target === 'toggleSticky' ? value : otherHotkey,
    });
    if (conflict) {
      const items = TRANSLATIONS[language].shortcuts.items as Record<string, string>;
      setError(fill(TRANSLATIONS[language].settings.thisShortcutConflictsWithLabel, {
        label: items[conflict.entry.id] ?? conflict.entry.id,
        chord: conflict.chord,
      }));
      return;
    }

    setError(null);
    stopCapture();
    void onChange(acc);
  };

  const handleKeyUp = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!capturing) return;
    setPreview(formatHeldPreview(e));
  };

  return {
    inputRef,
    capturing,
    error,
    preview,
    /** What the read-only input shows: the held modifiers or the saved chord. */
    inputValue: capturing ? (preview ?? '') : value,
    startCapture,
    cancel,
    clear,
    restore,
    handleKeyDown,
    handleKeyUp,
  };
}

export type HotkeyCapture = ReturnType<typeof useHotkeyCapture>;
