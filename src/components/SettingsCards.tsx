import { useCallback, useEffect, useMemo, useState } from 'react';
import type { UsageStats, AccessLogEvent } from '../types';
import { Language, TRANSLATIONS, fill, intlLocale } from '../languages';
import { FileText, Type, StickyNote, CalendarDays, Flame, KeyRound, BookOpen, X, Plus, Eye, RotateCcw, Trash2, Info } from 'lucide-react';
import Tooltip from './Tooltip';
import { useInputContextMenu } from '../hooks/useInputContextMenu';
import { SettingsHeading } from './SettingsPrimitives';

export function UsageTiles({ stats, language }: { stats: UsageStats; language: Language }) {
  const locale = intlLocale(language);
  const fmt = (n: number) => new Intl.NumberFormat(locale).format(n);
  const tiles = [
    {
      icon: <FileText size={14} />, value: fmt(stats.createdTotal),
      label: TRANSLATIONS[language].settings.notesCreatedTotal,
      tip: TRANSLATIONS[language].settings.notesCreatedSinceCountingStarted,
    },
    {
      icon: <Type size={14} />, value: fmt(stats.wordsWrittenTotal),
      label: TRANSLATIONS[language].settings.words,
      tip: TRANSLATIONS[language].settings.wordsWrittenSinceCountingStarted,
    },
    {
      icon: <StickyNote size={14} />, value: fmt(stats.stickiesTotal),
      label: TRANSLATIONS[language].settings.floating,
      tip: TRANSLATIONS[language].settings.floatingNotesCreated,
    },
    {
      icon: <CalendarDays size={14} />, value: fmt(stats.activeDays),
      label: TRANSLATIONS[language].settings.activeDays,
      tip: fill(TRANSLATIONS[language].settings.value1ActiveDaysValue2Opens, {
        value1: fmt(stats.activeDays), value2: fmt(stats.totalOpens),
      }),
    },
    {
      icon: <KeyRound size={14} />, value: fmt(stats.totalUnlocks),
      label: TRANSLATIONS[language].settings.unlocks,
      tip: TRANSLATIONS[language].settings.timesYouUnlockedTheApp,
    },
    {
      icon: <Flame size={14} />, value: fmt(stats.currentStreak),
      label: TRANSLATIONS[language].settings.streakDays,
      sub: fill(TRANSLATIONS[language].settings.bestValue1, { value1: fmt(stats.longestStreak) }),
      tip: TRANSLATIONS[language].settings.consecutiveDaysOpeningTheApp,
    },
  ];
  const firstOpen = stats.firstOpen ? new Date(`${stats.firstOpen}T12:00:00`) : null;
  const firstOpenText = firstOpen && !Number.isNaN(firstOpen.getTime())
    ? firstOpen.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';
  return (
    <div className="settings-usage-block">
      <div className="settings-usage-since">
        <span className="settings-usage-since-icon" aria-hidden="true"><CalendarDays size={18} /></span>
        <div className="settings-usage-since-copy">
          <span className="settings-usage-since-label">
            {TRANSLATIONS[language].settings.inUseSince}
            <Tooltip
              label={TRANSLATIONS[language].settings.inUseSinceTooltip}
              placement="top"
              wrap
              maxWidth={260}
            >
              <button
                type="button"
                className="settings-info-button"
                aria-label={TRANSLATIONS[language].settings.inUseSinceTooltip}
              >
                <Info size={12} />
              </button>
            </Tooltip>
          </span>
          <span className="settings-usage-since-date">{firstOpenText}</span>
          <span className="settings-usage-since-detail">
            {fill(TRANSLATIONS[language].settings.value1Opens, { value1: fmt(stats.totalOpens) })}
          </span>
        </div>
      </div>
      <div className="settings-usage-grid">
        {tiles.map((tile) => (
          <Tooltip key={tile.label} placement="top" label={tile.tip}>
            <div
              className="settings-usage-tile"
              tabIndex={0}
              role="group"
              aria-label={`${tile.label}: ${tile.value}. ${tile.tip}`}
            >
              <span className="settings-usage-tile-icon" aria-hidden="true">{tile.icon}</span>
              <span className="settings-usage-tile-value">{tile.value}</span>
              <span className="settings-micro settings-usage-tile-label">{tile.label}</span>
              {tile.sub && <span className="settings-micro settings-usage-tile-sub">{tile.sub}</span>}
            </div>
          </Tooltip>
        ))}
      </div>
    </div>
  );
}

