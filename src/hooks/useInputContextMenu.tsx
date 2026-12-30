import { useEffect, useState, useRef, useCallback, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Scissors, Copy, Clipboard, CheckSquare, Trash2, Undo2, Redo2 } from 'lucide-react';
import { Language, TRANSLATIONS } from '../languages';
import { zVar } from '../utils/zLayers';
import { useExclusiveMenu } from './useExclusiveMenu';

interface MenuState {
  x: number;
  y: number;
  hasSelection: boolean;
  hasValue: boolean;
  isPassword: boolean;
  canPaste: boolean;
}

/**
 * Menú contextual reutilizable para campos de texto (<input>/<textarea>).
 * Provee Deshacer, Rehacer, Cortar, Copiar, Pegar, Seleccionar todo y Eliminar,
 * con el estilo de los menús de la app. Una sola instancia por componente sirve
 * a todos sus campos: basta con repartir `onContextMenu` y renderizar `menu`.
 *
 * Deshacer y Rehacer van siempre habilitados a propósito: Chromium no mantiene
 * un historial por campo (`queryCommandEnabled('undo')` responde por documento
 * y devuelve true en un input que nunca se editó), y el comando nativo no hace
 * nada cuando no hay historial. Deshabilitarlos siempre, como hacía el menú del
 * título flotante, los dejaba visibles sin poder usarse nunca.
 */
export function useInputContextMenu(language: Language) {
  const [menu, setMenu] = useState<MenuState | null>(null);
  const targetRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  const onContextMenu = useCallback((e: React.MouseEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    targetRef.current = el;
    el.focus();
    const hasSelection = el.selectionStart !== el.selectionEnd;
    const hasValue = (el.value?.length ?? 0) > 0;
    // El navegador bloquea Cortar/Copiar en campos de contraseña por seguridad.
    const isPassword = (el as HTMLInputElement).type === 'password';

    // Evitar que el menú se desborde de la ventana.
    const MENU_W = 190, MENU_H = 300, margin = 8;
    let x = e.clientX, y = e.clientY;
    if (x + MENU_W + margin > window.innerWidth) x = window.innerWidth - MENU_W - margin;
    if (y + MENU_H + margin > window.innerHeight) y = window.innerHeight - MENU_H - margin;
    setMenu({ x: Math.max(margin, x), y: Math.max(margin, y), hasSelection, hasValue, isPassword, canPaste: true });
  }, []);

  const close = useCallback(() => setMenu(null), []);
  useExclusiveMenu(menu !== null, close);

  // `open` cambia solo al abrir y cerrar, no cuando el cuerpo del menú se
  // actualiza; usar `menu` como dependencia relanzaría el sondeo en bucle.
  const open = menu !== null;

  // Esc cierra el menú sin cerrar el modal que lo contiene: se escucha en
  // captura para adelantarse al manejo de Esc del diálogo.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      targetRef.current?.focus();
      setMenu(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  // Pegar solo cuando hay algo legible: un portapapeles vacío deja la acción
  // deshabilitada, como pide el contrato de menús de la suite.
  useEffect(() => {
    if (!open || !navigator.clipboard?.readText) return;
    let cancelled = false;
    navigator.clipboard.readText()
      .then(text => { if (!cancelled) setMenu(m => (m ? { ...m, canPaste: text.length > 0 } : m)); })
      .catch(() => { /* sin permiso: queda habilitado, el SO puede pegarla */ });
    return () => { cancelled = true; };
  }, [open]);

  // Las operaciones usan execCommand sobre el campo enfocado: dispara el evento
  // 'input' nativo, así los componentes controlados (value/onChange) se actualizan.
  const exec = (command: string) => {
    targetRef.current?.focus();
    document.execCommand(command);
    close();
  };

  const selectAll = () => {
    targetRef.current?.focus();
    targetRef.current?.select();
    close();
  };

  const paste = () => {
    const el = targetRef.current;
    if (!el) { close(); return; }
    navigator.clipboard.readText()
      .then(text => { el.focus(); document.execCommand('insertText', false, text); })
      .catch(() => { el.focus(); document.execCommand('paste'); })
      .finally(close);
  };


  const itemStyle = (enabled: boolean): CSSProperties => ({
    textAlign: 'left', padding: '6px 10px', fontSize: 13,
    background: 'transparent', border: 'none', borderRadius: 4,
    color: !enabled ? 'var(--text-muted)' : 'var(--text-primary)',
    cursor: enabled ? 'pointer' : 'default',
    opacity: enabled ? 1 : 0.5,
  });

  const Item = ({ icon, label, enabled, onClick, danger }: { icon: ReactNode; label: string; enabled: boolean; onClick: () => void; danger?: boolean }) => (
    <button
      type="button"
      role="menuitem"
      disabled={!enabled}
      onMouseDown={e => {
        e.preventDefault();
        e.stopPropagation();
        if (!enabled) return;
        onClick();
      }}
      style={{
        ...itemStyle(enabled),
        display: 'flex',
        alignItems: 'center',
        gap: 8,
      }}
      onMouseEnter={e => { if (enabled) (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 16, height: 16, color: danger ? 'var(--danger)' : 'inherit', flexShrink: 0 }}>
        {icon}
      </span>
      <span style={{ flex: 1 }}>{label}</span>
    </button>
  );

  const menu_el = menu ? createPortal(
    <>
      {/* Backdrop para cerrar al clicar fuera. */}
      <div style={{ position: 'fixed', inset: 0, zIndex: zVar('popover') }} onMouseDown={close} />
      <div
        role="menu"
        aria-label={TRANSLATIONS[language].editor.textFieldActions}
        className="glass-effect"
        style={{
          position: 'fixed', left: menu.x, top: menu.y,
          background: 'var(--bg-modal)', border: '1px solid var(--border)',
          borderRadius: 'var(--radius-sm)', padding: 6, zIndex: zVar('context-menu'),
          boxShadow: 'var(--shadow-elevated, 0 8px 32px rgba(0,0,0,0.5))', minWidth: 180,
          display: 'flex', flexDirection: 'column', gap: 2,
        }}
        onMouseDown={e => e.preventDefault()}  // mantiene el campo enfocado
        onClick={e => e.stopPropagation()}
      >
        <Item icon={<Undo2 size={13} />} label={TRANSLATIONS[language].editor.undo} enabled={true} onClick={() => exec('undo')} />
        <Item icon={<Redo2 size={13} />} label={TRANSLATIONS[language].editor.redo} enabled={true} onClick={() => exec('redo')} />
        <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
        <Item icon={<Scissors size={13} />} label={TRANSLATIONS[language].editor.stickyCut} enabled={menu.hasSelection && !menu.isPassword} onClick={() => exec('cut')} />
        <Item icon={<Copy size={13} />} label={TRANSLATIONS[language].editor.stickyCopy} enabled={menu.hasSelection && !menu.isPassword} onClick={() => exec('copy')} />
        <Item icon={<Clipboard size={13} />} label={TRANSLATIONS[language].editor.paste} enabled={menu.canPaste} onClick={paste} />
        <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
        <Item icon={<CheckSquare size={13} />} label={TRANSLATIONS[language].editor.stickySelectAll} enabled={menu.hasValue} onClick={selectAll} />
        <Item icon={<Trash2 size={13} />} label={TRANSLATIONS[language].general.delete} enabled={menu.hasSelection} onClick={() => exec('delete')} danger />
      </div>
    </>,
    document.body
  ) : null;

  return { onContextMenu, menu: menu_el };
}

export type InputContextMenu = ReturnType<typeof useInputContextMenu>;
