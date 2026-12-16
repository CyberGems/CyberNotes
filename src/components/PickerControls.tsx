import { useCallback, useEffect, useRef, useState } from 'react';
import { ListPlus, X } from 'lucide-react';
import { Language, TRANSLATIONS, fill } from '../languages';
import { emojiDisplayName } from '../utils/emojiNames';
import NativeGlyph from './NativeGlyph';

// `es`/`en` are the name pair only emoji entries still carry. Symbols read
// their name from the catalog through `describe`, so these stay optional.
export interface QueuedPickerItem { queueId: number; value: string; es?: string; en?: string; }

export function PickerModeButton({ language, active, count, onToggle }: {
  language: Language; active: boolean; count: number; onToggle: () => void;
}) {
  return <button type="button" className={`picker-mode${active ? ' is-active' : ''}`} aria-pressed={active} onClick={onToggle}>
    <ListPlus size={15} aria-hidden="true" />
    <span>{TRANSLATIONS[language].picker.multiple}</span>
    {count > 0 && <span className="picker-mode-count">{count}</span>}
  </button>;
}

export function PickerTray({ language, kind, entries, fontFamily, onRemove, onReorder, onClear, focusSearch, describe }: {
  language: Language; kind: 'emoji' | 'symbol'; entries: readonly QueuedPickerItem[]; fontFamily: string;
  onRemove: (queueId: number) => void; onReorder: (sourceId: number, targetId: number | null, after: boolean) => void; onClear: () => void; focusSearch: () => void;
  describe?: (entry: QueuedPickerItem) => string;
}) {
  const itemsRef = useRef<HTMLDivElement>(null);
  const draggedId = useRef<number | null>(null);
  const [dropHint, setDropHint] = useState<{ id: number | null; after: boolean } | null>(null);
  const scrollFrame = useRef<number | null>(null);
  const dragPoint = useRef<{ x: number; y: number } | null>(null);
  const stopAutoScroll = useCallback(() => {
    if (scrollFrame.current !== null) cancelAnimationFrame(scrollFrame.current);
    scrollFrame.current = null;
    dragPoint.current = null;
  }, []);
  const resetDrag = useCallback(() => {
    stopAutoScroll(); draggedId.current = null; setDropHint(null);
  }, [stopAutoScroll]);
  useEffect(() => {
    window.addEventListener('blur', resetDrag);
    return () => { window.removeEventListener('blur', resetDrag); stopAutoScroll(); };
  }, [resetDrag, stopAutoScroll]);
  const autoScroll = (x: number, y: number) => {
    dragPoint.current = { x, y };
    if (scrollFrame.current !== null) return;
    let previous: number | null = null;
    const advance = (now: number) => {
      scrollFrame.current = null;
      const tray = itemsRef.current, point = dragPoint.current;
      if (!tray || !point || draggedId.current === null) return;
      const bounds = tray.getBoundingClientRect();
      const edge = Math.min(32, bounds.height / 3);
      if (edge <= 0 || point.x < bounds.left || point.x > bounds.right || point.y < bounds.top || point.y > bounds.bottom) return;
      const strength = point.y < bounds.top + edge ? -(bounds.top + edge - point.y) / edge
        : point.y > bounds.bottom - edge ? (point.y - bounds.bottom + edge) / edge : 0;
      if (!strength) return;
      const maximum = Math.max(0, tray.scrollHeight - tray.clientHeight);
      const next = Math.max(0, Math.min(maximum, tray.scrollTop + strength * 360 * Math.min(40, previous === null ? 16 : now - previous) / 1000));
      previous = now;
      if (next === tray.scrollTop) return;
      tray.scrollTop = next;
      // The pointer can stay still while new chips move underneath it.
      const target = document.elementFromPoint?.(point.x, point.y)?.closest<HTMLElement>('[data-queue-id]');
      if (target && tray.contains(target)) {
        const rect = target.getBoundingClientRect();
        const hint = { id: Number(target.dataset.queueId), after: point.x >= rect.left + rect.width / 2 };
        setDropHint(current => current?.id === hint.id && current.after === hint.after ? current : hint);
      }
      scrollFrame.current = requestAnimationFrame(advance);
    };
    scrollFrame.current = requestAnimationFrame(advance);
  };
  return <section className="picker-tray" aria-label={kind === 'emoji'
    ? (TRANSLATIONS[language].picker.emojiTray) : (TRANSLATIONS[language].picker.symbolTray)}>
    <div className="picker-tray-header">
      <span role="status">{TRANSLATIONS[language].picker.queued}: {entries.length}</span>
      <button type="button" className="picker-clear" disabled={!entries.length} onClick={() => { onClear(); focusSearch(); }}>
        {TRANSLATIONS[language].picker.clear}
      </button>
    </div>
    {entries.length > 0 && <p className="picker-tray-hint">{TRANSLATIONS[language].picker.dragToReorderClickToRemove}</p>}
    <div ref={itemsRef} className={`picker-tray-items${dropHint?.id === null ? ' drop-at-end' : ''}`}
      onDragOverCapture={event => {
        if (draggedId.current === null) return;
        event.preventDefault(); autoScroll(event.clientX, event.clientY);
      }}
      onDragOver={event => {
        if (draggedId.current === null || event.target !== event.currentTarget) return;
        event.preventDefault(); event.dataTransfer.dropEffect = 'move';
        setDropHint({ id: null, after: true });
      }}
      onDragLeave={event => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
          stopAutoScroll(); setDropHint(null);
        }
      }}
      onDrop={event => {
        if (draggedId.current === null) return;
        event.preventDefault();
        onReorder(draggedId.current, null, true); resetDrag();
      }}>
      {entries.length ? entries.map((entry, index) => <button key={entry.queueId} type="button"
        className={`picker-chip${dropHint?.id === entry.queueId ? (dropHint.after ? ' drop-after' : ' drop-before') : ''}`}
        draggable
        data-queue-id={entry.queueId}
        onDragStart={event => {
          draggedId.current = entry.queueId;
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('application/x-cybernotes-picker-item', String(entry.queueId));
        }}
        onDragOver={event => {
          if (draggedId.current === null) return;
          event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = 'move';
          const rect = event.currentTarget.getBoundingClientRect();
          setDropHint({ id: entry.queueId, after: event.clientX >= rect.left + rect.width / 2 });
        }}
        onDrop={event => {
          if (draggedId.current === null) return;
          event.preventDefault(); event.stopPropagation();
          const rect = event.currentTarget.getBoundingClientRect();
          onReorder(draggedId.current, entry.queueId, event.clientX >= rect.left + rect.width / 2);
          resetDrag();
        }}
        onDragEnd={resetDrag}
        onKeyDown={event => {
          if (!event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
          event.preventDefault();
          const after = event.key === 'ArrowRight';
          const target = entries[index + (after ? 1 : -1)];
          if (target) onReorder(entry.queueId, target.queueId, after);
        }}
        aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
        aria-label={fill(TRANSLATIONS[language].picker.removeItemAtPosition, {
          // Symbols take their name from the catalog; emoji resolve it in
          // every shipped language, with English as the fallback.
          item: describe ? describe(entry) : emojiDisplayName(entry.value, entry.es, entry.en, language),
          position: index + 1,
        })}
        onClick={() => {
          onRemove(entry.queueId);
          requestAnimationFrame(() => {
            const buttons = itemsRef.current?.querySelectorAll<HTMLButtonElement>('.picker-chip');
            const next = buttons?.[Math.min(index, buttons.length - 1)];
            if (next) next.focus({ preventScroll: true }); else focusSearch();
          });
        }}>
        <NativeGlyph value={entry.value} fontFamily={fontFamily} />
        <X size={12} aria-hidden="true" />
      </button>) : <span className="picker-tray-empty">{kind === 'emoji'
        ? (TRANSLATIONS[language].picker.chooseEmojisForYourGroupYouCanRepeat)
        : (TRANSLATIONS[language].picker.chooseSymbolsForYourGroupYouCanRepeat)}</span>}
    </div>
  </section>;
}

export function reorderPickerEntries<T extends QueuedPickerItem>(entries: T[], sourceId: number, targetId: number | null, after: boolean): T[] {
  const source = entries.find(entry => entry.queueId === sourceId);
  if (!source || sourceId === targetId || (targetId !== null && !entries.some(entry => entry.queueId === targetId))) return entries;
  const next = entries.filter(entry => entry.queueId !== sourceId);
  const index = targetId === null ? next.length : next.findIndex(entry => entry.queueId === targetId) + (after ? 1 : 0);
  next.splice(index, 0, source);
  return next;
}
