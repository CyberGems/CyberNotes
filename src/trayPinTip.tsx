import { useCallback, useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { Check, ChevronUp, ExternalLink, Pin, X } from 'lucide-react';
import { TRANSLATIONS, resolveLanguage, type Language } from './languages';
import { TrayPinAnimation } from './components/TrayPinAnimation';
import './trayPinTip.css';

interface TrayPinTipState {
  theme: string;
  themeVars: Record<string, string>;
  colorScheme: 'dark' | 'light';
  lang: string;
  automatic: boolean;
}

interface TrayPinTipApi {
  getState: () => Promise<TrayPinTipState>;
  onState: (callback: (state: TrayPinTipState) => void) => () => void;
  ready: (height: number) => void;
  resize: (height: number) => void;
  dismiss: (dontShow: boolean) => Promise<boolean>;
  openSettings: (dontShow: boolean) => Promise<{ success: boolean; method: 'native' | 'uri' }>;
}

declare global {
  interface Window {
    trayPinTip?: TrayPinTipApi;
  }
}

const api = window.trayPinTip;
/** Transparent bleed around the card for its box-shadow (matches trayPinTip.css). */
const SHELL_PADDING = 10;

function applyAppearance(state: TrayPinTipState): void {
  const root = document.documentElement;
  root.dataset.theme = state.theme || 'cyber-dark';
  root.style.colorScheme = state.colorScheme === 'light' ? 'light' : 'dark';
  for (const [key, value] of Object.entries(state.themeVars || {})) {
    root.style.setProperty(key, value);
  }
  root.lang = resolveLanguage(state.lang);
}

function TrayPinTip({ state }: { state: TrayPinTipState }) {
  const language: Language = resolveLanguage(state.lang);
  const t = TRANSLATIONS[language].trayPin;
  const [dontShowAgain, setDontShowAgain] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const markDontShow = state.automatic && dontShowAgain;

  const handleClose = useCallback(() => {
    void api?.dismiss(markDontShow);
  }, [markDontShow]);

  const handleOpenSettings = useCallback(async () => {
    if (!api) return;
    setErrorMsg(null);
    try {
      const res = await api.openSettings(markDontShow);
      if (res && res.success === false) {
        setErrorMsg(t.couldNotOpenWindowsTrayIconSettings);
      }
    } catch (error) {
      console.error('Failed to open taskbar settings:', error);
      setErrorMsg(t.couldNotOpenWindowsTrayIconSettings);
    }
  }, [markDontShow, t]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleClose]);

  // Report the measured card height so the main process keeps the window
  // anchored above the tray without clipping or leaving empty space.
  useEffect(() => {
    const card = cardRef.current;
    if (!card || !api) return;
    let frame = 0;
    let reported = false;
    const report = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const height = Math.ceil(card.getBoundingClientRect().height) + SHELL_PADDING * 2;
        if (height <= 0) return;
        if (!reported) {
          reported = true;
          api.ready(height);
        } else {
          api.resize(height);
        }
      });
    };
    report();
    const observer = new ResizeObserver(report);
    observer.observe(card);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  const description = t.windowsMayPlaceNewTrayIconsBehindThe;
  const markerIndex = description.indexOf('(^)');
  const beforeMarker = markerIndex >= 0 ? description.slice(0, markerIndex) : description;
  const afterMarker = markerIndex >= 0 ? description.slice(markerIndex + 3) : '';
  const overflowLeadMatch = beforeMarker.match(/^(.*\s)(\S+\s+\S+\s*)$/s);
  const descriptionPrefix = overflowLeadMatch?.[1] ?? beforeMarker;
  const overflowLead = overflowLeadMatch?.[2]?.trimEnd() ?? '';

  return (
    <div className="tray-pin-shell">
      <div
        ref={cardRef}
        className="tray-pin-card"
        role="dialog"
        aria-modal="false"
        aria-label={t.keepVisibleInTheSystemTray}
      >
        <div className="tray-pin-head">
          <div className="tray-pin-title">
            <Pin size={15} aria-hidden="true" />
            <span>{t.keepVisibleInTheSystemTray}</span>
          </div>
          <button
            type="button"
            className="tray-pin-close"
            onClick={handleClose}
            aria-label={TRANSLATIONS[language].lockScreen.close}
          >
            <X size={14} />
          </button>
        </div>

        <div className="tray-pin-body">
          <div className="tray-pin-hero">
            <div className="tray-pin-hero-icon" aria-hidden="true">
              <Pin size={18} />
            </div>
            <p className="tray-pin-hero-text">
              {descriptionPrefix}
              <span className="tray-pin-hero-nowrap">
                {overflowLead}
                <span aria-hidden="true" className="tray-pin-caret">
                  <ChevronUp size={11} strokeWidth={2.5} />
                </span>
              </span>
              {afterMarker}
            </p>
          </div>

          <TrayPinAnimation />

          <ol className="tray-pin-steps">
            <li>
              <span className="tray-pin-step-num">1</span>
              <span>{t.openWindowsSettings}</span>
            </li>
            <li>
              <span className="tray-pin-step-num">2</span>
              <span>{t.findCyberNotesUnderTheNotificationAreaIconsAnd}</span>
            </li>
          </ol>

          {state.automatic && (
            <label className="tray-pin-check">
              <input
                type="checkbox"
                className="tray-pin-check-input"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
              />
              <span className="tray-pin-check-box" aria-hidden="true">
                <Check size={12} strokeWidth={3} />
              </span>
              <span className="tray-pin-check-label">{t.dontShowAgain}</span>
            </label>
          )}

          {errorMsg && <div className="tray-pin-error">{errorMsg}</div>}
        </div>

        <div className="modal-actions tray-pin-actions">
          <button type="button" className="modal-action-btn is-cancel" onClick={handleClose}>
            {t.gotIt}
            <kbd className="modal-key">Esc</kbd>
          </button>
          <button
            type="button"
            className="modal-action-btn is-save"
            onClick={() => { void handleOpenSettings(); }}
          >
            <span>{t.openWindowsSettings2}</span>
            <ExternalLink size={13} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

function Root() {
  const [state, setState] = useState<TrayPinTipState | null>(null);

  useEffect(() => {
    let active = true;
    const apply = (next: TrayPinTipState) => {
      if (!active || !next) return;
      applyAppearance(next);
      setState(next);
    };
    const unsubscribe = api?.onState?.(apply);
    api?.getState?.()
      .then((initial) => { if (initial) apply(initial); })
      .catch(() => { /* main sends the state again on load */ });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  if (!state) return null;
  return <TrayPinTip state={state} />;
}

ReactDOM.createRoot(document.getElementById('root')!).render(<Root />);
