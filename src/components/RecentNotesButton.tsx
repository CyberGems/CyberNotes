import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BrushCleaning, Clock, X } from 'lucide-react';
import { TRANSLATIONS, fill, intlLocale, type Language } from '../languages';
import type { Folder, Note } from '../types';
import Tooltip from './Tooltip';
import { restoreFocusWithoutTooltip } from '../utils/focusModality';

interface Props {
  language: Language;
  notes: Note[];
  folders: Folder[];
  openedHistory?: Record<string, number>;
  recentClearedAt?: number;
  onClearRecent?: () => void;
  onSelectNote: (id: string) => void;
}

const RECENT_LIMIT = 10;

function timeAgo(iso: string, language: Language): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  const text = TRANSLATIONS[language].sidebar.timeAgo;
  if (minutes < 1) return text.justNow;
  if (minutes < 60) return fill(text.minutes, { minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return fill(text.hours, { hours });
  const days = Math.floor(hours / 24);
  if (days < 7) {
    // English says "1d ago", Spanish "hace 1 día"; the plural form is a
    // property of the language, so each catalog carries both.
    return fill(days === 1 ? text.day : text.days, { days });
  }
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return fill(text.weeks, { weeks });
  return new Date(iso).toLocaleDateString(intlLocale(language), { month: 'short', day: 'numeric' });
}

export interface RecentNotesHandle {
  toggle: () => void;
}

/** Title bar button with the Recent notes popover (edited / opened / created). */
const RecentNotesButton = forwardRef<RecentNotesHandle, Props>(function RecentNotesButton({
  language,
  notes,
  folders,
  openedHistory = {},
  recentClearedAt = 0,
  onClearRecent,
  onSelectNote,
}, ref) {
  const t = TRANSLATIONS[language];
  const [showRecent, setShowRecent] = useState(false);
  const [recentTab, setRecentTab] = useState<'edited' | 'opened' | 'created'>('edited');
  const [clearConfirm, setClearConfirm] = useState(false);
  const [menuLayout, setMenuLayout] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
  const recentBtnRef = useRef<HTMLButtonElement>(null);
  const recentMenuRef = useRef<HTMLDivElement>(null);
  const recentListRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!showRecent || !recentBtnRef.current) {
      setMenuLayout(null);
      return;
    }
    const updateLayout = () => {
      const anchor = recentBtnRef.current?.getBoundingClientRect();
      if (!anchor) return;
      const edge = 8;
      const gap = 4;
      const width = Math.min(360, window.innerWidth - edge * 2);
      const left = Math.max(edge, Math.min(anchor.left, window.innerWidth - width - edge));
      const spaceAbove = Math.max(0, anchor.top - gap - edge);
      const spaceBelow = Math.max(0, window.innerHeight - anchor.bottom - gap - edge);
      const opensBelow = spaceBelow > spaceAbove;
      const availableSpace = opensBelow ? spaceBelow : spaceAbove;
      if (availableSpace < 240 && window.innerHeight - edge * 2 > availableSpace) {
        setMenuLayout({ left, width, top: edge, maxHeight: Math.max(0, window.innerHeight - edge * 2) });
        return;
      }
      setMenuLayout({
        left,
        width,
        maxHeight: availableSpace,
        ...(opensBelow
          ? { top: anchor.bottom + gap }
          : { bottom: window.innerHeight - anchor.top + gap }),
      });
    };
    updateLayout();
    window.addEventListener('resize', updateLayout);
    return () => window.removeEventListener('resize', updateLayout);
  }, [showRecent]);

  const toggleRecent = useCallback(() => {
    setShowRecent(prev => !prev);
    setClearConfirm(false);
  }, []);

  useImperativeHandle(ref, () => ({ toggle: toggleRecent }), [toggleRecent]);

  useEffect(() => {
    if (!showRecent) return;
    const onClick = (e: MouseEvent) => {
      if (
        recentBtnRef.current && !recentBtnRef.current.contains(e.target as Node) &&
        recentMenuRef.current && !recentMenuRef.current.contains(e.target as Node)
      ) {
        setShowRecent(false);
        setClearConfirm(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setShowRecent(false);
      setClearConfirm(false);
      restoreFocusWithoutTooltip(recentBtnRef.current);
    };
    const timer = setTimeout(() => document.addEventListener('click', onClick), 0);
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [showRecent]);

  const recentForTab = useMemo(() => {
    if (recentTab === 'opened') {
      return [...notes]
        .filter(n => openedHistory[n.id] && openedHistory[n.id] > recentClearedAt)
        .sort((a, b) => openedHistory[b.id] - openedHistory[a.id])
        .slice(0, RECENT_LIMIT)
        .map(n => ({ note: n, ts: new Date(openedHistory[n.id]).toISOString() }));
    }
    const field = recentTab === 'created' ? 'created_at' : 'updated_at';
    return [...notes]
      .filter(n => !recentClearedAt || new Date(n[field]).getTime() > recentClearedAt)
      .sort((a, b) => new Date(b[field]).getTime() - new Date(a[field]).getTime())
      .slice(0, RECENT_LIMIT)
      .map(n => ({ note: n, ts: n[field] }));
  }, [recentTab, notes, openedHistory, recentClearedAt]);

  useLayoutEffect(() => {
    if (showRecent && recentListRef.current) recentListRef.current.scrollTop = 0;
  }, [showRecent, recentTab]);

  const recentTabs: { id: 'edited' | 'opened' | 'created'; label: string }[] = [
    { id: 'edited', label: t.sidebar.recentEdited },
    { id: 'opened', label: t.sidebar.recentOpened },
    { id: 'created', label: t.sidebar.recentCreated },
  ];

  return (
    <>
      <Tooltip placement="bottom" label={t.sidebar.recentNotes}>
        <button
          ref={recentBtnRef}
          type="button"
          className={`btn-icon titlebar-btn${showRecent ? ' is-open' : ''}`}
          aria-label={t.sidebar.recentNotes}
          aria-haspopup="dialog"
          aria-expanded={showRecent}
          onClick={(e) => { e.stopPropagation(); setShowRecent(prev => !prev); setClearConfirm(false); }}
          style={{ width: 28, height: 28 }}
        >
          <Clock size={14} />
        </button>
      </Tooltip>

      {showRecent && recentBtnRef.current && menuLayout && createPortal(
        <div
          ref={recentMenuRef}
          role="dialog"
          aria-label={t.sidebar.recentTitle}
          className="glass-effect"
          style={{
            position: 'fixed',
            left: menuLayout.left,
            top: menuLayout.top,
            bottom: menuLayout.bottom,
            width: menuLayout.width,
            height: Math.min(500, menuLayout.maxHeight),
            maxHeight: menuLayout.maxHeight,
            boxSizing: 'border-box',
            overflow: 'hidden',
            background: 'var(--bg-modal)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            padding: 8,
            boxShadow: 'var(--shadow-elevated, 0 8px 24px rgba(0,0,0,0.4))',
            zIndex: 100000,
            display: 'flex',
            flexDirection: 'column',
            gap: 3,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 6px 6px 10px', flexShrink: 0 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
              {t.sidebar.recentTitle}
            </span>
            <Tooltip placement="left" label={TRANSLATIONS[language].lockScreen.close}>
              <button
                onClick={() => { setShowRecent(false); setClearConfirm(false); }}
                aria-label={TRANSLATIONS[language].lockScreen.close}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  width: 26, height: 26, background: 'transparent', color: 'var(--text-muted)',
                  border: 'none', borderRadius: 6, cursor: 'pointer', transition: 'background 0.12s, color 0.12s',
                }}
              >
                <X size={15} />
              </button>
            </Tooltip>
          </div>

          <div style={{ display: 'flex', gap: 4, margin: '2px 0 8px', flexShrink: 0 }}>
            {recentTabs.map(tab => {
              const active = recentTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setRecentTab(tab.id)}
                  style={{
                    flex: 1,
                    padding: '6px 4px',
                    fontSize: 12.5,
                    fontWeight: active ? 600 : 500,
                    background: active ? 'var(--accent-dim)' : 'transparent',
                    color: active ? 'var(--text-accent)' : 'var(--text-secondary)',
                    border: '1px solid ' + (active ? 'var(--accent)' : 'var(--border)'),
                    borderRadius: 6,
                    cursor: 'pointer',
                    transition: 'background 0.12s, color 0.12s, border-color 0.12s',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div
            ref={recentListRef}
            style={{
              flex: '1 1 0',
              minHeight: 0,
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              scrollbarGutter: 'stable',
              display: 'flex',
              flexDirection: 'column',
              gap: 1,
            }}
          >
            {recentForTab.length === 0 ? (
              <div style={{ margin: 'auto', fontSize: 13, color: 'var(--text-muted)', padding: '20px 10px', textAlign: 'center' }}>
                {t.noteList.noNotes}
              </div>
            ) : (
              recentForTab.map(({ note, ts }, i) => {
                const parentFolder = note.folder_id ? folders.find(f => f.id === note.folder_id) : null;
                return (
                  <div key={note.id}>
                    {i > 0 && <div style={{ height: 1, background: 'var(--border)', margin: '1px 0' }} />}
                    <Tooltip
                      placement="right"
                      delay={400}
                      label={note.preview ? (
                        <span style={{
                          whiteSpace: 'normal', maxWidth: 250, textAlign: 'left',
                          fontWeight: 400, fontSize: 12, lineHeight: 1.5,
                          display: '-webkit-box', WebkitLineClamp: 5, WebkitBoxOrient: 'vertical',
                          overflow: 'hidden', wordBreak: 'break-word',
                        }}>
                          {note.preview.slice(0, 220)}
                        </span>
                      ) : ''}
                    >
                      <button
                        onClick={() => { onSelectNote(note.id); setShowRecent(false); }}
                        style={{
                          display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1,
                          padding: '4px 10px', background: 'transparent', color: 'var(--text-primary)',
                          border: 'none', borderRadius: 6, cursor: 'pointer', textAlign: 'left', width: '100%',
                        }}
                      >
                        <span style={{
                          fontSize: 11.5, fontWeight: 600, overflow: 'hidden',
                          textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%',
                        }}>
                          {note.title || t.noteList.unnamedNote}
                        </span>
                        <span style={{
                          fontSize: 10.5, color: 'var(--text-muted)',
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%',
                        }}>
                          {timeAgo(ts, language)}
                          {parentFolder ? ` · ${parentFolder.name}` : ''}
                        </span>
                      </button>
                    </Tooltip>
                  </div>
                );
              })
            )}
          </div>

          {clearConfirm ? (
            <div style={{ marginTop: 4, padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 8, background: 'var(--bg-hover)', borderRadius: 6, flexShrink: 0 }}>
              <span style={{ fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.5, textAlign: 'center' }}>
                {TRANSLATIONS[language].sidebar.clearTheRecentNotesHistory}
              </span>
              <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                <button
                  onClick={() => setClearConfirm(false)}
                  style={{
                    flex: 1, padding: '6px 10px', fontSize: 13,
                    background: 'transparent', color: 'var(--text-secondary)',
                    border: '1px solid var(--border)', borderRadius: 6, cursor: 'pointer',
                  }}
                >
                  {TRANSLATIONS[language].general.cancel}
                </button>
                <button
                  onClick={() => { onClearRecent?.(); setClearConfirm(false); setShowRecent(false); }}
                  style={{
                    flex: 1, padding: '6px 10px', fontSize: 13, fontWeight: 600,
                    background: 'transparent', color: 'var(--danger)',
                    border: '1px solid var(--danger)', borderRadius: 6, cursor: 'pointer',
                  }}
                >
                  {TRANSLATIONS[language].sidebar.clear}
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setClearConfirm(true)}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                marginTop: 4, padding: '8px', fontSize: 13.5, background: 'transparent',
                color: 'var(--text-muted)', border: 'none', borderRadius: 6, cursor: 'pointer',
                width: '100%', flexShrink: 0, transition: 'background 0.12s, color 0.12s',
              }}
            >
              <BrushCleaning size={14} />
              {t.sidebar.clearHistory}
            </button>
          )}
        </div>,
        document.body
      )}
    </>
  );
});

export default RecentNotesButton;
