import { useEffect, useRef } from 'react';

const MENU_OPEN_EVENT = 'cybernotes:menu-open';

/**
 * Mantiene un solo menú contextual/popover abierto a la vez en toda la app.
 * Cada menú registra su estado `open`; al abrirse anuncia su identidad y
 * cualquier otro menú registrado se cierra. Así un clic derecho sobre otra
 * zona (por ejemplo la barra del editor con el menú de una nota abierto) no
 * deja dos menús superpuestos.
 */
export function useExclusiveMenu(open: boolean, close: () => void) {
  const idRef = useRef<symbol | null>(null);
  if (!idRef.current) idRef.current = Symbol('menu');
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    if (!open) return;
    const id = idRef.current!;
    const handleOtherMenuOpen = (event: Event) => {
      if ((event as CustomEvent<symbol>).detail !== id) closeRef.current();
    };
    window.addEventListener(MENU_OPEN_EVENT, handleOtherMenuOpen);
    window.dispatchEvent(new CustomEvent<symbol>(MENU_OPEN_EVENT, { detail: id }));
    return () => window.removeEventListener(MENU_OPEN_EVENT, handleOtherMenuOpen);
  }, [open]);
}