/** Gestor del diccionario personal del corrector (palabras agregadas). */
export function DictionaryWordsManager({ language }: { language: Language }) {
  const [words, setWords] = useState<string[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState('');
  const [newWord, setNewWord] = useState('');
  const inputMenu = useInputContextMenu(language);

  const load = useCallback(() => {
    window.cyberNotesAPI
      ?.listDictionaryWords?.()
      .then((res) => {
        if (res?.ok) {
          setWords([...(res.words || [])].sort((a, b) => a.localeCompare(b)));
          setLoadError(false);
        } else {
          setLoadError(true);
        }
      })
      .catch(() => setLoadError(true));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!words) return [];
    const q = query.trim().toLowerCase();
    if (!q) return words;
    return words.filter((w) => w.toLowerCase().includes(q));
  }, [words, query]);

  const handleRemove = useCallback((word: string) => {
    window.cyberNotesAPI
      ?.removeDictionaryWord?.(word)
      .then((res) => {
        if (res?.ok) setWords((prev) => (prev ? prev.filter((w) => w !== word) : prev));
      })
      .catch(() => {});
  }, []);

  const handleAdd = useCallback(() => {
    const clean = newWord.trim().slice(0, 100);
    if (!clean) return;
    window.cyberNotesAPI
      ?.addToDictionary?.(clean)
      .then(() => {
        setNewWord('');
        load();
      })
      .catch(() => {});
  }, [newWord, load]);

  if (!window.cyberNotesAPI?.listDictionaryWords) return null;

  const count = words?.length ?? 0;

  return (
    <div className="settings-card">
      <SettingsHeading icon={<BookOpen />}>
        {TRANSLATIONS[language].editor.spellChecker}
      </SettingsHeading>
      <p className="settings-card-desc">
        {TRANSLATIONS[language].editor.spellCheckerDescription}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span className="settings-row-help">
          {TRANSLATIONS[language].settings.wordsYouAddedViaAddToDictionaryThe}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onContextMenu={inputMenu.onContextMenu}
            placeholder={TRANSLATIONS[language].settings.searchWords}
            aria-label={TRANSLATIONS[language].settings.searchWords2}
            style={{ flex: 1, fontSize: 12, background: 'var(--bg-app)' }}
          />
          <span className="settings-note" style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
            {fill(TRANSLATIONS[language].settings.countWords, { count: count })}
          </span>
        </div>
        <div style={{
          display: 'flex', flexDirection: 'column', gap: 2,
          maxHeight: 180, overflowY: 'auto',
          background: 'var(--bg-app)',
          border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
          padding: words && words.length > 0 ? 4 : 0,
        }}>
          {words === null && !loadError && (
            <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
              {TRANSLATIONS[language].editor.loading}
            </div>
          )}
          {loadError && (
            <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--danger)', textAlign: 'center' }}>
              {TRANSLATIONS[language].settings.couldNotReadTheDictionary}
            </div>
          )}
          {words !== null && count === 0 && !loadError && (
            <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
              {TRANSLATIONS[language].settings.noWordsAddedYet}
            </div>
          )}
          {filtered.map((word) => (
            <div
              key={word}
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '5px 6px 5px 10px', fontSize: 12,
                borderRadius: 4, color: 'var(--text-primary)',
              }}
            >
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {word}
              </span>
              <Tooltip
                placement="left"
                label={fill(TRANSLATIONS[language].settings.removeWordFromDictionary, { word: word })}
              >
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => handleRemove(word)}
                  aria-label={fill(TRANSLATIONS[language].settings.removeWordFromDictionary2, { word: word })}
                  style={{ padding: 4, color: 'var(--text-muted)' }}
                >
                  <X size={13} />
                </button>
              </Tooltip>
            </div>
          ))}
          {words !== null && count > 0 && filtered.length === 0 && (
            <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
              {TRANSLATIONS[language].settings.noResults}
            </div>
          )}
        </div>
        <div className="settings-row-actions" style={{ display: 'flex', gap: 8 }}>
          <input
            className="input"
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
            onContextMenu={inputMenu.onContextMenu}
            onKeyDown={(e) => { if (e.key === 'Enter') handleAdd(); }}
            placeholder={TRANSLATIONS[language].settings.newWord}
            aria-label={TRANSLATIONS[language].settings.newWord2}
            maxLength={100}
            style={{ flex: 1, fontSize: 12, background: 'var(--bg-app)' }}
          />
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleAdd}
            disabled={!newWord.trim()}
            style={{ gap: 4, fontSize: 12, padding: '6px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
          >
            <Plus size={14} />
            {TRANSLATIONS[language].settings.add}
          </button>
        </div>
      </div>
      {inputMenu.menu}
    </div>
  );
}

