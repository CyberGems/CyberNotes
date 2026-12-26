import { Bell, Clock3, Droplets, Keyboard, MapPin, Monitor, Settings, Sparkles, Volume2 } from 'lucide-react';
import { TRANSLATIONS, fill, intlLocale, type Language } from '../languages';
import { LOCK_KEY_IDS, TOAST_ANCHOR_GRID, TOAST_OPACITY_MAX, TOAST_OPACITY_MIN, parseToastDurationMs, parseToastMonitor, parseToastOpacity, type LockToastSettings, type ToastAnchor } from '../../shared/toast';
import { playSynthSound } from '../utils/audio';
import CustomSelect from './CustomSelect';
import Tooltip from './Tooltip';
import { SettingsHeading, SettingsOptionCopy, SettingsSliderRow, SettingsSwitchRow } from './SettingsPrimitives';
import { SettingsSearchGroup } from './SettingsSearch';

/** Inactivity steps for the Caps Lock auto-unlock, from 5 s to 24 h. */
const CAPS_LOCK_STEPS: readonly number[] = [5, 10, 15, 30, 45, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400];
/** Relative units read the same in every language. */
const CAPS_LOCK_LABELS: readonly string[] = ['5s', '10s', '15s', '30s', '45s', '1m', '2m', '5m', '10m', '15m', '30m', '1h', '2h', '3h', '6h', '12h', '24h'];
const CAPS_LOCK_DEFAULT_INDEX = 6;

export interface SettingsLockKeysTabProps {
  language: Language;
  highlightedSetting: string | null;
  autoUnlockCapsLock: boolean;
  onAutoUnlockCapsLockChange: (v: boolean) => void;
  autoUnlockCapsLockTimeout: number;
  onAutoUnlockCapsLockTimeoutChange: (v: number) => void;
  lockToast: LockToastSettings;
  onLockToastChange?: (patch: Partial<LockToastSettings>) => void;
  anchorTargetLabel: string | null;
  refreshAnchorTarget: () => void | Promise<void>;
  onSetToastAnchor: (anchor: ToastAnchor) => void | Promise<void>;
  effectiveToastAnchor: ToastAnchor;
  capsLockSoundEnabled: boolean;
  onCapsLockSoundEnabledChange?: (v: boolean) => void;
  capsLockSound: string;
  onCapsLockSoundChange: (v: string) => void;
  capsLockSoundScope: string;
  onCapsLockSoundScopeChange: (v: string) => void;
}

