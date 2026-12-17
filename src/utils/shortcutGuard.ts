/**
 * Shared guard for local Alt+letter shortcuts handled outside the editor.
 * Returns true when the event target is a text field, an open modal dialog,
 * a menu, or the word context menu, so the shortcut must not fire.
 */
export function isLocalShortcutBlocked(
  target: EventTarget | null,
  options: { allowRecentPopover?: boolean; allowEditor?: boolean } = {},
): boolean {
  const element = target instanceof Element ? target : null;
  if (!element) return false;
  const editable = options.allowEditor
    ? 'input, textarea, select, [role="menu"], [data-word-menu]'
    : 'input, textarea, select, [contenteditable], .ProseMirror, [role="menu"], [data-word-menu]';
  if (element.closest(editable)) {
    return true;
  }
  const dialog = element.closest('[role="dialog"]');
  if (dialog && !(options.allowRecentPopover && dialog.hasAttribute('data-recent-popover'))) {
    return true;
  }
  return false;
}
