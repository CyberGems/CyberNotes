import { useCallback, useState, useEffect } from 'react';
import { ChevronUp, Pin, X, ExternalLink, Check } from 'lucide-react';
import { Language, TRANSLATIONS } from '../languages';
import { KeyHint, useDialogFocusTrap } from './ModalActions';
import Tooltip from './Tooltip';
import { TrayPinAnimation } from './TrayPinAnimation';

interface Props {
  language: Language;
  onClose: () => void;
  isAutomatic?: boolean;
}

const TRAY_PIN_DISMISSED_KEY = 'cybernotes_tray_pin_reminder_dismissed';

export function isTrayPinReminderDismissed(): boolean {
  try {
    return localStorage.getItem(TRAY_PIN_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function dismissTrayPinReminder(): void {
  try {
    localStorage.setItem(TRAY_PIN_DISMISSED_KEY, 'true');
  } catch {
    // localStorage may be unavailable
  }
}

export default function TrayPinModal({ language, onClose, isAutomatic = false }: Props) {
  useDialogFocusTrap({ initialFocus: true });
  const [dontShowAgain, setDontShowAgain] = useState(isAutomatic);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleClose = useCallback(() => {
    if (isAutomatic && dontShowAgain) {
      dismissTrayPinReminder();
    }
    onClose();
  }, [isAutomatic, dontShowAgain, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleClose]);

  const handleOpenSettings = async () => {
    if (isAutomatic && dontShowAgain) {
      dismissTrayPinReminder();
    }
    setErrorMsg(null);
    try {
      const res = await window.cyberNotesAPI.openTaskbarSettings();
      if (res && res.success === false) {
        setErrorMsg(TRANSLATIONS[language].trayPin.couldNotOpenWindowsTrayIconSettings);
        return;
      }
      onClose();
    } catch (e) {
      console.error('Failed to open taskbar settings:', e);
      setErrorMsg(TRANSLATIONS[language].trayPin.couldNotOpenWindowsTrayIconSettings);
    }
  };

  const description = TRANSLATIONS[language].trayPin.windowsMayPlaceNewTrayIconsBehindThe;
  const markerIndex = description.indexOf('(^)');
  const beforeMarker = description.slice(0, markerIndex);
  const afterMarker = description.slice(markerIndex + 3);
  const overflowLeadMatch = beforeMarker.match(/^(.*\s)(\S+\s+\S+\s*)$/s);
  const descriptionPrefix = overflowLeadMatch?.[1] ?? beforeMarker;
  const overflowLead = overflowLeadMatch?.[2]?.trimEnd() ?? '';

  return (
    <div className="modal-overlay" onClick={handleClose}>
      <div
        className="modal tray-pin-modal"
        role="dialog"
        aria-modal="true"
        aria-label={TRANSLATIONS[language].trayPin.keepVisibleInTheSystemTray}
        onClick={e => e.stopPropagation()}
        style={{
          width: 470,
          maxWidth: '92vw',
          background: 'var(--bg-modal)',
          border: '1px solid color-mix(in srgb, var(--accent) 35%, var(--border))',
          borderRadius: 'var(--radius-lg, 12px)',
          boxShadow: 'var(--shadow-elevated, 0 20px 48px rgba(0, 0, 0, 0.55))',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px',
            borderBottom: '1px solid var(--border)',
            background: 'color-mix(in srgb, var(--bg-app) 75%, var(--bg-modal))',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, color: 'var(--text-primary)', fontWeight: 700, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            <Pin size={16} style={{ color: 'var(--accent)' }} />
            <span>{TRANSLATIONS[language].trayPin.keepVisibleInTheSystemTray}</span>
          </div>
          <Tooltip label={TRANSLATIONS[language].lockScreen.close} placement="bottom">
            <button
              type="button"
              className="settings-header-close"
              onClick={handleClose}
              aria-label={TRANSLATIONS[language].lockScreen.close}
            >
              <X size={15} />
            </button>
          </Tooltip>
        </div>

        {/* Body */}
        <div style={{ padding: '20px 22px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Hero description */}
          <div
            style={{
              display: 'flex',
              gap: 14,
              padding: '14px 16px',
              borderRadius: 'var(--radius-md, 8px)',
              background: 'color-mix(in srgb, var(--accent) 8%, var(--bg-surface))',
              border: '1px solid color-mix(in srgb, var(--accent) 22%, var(--border))',
              alignItems: 'flex-start',
            }}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: '8px',
                background: 'color-mix(in srgb, var(--accent) 18%, transparent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                color: 'var(--accent)',
              }}
            >
              <Pin size={20} />
            </div>
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, color: 'var(--text-primary)' }}>
              {descriptionPrefix}
              <span style={{ whiteSpace: 'nowrap' }}>
                {overflowLead}
                <span
                  aria-hidden="true"
                  style={{
                    display: 'inline-flex',
                    width: '1.2em',
                    height: '1.2em',
                    margin: '0 0.2em',
                    transform: 'translateY(-0.04em)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    verticalAlign: 'middle',
                    border: '1px solid color-mix(in srgb, var(--text-primary) 20%, transparent)',
                    borderRadius: 4,
                    background: 'rgba(255, 255, 255, 0.07)',
                    color: 'var(--text-primary)',
                    opacity: 0.75,
                    boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.08)',
                  }}
                >
                  <ChevronUp size={11} strokeWidth={2.5} />
                </span>
              </span>
              {afterMarker}
            </p>
          </div>

          <TrayPinAnimation />

          {/* Steps */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '10px 14px',
                borderRadius: 'var(--radius-md, 8px)',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border)',
              }}
            >
              <span
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  background: 'var(--primary-fill, var(--accent))',
                  color: 'var(--text-on-accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 11,
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                1
              </span>
              <span style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>
                {TRANSLATIONS[language].trayPin.openWindowsSettings}
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '10px 14px',
                borderRadius: 'var(--radius-md, 8px)',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border)',
              }}
            >
              <span
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  background: 'var(--primary-fill, var(--accent))',
                  color: 'var(--text-on-accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 11,
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                2
              </span>
              <span style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>
                {TRANSLATIONS[language].trayPin.findCyberNotesUnderTheNotificationAreaIconsAnd}
              </span>
            </div>
          </div>

          {/* Don't show again checkbox (only shown when triggered automatically).
              Styled after the suite pattern (CyberPaste/CyberSnap): visually
              hidden input stays focusable so keyboard users get a focus ring,
              the box is 16px with a 5px radius, and the label hover brightens. */}
          {isAutomatic && (
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
                userSelect: 'none',
                marginTop: 4,
              }}
              className="group"
            >
              <input
                type="checkbox"
                checked={dontShowAgain}
                onChange={e => setDontShowAgain(e.target.checked)}
                className="peer sr-only"
              />
              <div
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: 5,
                  border: `1.5px solid ${dontShowAgain ? 'var(--primary-fill, var(--accent))' : 'var(--border)'}`,
                  background: dontShowAgain ? 'var(--primary-fill, var(--accent))' : 'transparent',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'border-color 0.15s, background 0.15s',
                  flexShrink: 0,
                }}
                aria-hidden="true"
              >
                <Check
                  size={12}
                  strokeWidth={3}
                  style={{
                    color: 'var(--text-on-accent)',
                    opacity: dontShowAgain ? 1 : 0,
                    transform: dontShowAgain ? 'scale(1)' : 'scale(0.75)',
                    transition: 'opacity 0.15s, transform 0.15s',
                  }}
                />
              </div>
              <span
                style={{
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                  transition: 'color 0.15s',
                }}
                className="group-hover:!text-[var(--text-primary)] peer-focus-visible:underline"
              >
                {TRANSLATIONS[language].trayPin.dontShowAgain}
              </span>
            </label>
          )}

          {errorMsg && (
            <div
              style={{
                fontSize: 11.5,
                color: 'var(--danger)',
                padding: '8px 12px',
                borderRadius: '6px',
                background: 'var(--danger-dim)',
                border: '1px solid rgba(var(--danger-rgb, 239, 68, 68), 0.25)',
              }}
            >
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="modal-actions"
          style={{
            marginTop: 0,
            padding: '14px 20px',
            borderTop: '1px solid var(--border)',
            background: 'color-mix(in srgb, var(--bg-app) 55%, var(--bg-modal))',
          }}
        >
          <button
            type="button"
            className="modal-action-btn is-cancel"
            onClick={handleClose}
          >
            {TRANSLATIONS[language].trayPin.gotIt}
            <KeyHint>Esc</KeyHint>
          </button>
          <button
            type="button"
            className="modal-action-btn is-save"
            onClick={handleOpenSettings}
          >
            <span>{TRANSLATIONS[language].trayPin.openWindowsSettings2}</span>
            <ExternalLink size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}