/** Lock keys tab: Caps Lock auto-unlock, notified keys, toast and shared sound. */
export function SettingsLockKeysTab({
  language, highlightedSetting,
  autoUnlockCapsLock, onAutoUnlockCapsLockChange, autoUnlockCapsLockTimeout, onAutoUnlockCapsLockTimeoutChange,
  lockToast, onLockToastChange, anchorTargetLabel, refreshAnchorTarget, onSetToastAnchor, effectiveToastAnchor,
  capsLockSoundEnabled, onCapsLockSoundEnabledChange, capsLockSound, onCapsLockSoundChange,
  capsLockSoundScope, onCapsLockSoundScopeChange,
}: SettingsLockKeysTabProps) {
  // A legacy "off" preset is treated as the default preset with sound muted.
  const soundPreset = capsLockSound === 'off' ? 'cyber-beep' : (capsLockSound || 'cyber-beep');
  const capsLockStepIndex = CAPS_LOCK_STEPS.indexOf(autoUnlockCapsLockTimeout);
  const capsLockSliderIndex = capsLockStepIndex !== -1 ? capsLockStepIndex : CAPS_LOCK_DEFAULT_INDEX;
  const capsLockTimeoutLabel = CAPS_LOCK_LABELS[capsLockSliderIndex];
  return (
    <>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {/* Card: auto-unlock Caps Lock */}
          <div
            className={`settings-card settings-lock-keys-card${highlightedSetting === 'auto-unlock-caps-lock' ? ' settings-target-highlight' : ''}`}
            data-setting-id="auto-unlock-caps-lock"
          >
            <SettingsHeading icon={<Keyboard />}>
              {TRANSLATIONS[language].settings.lockKeysAutoUnlockTitle}
            </SettingsHeading>
            <p className="settings-card-desc">
              {TRANSLATIONS[language].settings.lockKeysAutoUnlockDescription}
            </p>
            <div className="settings-option-stack">
              <SettingsSwitchRow
                icon={<Keyboard />}
                name={TRANSLATIONS[language].settings.autoUnlockCapsLockOnInactivity}
                help={TRANSLATIONS[language].settings.physicallyTurnsOffCapsLockAfterAConfigurable}
                checked={autoUnlockCapsLock}
                onToggle={(next) => onAutoUnlockCapsLockChange(next)}
                className="settings-option-row"
                style={{ cursor: 'pointer' }}
              />

              {autoUnlockCapsLock && (
                <SettingsSliderRow
                  icon={<Clock3 />}
                  label={TRANSLATIONS[language].settings.inactivityTimeout}
                  valueText={capsLockTimeoutLabel}
                  value={capsLockSliderIndex}
                  min={0}
                  max={CAPS_LOCK_STEPS.length - 1}
                  step={1}
                  onChange={(index) => onAutoUnlockCapsLockTimeoutChange(CAPS_LOCK_STEPS[index])}
                  ariaLabel={TRANSLATIONS[language].settings.inactivityTimeout}
                  className="settings-option-row"
                />
              )}
            </div>
          </div>

          {/* Card: notified keys (shared by the toast and the sound) */}
          <div
            className={`settings-card settings-lock-keys-card${highlightedSetting === 'lock-keys-keys' ? ' settings-target-highlight' : ''}`}
            data-setting-id="lock-keys-keys"
          >
            <SettingsHeading icon={<Keyboard />}>
              {TRANSLATIONS[language].settings.lockToastKeys}
            </SettingsHeading>
            <p className="settings-card-desc">
              {TRANSLATIONS[language].settings.lockToastKeysDescription}
            </p>
            <div className="settings-option-stack">
              <div className="settings-option-row">
                <SettingsOptionCopy icon={<Keyboard />}>
                  <span className="settings-row-help">
                    {TRANSLATIONS[language].settings.lockToastKeysDesc}
                  </span>
                </SettingsOptionCopy>
                <div
                  className="settings-lock-key-group"
                  role="group"
                  aria-label={TRANSLATIONS[language].settings.lockToastKeys}
                >
                  {LOCK_KEY_IDS.map(key => {
                    const keyLabel = key === 'caps'
                      ? TRANSLATIONS[language].settings.lockToastKeyCaps
                      : key === 'num'
                        ? TRANSLATIONS[language].settings.lockToastKeyNum
                        : key === 'scroll'
                          ? TRANSLATIONS[language].settings.lockToastKeyScroll
                          : TRANSLATIONS[language].settings.lockToastKeyInsert;
                    const active = lockToast.keys.includes(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        className={`settings-lock-key-toggle${active ? ' is-active' : ''}`}
                        aria-pressed={active}
                        onClick={() => {
                          const next = active
                            ? lockToast.keys.filter(item => item !== key)
                            : [...lockToast.keys, key];
                          onLockToastChange?.({ keys: LOCK_KEY_IDS.filter(item => next.includes(item)) });
                        }}
                      >
                        {keyLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Card: on-screen toast */}
          <div
            className={`settings-card settings-lock-toast-card${highlightedSetting === 'caps-lock-toast' ? ' settings-target-highlight' : ''}`}
            data-setting-id="caps-lock-toast"
          >
            <SettingsHeading icon={<Bell />}>
              {TRANSLATIONS[language].settings.lockToastTitle}
            </SettingsHeading>
            <p className="settings-card-desc">
              {TRANSLATIONS[language].settings.lockToastDescription}
            </p>
            <div className="settings-option-stack">
              <SettingsSwitchRow
                icon={<Bell />}
                name={TRANSLATIONS[language].settings.lockToastEnabled}
                help={TRANSLATIONS[language].settings.lockToastEnabledDesc}
                checked={lockToast.enabled}
                onToggle={(next) => onLockToastChange?.({ enabled: next })}
                className="settings-option-row"
                style={{ cursor: 'pointer' }}
              />

              {lockToast.enabled && (
                <>
                  <div className="settings-option-row">
                    <SettingsOptionCopy icon={<MapPin />}>
                      <span className="settings-row-name">
                        {TRANSLATIONS[language].settings.lockToastPosition}
                      </span>
                      <span className="settings-row-help">
                        {TRANSLATIONS[language].settings.lockToastPositionDesc}
                      </span>
                      {anchorTargetLabel && (
                        <span className="settings-anchor-target" style={{ fontSize: 11, color: 'var(--accent-light)' }}>
                          {fill(TRANSLATIONS[language].settings.lockToastPositionTarget, { monitor: anchorTargetLabel })}
                        </span>
                      )}
                    </SettingsOptionCopy>
                    <div
                      className="settings-anchor-grid"
                      role="group"
                      aria-label={TRANSLATIONS[language].settings.lockToastPosition}
                      onPointerEnter={() => { void refreshAnchorTarget(); }}
                    >
                      {TOAST_ANCHOR_GRID.map((anchor, index) => {
                        if (!anchor) {
                          return <span key={`center-${index}`} className="settings-anchor-dot" aria-hidden="true" />;
                        }
                        const anchorLabels: Record<ToastAnchor, string> = {
                          'top-left': TRANSLATIONS[language].settings.lockToastAnchorTopLeft,
                          'top-center': TRANSLATIONS[language].settings.lockToastAnchorTopCenter,
                          'top-right': TRANSLATIONS[language].settings.lockToastAnchorTopRight,
                          'center-left': TRANSLATIONS[language].settings.lockToastAnchorCenterLeft,
                          'center-right': TRANSLATIONS[language].settings.lockToastAnchorCenterRight,
                          'bottom-left': TRANSLATIONS[language].settings.lockToastAnchorBottomLeft,
                          'bottom-center': TRANSLATIONS[language].settings.lockToastAnchorBottomCenter,
                          'bottom-right': TRANSLATIONS[language].settings.lockToastAnchorBottomRight,
                        };
                        const active = effectiveToastAnchor === anchor;
                        return (
                          <button
                            key={anchor}
                            type="button"
                            className={`settings-anchor-cell${active ? ' is-active' : ''}`}
                            aria-pressed={active}
                            aria-label={anchorLabels[anchor]}
                            onClick={() => { void onSetToastAnchor(anchor); }}
                          >
                            <span className="settings-anchor-pin" aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="settings-option-row">
                    <SettingsOptionCopy icon={<Monitor />}>
                      <span className="settings-row-name">
                        {TRANSLATIONS[language].settings.lockToastMonitor}
                      </span>
                    </SettingsOptionCopy>
                    <CustomSelect
                      value={lockToast.monitor}
                      onChange={(val) => onLockToastChange?.({ monitor: parseToastMonitor(val) })}
                      options={[
                        { value: 'cursor', label: TRANSLATIONS[language].settings.lockToastMonitorCursor },
                        { value: 'primary', label: TRANSLATIONS[language].settings.lockToastMonitorPrimary },
                      ]}
                      ariaLabel={TRANSLATIONS[language].settings.lockToastMonitor}
                      shellStyle={{ width: '100%', maxWidth: 320 }}
                    />
                  </div>

                  <div className="settings-option-row">
                    <SettingsOptionCopy icon={<Clock3 />}>
                      <span className="settings-row-name">
                        {TRANSLATIONS[language].settings.lockToastDuration}
                      </span>
                    </SettingsOptionCopy>
                    <CustomSelect
                      value={lockToast.durationMs}
                      onChange={(val) => onLockToastChange?.({ durationMs: parseToastDurationMs(val) })}
                      options={[
                        ...[1500, 2500, 4000, 6000].map(ms => ({
                          value: ms,
                          label: `${new Intl.NumberFormat(intlLocale(language), { maximumFractionDigits: 1 }).format(ms / 1000)} s`,
                        })),
                        { value: 0, label: TRANSLATIONS[language].settings.lockToastDurationPersistent },
                      ]}
                      ariaLabel={TRANSLATIONS[language].settings.lockToastDuration}
                      shellStyle={{ width: '100%', maxWidth: 320 }}
                    />
                  </div>

                  <SettingsSliderRow
                    icon={<Droplets />}
                    label={TRANSLATIONS[language].settings.lockToastOpacity}
                    valueText={`${lockToast.opacity}%`}
                    value={lockToast.opacity}
                    min={TOAST_OPACITY_MIN}
                    max={TOAST_OPACITY_MAX}
                    step={5}
                    onChange={(opacity) => onLockToastChange?.({ opacity: parseToastOpacity(opacity) })}
                    ariaLabel={TRANSLATIONS[language].settings.lockToastOpacity}
                    className="settings-option-row"
                  />

                  <SettingsSwitchRow
                    icon={<Settings />}
                    name={TRANSLATIONS[language].settings.lockToastShowSettingsButton}
                    help={TRANSLATIONS[language].settings.lockToastShowSettingsButtonDesc}
                    checked={lockToast.showSettingsButton}
                    onToggle={(next) => onLockToastChange?.({ showSettingsButton: next })}
                    className="settings-option-row"
                    style={{ cursor: 'pointer' }}
                  />

                  <SettingsSwitchRow
                    icon={<Sparkles />}
                    name={TRANSLATIONS[language].settings.lockToastAnimations}
                    help={TRANSLATIONS[language].settings.lockToastAnimationsDesc}
                    checked={lockToast.animations}
                    onToggle={(next) => onLockToastChange?.({ animations: next })}
                    className="settings-option-row"
                    style={{ cursor: 'pointer' }}
                  />

                  <SettingsSwitchRow
                    icon={<Monitor />}
                    name={TRANSLATIONS[language].settings.lockToastHideFullscreen}
                    help={TRANSLATIONS[language].settings.lockToastHideFullscreenDesc}
                    checked={lockToast.hideFullscreen}
                    onToggle={(next) => onLockToastChange?.({ hideFullscreen: next })}
                    className="settings-option-row"
                    style={{ cursor: 'pointer' }}
                  />
                </>
              )}

              <div className="settings-lock-toast-preview-row">
                <button
                  type="button"
                  className="btn btn-ghost settings-lock-toast-preview"
                  onClick={() => {
                    void window.cyberNotesAPI.previewLockKeyToast?.();
                  }}
                >
                  <Bell size={14} aria-hidden="true" />
                  {TRANSLATIONS[language].settings.lockToastPreview}
                </button>
              </div>
            </div>
          </div>

          {/* Card: shared sound for auto-unlock and notifications */}
          <div
            className={`settings-card settings-lock-keys-card${highlightedSetting === 'lock-keys-sound' ? ' settings-target-highlight' : ''}`}
            data-setting-id="lock-keys-sound"
          >
            <SettingsHeading icon={<Volume2 />}>
              {TRANSLATIONS[language].settings.lockKeysSoundTitle}
            </SettingsHeading>
            <p className="settings-card-desc">
              {TRANSLATIONS[language].settings.lockKeysSoundDescription}
            </p>
            <div className="settings-option-stack">
              <SettingsSwitchRow
                icon={<Volume2 />}
                name={TRANSLATIONS[language].settings.lockKeysSoundEnabled}
                help={TRANSLATIONS[language].settings.lockKeysSoundEnabledDesc}
                checked={capsLockSoundEnabled}
                onToggle={(next) => {
                  onCapsLockSoundEnabledChange?.(next);
                  // Confirmation sound so turning the switch on is audible right away.
                  if (next) playSynthSound(soundPreset);
                }}
                style={{ cursor: 'pointer' }}
              />
              {capsLockSoundEnabled && (
                <>
                  <div className="settings-option-row">
                    <SettingsOptionCopy icon={<Volume2 />}>
                      <span className="settings-row-help">
                        {TRANSLATIONS[language].settings.lockKeysSoundDesc}
                      </span>
                    </SettingsOptionCopy>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <CustomSelect
                        value={soundPreset}
                        onChange={(val) => onCapsLockSoundChange(val)}
                        options={[
                          { value: 'mechanical-click', label: TRANSLATIONS[language].settings.soundPresets.click },
                          { value: 'cyber-beep', label: TRANSLATIONS[language].settings.soundPresets.beep },
                          { value: 'digital-chime', label: TRANSLATIONS[language].settings.soundPresets.chime },
                          { value: 'glitch-blip', label: TRANSLATIONS[language].settings.soundPresets.glitch },
                        ]}
                        ariaLabel={TRANSLATIONS[language].settings.capsLockSound}
                        shellStyle={{ flex: '1 1 auto', minWidth: 0 }}
                      />
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => playSynthSound(soundPreset)}
                        style={{ gap: 4, fontSize: 12, padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)', flexShrink: 0 }}
                      >
                        <Volume2 size={14} />
                        {TRANSLATIONS[language].settings.soundPreview}
                      </button>
                    </div>
                  </div>
                  <div className="settings-option-row">
                    <SettingsOptionCopy icon={<Volume2 />}>
                      <span className="settings-row-name">
                        {TRANSLATIONS[language].settings.soundScope}
                      </span>
                    </SettingsOptionCopy>
                    <CustomSelect
                      value={capsLockSoundScope}
                      onChange={(val) => onCapsLockSoundScopeChange(val)}
                      options={[
                        { value: 'app', label: TRANSLATIONS[language].settings.scopeApp },
                        { value: 'global', label: TRANSLATIONS[language].settings.scopeGlobal },
                      ]}
                      ariaLabel={TRANSLATIONS[language].settings.soundScope}
                      shellStyle={{ width: '100%', maxWidth: 320 }}
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
    </>
  );
}
// Lets SettingsSearch expand this tab and index each of its cards.
SettingsLockKeysTab.settingsCards = true;
