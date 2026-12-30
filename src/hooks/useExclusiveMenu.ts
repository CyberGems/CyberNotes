import { useEffect, useRef } from 'react';

const MENU_OPEN_EVENT = 'cybernotes:menu-open';

/**
 * Mantiene un solo menú contextual/popover abierto a la vez en toda la app.
 * Cada menú registra su estado `open`; al abrirse anuncia su identidad y
 * cualquier otro menú registrado se cierra. Así un clic derecho sobre otra
 * zona (por ejemplo la barra del editor con el menú de una nota abierto) no
 * deja dos menús superpuestos.
 *
 * `closeOnEscape` is opt-in so menus that restore focus or have their own
 * Escape handler keep owning that behavior.
 */
export function useExclusiveMenu(
  open: boolean,
  close: () => void,
  options?: { closeOnEscape?: boolean },
) {
  const idRef = useRef<symbol | null>(null);
  if (!idRef.current) idRef.current = Symbol('menu');
  const closeRef = useRef(close);
  closeRef.current = close;
  const closeOnEscape = options?.closeOnEscape ?? false;

  useEffect(() => {
    if (!open) return;
    const id = idRef.current!;
    const handleOtherMenuOpen = (event: Event) => {
      if ((event as CustomEvent<symbol>).detail !== id) closeRef.current();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!closeOnEscape || event.key !== 'Escape') return;
      // Close the menu before the surrounding dialog or page handles Esc.
      event.preventDefault();
      event.stopPropagation();
      closeRef.current();
    };
    window.addEventListener(MENU_OPEN_EVENT, handleOtherMenuOpen);
    if (closeOnEscape) window.addEventListener('keydown', handleKeyDown, true);
    window.dispatchEvent(new CustomEvent<symbol>(MENU_OPEN_EVENT, { detail: id }));
    return () => {
      window.removeEventListener(MENU_OPEN_EVENT, handleOtherMenuOpen);
      if (closeOnEscape) window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, closeOnEscape]);
}