/** Registro de accesos: últimos desbloqueos, intentos y cambios de clave. */
export function AccessLogCard({ language }: { language: Language }) {
  const [events, setEvents] = useState<AccessLogEvent[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [logEnabled, setLogEnabled] = useState(true);

  const load = useCallback(() => {
    window.cyberNotesAPI
      ?.listAccessLog?.()
      .then((res) => {
        if (res?.ok) {
          setEvents(res.events || []);
          setLoadError(false);
        } else {
          setLoadError(true);
        }
      })
      .catch(() => setLoadError(true));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    window.cyberNotesAPI
      ?.getSetting?.('access_log_enabled')
      .then((v) => setLogEnabled(v !== 'false'))
      .catch(() => {});
  }, []);

  const handleToggleLog = useCallback(() => {
    const next = !logEnabled;
    setLogEnabled(next);
    void window.cyberNotesAPI
      ?.setSetting?.('access_log_enabled', next ? 'true' : 'false')
      .catch(() => {});
  }, [logEnabled]);

  const handleClear = useCallback(() => {
    window.cyberNotesAPI
      ?.clearAccessLog?.()
      .then((res) => {
        if (res?.ok) {
          setEvents([]);
          setLoadError(false);
        }
      })
      .catch(() => {});
  }, []);

  if (!window.cyberNotesAPI?.listAccessLog) return null;

  const labelOf = (event: string, detail: string): string => {
    const isPin = detail === 'pin';
    switch (event) {
      case 'unlock_ok':
        return TRANSLATIONS[language].settings.unlocked;
      case 'unlock_fail':
        return TRANSLATIONS[language].settings.failedAttempt;
      case 'auto_lock':
        return TRANSLATIONS[language].settings.autoLock;
      case 'password_changed':
        return isPin
          ? (TRANSLATIONS[language].settings.pINUpdated)
          : (TRANSLATIONS[language].settings.passwordUpdated);
      case 'password_removed':
        return TRANSLATIONS[language].settings.protectionRemoved;
      default:
        return event;
    }
  };

  const dotOf = (event: string): string => {
    switch (event) {
      case 'unlock_ok':
        return 'var(--success)';
      case 'unlock_fail':
        return 'var(--danger)';
      case 'auto_lock':
        return 'var(--warning, #f59e0b)';
      default:
        return 'var(--accent-light)';
    }
  };

  const formatWhen = (iso: string): string => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(intlLocale(language), {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    });
  };

  const count = events?.length ?? 0;

  return (
    <div className="settings-card">
      <SettingsHeading icon={<Eye />}>
        {TRANSLATIONS[language].settings.accessLog}
      </SettingsHeading>
      <p className="settings-card-desc">
        {TRANSLATIONS[language].settings.recentUnlocksFailedAttemptsAutoLocksAndCredential}
      </p>
      <button
        type="button"
        role="switch"
        aria-checked={logEnabled}
        onClick={handleToggleLog}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%',
          padding: '6px 2px', marginBottom: 8, fontSize: 12, fontWeight: 600,
          background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left',
          color: 'var(--text-primary)',
        }}
      >
        <span>{TRANSLATIONS[language].settings.recordAccess}</span>
        <span className={`custom-switch ${logEnabled ? 'active' : ''}`} aria-hidden="true" />
      </button>
      {!logEnabled && (
        <div style={{ fontSize: 11, color: 'var(--warning, #f59e0b)', lineHeight: 1.5, margin: '-4px 0 0' }}>
          {TRANSLATIONS[language].settings.logPausedNewEventsAreNotRecorded}
        </div>
      )}
      <div style={{
        display: 'flex', flexDirection: 'column', gap: 2,
        maxHeight: 180, overflowY: 'auto',
        background: 'var(--bg-app)',
        border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
        padding: events && events.length > 0 ? 4 : 0,
        opacity: logEnabled ? 1 : 0.45,
      }}>
        {events === null && !loadError && (
          <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
            {TRANSLATIONS[language].editor.loading}
          </div>
        )}
        {loadError && (
          <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--danger)', textAlign: 'center' }}>
            {TRANSLATIONS[language].settings.couldNotReadTheLog}
          </div>
        )}
        {events !== null && count === 0 && !loadError && (
          <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
            {TRANSLATIONS[language].settings.noEventsYet}
          </div>
        )}
        {(events || []).map((entry) => (
          <div
            key={entry.id}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '5px 6px 5px 10px', fontSize: 12,
              borderRadius: 4, color: 'var(--text-primary)',
            }}
          >
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: dotOf(entry.event), flexShrink: 0 }} />
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {labelOf(entry.event, entry.detail)}
            </span>
            <span className="settings-micro" style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
              {formatWhen(entry.created_at)}
            </span>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
        <span className="settings-note" style={{ flex: 1, fontVariantNumeric: 'tabular-nums' }}>
          {fill(TRANSLATIONS[language].settings.countEvents, { count: count })}
        </span>
        <Tooltip label={TRANSLATIONS[language].settings.reload} placement="top">
          <button
            type="button"
            className="btn-icon"
            onClick={load}
            aria-label={TRANSLATIONS[language].settings.reload}
            style={{ padding: 6 }}
          >
            <RotateCcw size={13} />
          </button>
        </Tooltip>
        <Tooltip label={TRANSLATIONS[language].settings.clearLog} placement="top">
          <button
            type="button"
            className="btn-icon"
            onClick={handleClear}
            disabled={count === 0}
            aria-label={TRANSLATIONS[language].settings.clearLog}
            style={{ padding: 6, opacity: count === 0 ? 0.4 : 1 }}
          >
            <Trash2 size={13} />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
