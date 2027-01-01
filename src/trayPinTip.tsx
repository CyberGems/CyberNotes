import { logError } from './utils/logging';
import { useCallback, useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { Check, ChevronUp, Settings, ThumbsUp, X } from 'lucide-react';
import { TRANSLATIONS, resolveLanguage, type Language } from './languages';
import BrandIcon from './components/BrandIcon';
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
/** Transparent bleed around the card for its box-shadow (matches the shell padding in trayPinTip.css). */
const SHELL_PADDING = 44;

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
      logError('Failed to open taskbar settings:', error);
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
        aria-labelledby="tray-pin-title"
      >
        <div className="tray-pin-head">
          <div className="tray-pin-title-wrap">
            <BrandIcon size={28} className="tray-pin-brand-icon" />
            <h1 id="tray-pin-title" className="tray-pin-title">
              {t.keepVisibleInTheSystemTray}
            </h1>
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

        <p className="tray-pin-body-text">
          {markerIndex >= 0 ? (
            <>
              {descriptionPrefix}
              <span className="tray-pin-nowrap">
                {overflowLead}
                <span aria-hidden="true" className="tray-pin-caret">
                  <ChevronUp size={11} strokeWidth={2.5} />
                </span>
              </span>
              {afterMarker}
            </>
          ) : (
            description
          )}
        </p>

        <TrayPinAnimation />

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

        <div className="modal-actions tray-pin-actions">
          <button
            type="button"
            className="modal-action-btn is-cancel"
            onClick={() => { void handleOpenSettings(); }}
          >
            <Settings size={12} strokeWidth={2.2} className="tray-pin-action-icon" aria-hidden="true" />
            {t.openWindowsSettings2}
          </button>
          <button type="button" className="modal-action-btn is-save" onClick={handleClose}>
            <ThumbsUp size={12} strokeWidth={2.2} className="tray-pin-action-icon" aria-hidden="true" />
            {t.gotIt}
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
