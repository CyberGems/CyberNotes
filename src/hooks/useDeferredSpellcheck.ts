import { useCallback, useEffect, useRef, type MutableRefObject } from 'react';
import type { Editor } from '@tiptap/react';

/**
 * Progressive spellcheck shared by the main editor and the sticky-note editor.
 * Both mount with spellcheck="false" and enable it after the first paint so
 * Chromium's spellchecker does not delay the caret on note hydration.
 */
export function useDeferredSpellcheck(
  editorRef: MutableRefObject<Editor | null>,
  delayMs = 400,
): {
  spellcheckOnRef: MutableRefObject<boolean>;
  enableSpellcheckSoon: (delay?: number) => void;
  cancelSpellcheckSoon: () => void;
  disableSpellcheck: () => void;
} {
  const spellcheckOnRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelSpellcheckSoon = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const enableSpellcheckSoon = useCallback((delay = delayMs) => {
    cancelSpellcheckSoon();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const ed = editorRef.current;
      if (!ed || ed.isDestroyed || spellcheckOnRef.current) return;
      spellcheckOnRef.current = true;
      // Re-apply editorProps so ProseMirror recalculates the attribute now.
      try { ed.view.setProps(ed.options.editorProps); } catch { /* view not ready */ }
    }, delay);
  }, [cancelSpellcheckSoon, delayMs, editorRef]);

  const disableSpellcheck = useCallback(() => {
    cancelSpellcheckSoon();
    spellcheckOnRef.current = false;
    const ed = editorRef.current;
    if (ed && !ed.isDestroyed) {
      try { ed.view.dom.setAttribute('spellcheck', 'false'); } catch { /* view not ready */ }
    }
  }, [cancelSpellcheckSoon, editorRef]);

  useEffect(() => cancelSpellcheckSoon, [cancelSpellcheckSoon]);

  return { spellcheckOnRef, enableSpellcheckSoon, cancelSpellcheckSoon, disableSpellcheck };
}
