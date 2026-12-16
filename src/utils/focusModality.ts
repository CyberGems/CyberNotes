// Tracks the last input modality and guards programmatic focus restoration so
// tooltips only open for deliberate focus. Kept outside Tooltip.tsx because
// ModalActions and other components need the restore helper and some tests
// mock the Tooltip component module.

let lastInputWasKeyboard = false;
let restoringDialogFocus = false;

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', () => { lastInputWasKeyboard = true; }, true);
  const markPointer = () => { lastInputWasKeyboard = false; };
  window.addEventListener('pointerdown', markPointer, true);
  window.addEventListener('mousedown', markPointer, true);
}

export function wasLastInputKeyboard(): boolean {
  return lastInputWasKeyboard;
}

export function isRestoringDialogFocus(): boolean {
  return restoringDialogFocus;
}

/** Focus an element returned by a closing dialog without opening its tooltip. */
export function restoreFocusWithoutTooltip(element: HTMLElement | null | undefined): void {
  if (!element || !element.isConnected) return;
  restoringDialogFocus = true;
  try {
    element.focus();
  } finally {
    restoringDialogFocus = false;
  }
}
