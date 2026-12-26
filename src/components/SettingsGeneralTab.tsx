import { Archive, BrushCleaning, Check, Download, Keyboard, Languages, Minus, Pin, Power, RotateCcw, Rows3, Save, ShieldCheck, Sparkles, SlidersHorizontal, Type } from 'lucide-react';
import { LANGUAGE_OPTIONS, TRANSLATIONS, type Language } from '../languages';
import type { HotkeyCapture } from '../hooks/useHotkeyCapture';
import { DEFAULT_TOGGLE_HOTKEY } from '../hooks/useHotkeyCapture';
import type { InputContextMenu } from '../hooks/useInputContextMenu';
import CustomSelect from './CustomSelect';
import Tooltip from './Tooltip';
import { SettingsHeading, SettingsOptionCopy, SettingsSwitchRow } from './SettingsPrimitives';
import { SettingsSearchGroup, SettingsSearchItem } from './SettingsSearch';
import { DictionaryWordsManager } from './SettingsCards';

export interface SettingsGeneralTabProps {
  language: Language;
  displayName?: string | null;
  onDisplayNameChange?: (name: string) => void | Promise<void>;
  onLanguageChange: (lang: Language) => void;
  inputMenu: InputContextMenu;
  closeToTray: boolean;
  handleToggleTray: (val: boolean) => void;
  minimizeToTray: boolean;
  handleToggleMinimizeToTray: (val: boolean) => void;
  showSuitePromo: boolean;
  handleToggleSuitePromo: (val: boolean) => void;
  onOpenTrayPin?: () => void;
  autoStart: boolean;
  handleToggleAutoStart: (val: boolean) => void;
  updateNotifications: boolean | null;
  changeUpdateNotifications: (value: boolean) => void;
  dismissedConfirmationCount: number;
  handleRestoreDismissedConfirmations: () => void;
  restoreNoticesFeedback: boolean;
  mainHotkey: HotkeyCapture;
  toggleHotkey: string;
  rememberLastNote: boolean;
  onRememberLastNoteChange: (v: boolean) => void;
  autosaveEnabled: boolean;
  onAutosaveEnabledChange: (v: boolean) => void;
  onOpenShortcuts?: () => void;
}

/** General tab: language, greeting, tray and startup, updates, session and shortcuts. */
export function SettingsGeneralTab({
  language, displayName, onDisplayNameChange, onLanguageChange, inputMenu,
  closeToTray, handleToggleTray, minimizeToTray, handleToggleMinimizeToTray,
  showSuitePromo, handleToggleSuitePromo, onOpenTrayPin, autoStart, handleToggleAutoStart,
  updateNotifications, changeUpdateNotifications,
  dismissedConfirmationCount, handleRestoreDismissedConfirmations, restoreNoticesFeedback,
  mainHotkey, toggleHotkey,
  rememberLastNote, onRememberLastNoteChange, autosaveEnabled, onAutosaveEnabledChange,
  onOpenShortcuts,
}: SettingsGeneralTabProps) {
  const updateCopy = TRANSLATIONS[language].about;
  return (
    <>
      <div className="settings-card settings-general-card">
          <SettingsHeading icon={<SlidersHorizontal />}>
            {TRANSLATIONS[language].settings.groupLanguageName}
          </SettingsHeading>
          <div className="settings-general-stack" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {/* Language Selector Dropdown */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              gap: 12
            }}>
              <SettingsOptionCopy icon={<Languages />}>
                <span className="settings-row-name">
                  {TRANSLATIONS[language].settings.languageSelect}
                </span>
                <span className="settings-row-help">
                  {TRANSLATIONS[language].settings.selectYourPreferredLanguageForTheApplicationUI}
                </span>
              </SettingsOptionCopy>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, position: 'relative' }}>
                <CustomSelect
                  value={language}
                  onChange={(val) => onLanguageChange(val as Language)}
                  options={[...LANGUAGE_OPTIONS]}
                  ariaLabel={TRANSLATIONS[language].settings.languageSelect}
                  shellStyle={{ width: 130 }}
                />
              </div>
            </div>

            {/* Welcome name */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              gap: 16,
            }}>
              <SettingsOptionCopy icon={<Type />}>
                <span className="settings-row-name">
                  {TRANSLATIONS[language].settings.greetingName}
                </span>
                <span className="settings-row-help">
                  {TRANSLATIONS[language].settings.usedToPersonalizeCyberNotesGreetings}
                </span>
              </SettingsOptionCopy>
              <div style={{ flex: '0 0 auto', alignSelf: 'stretch', display: 'flex', alignItems: 'center', justifyContent: 'flex-start' }}>
              <input
                className="input"
                value={displayName || ''}
                onChange={event => { void onDisplayNameChange?.(event.target.value); }}
                onContextMenu={inputMenu.onContextMenu}
                placeholder={TRANSLATIONS[language].settings.yourName}
                aria-label={TRANSLATIONS[language].settings.greetingName}
                style={{
                  width: 180,
                  maxWidth: '100%',
                  height: 32,
                  minHeight: 32,
                  maxHeight: 32,
                  background: 'var(--bg-app)',
                  padding: '7px 10px',
                  fontSize: 12,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              />
              </div>
            </div>

            </div>
          </div>
      <div className="settings-card settings-general-card">
          <SettingsHeading icon={<Archive />}>
            {TRANSLATIONS[language].settings.groupWindowTrayStartup}
          </SettingsHeading>
          <div className="settings-general-stack" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <SettingsSwitchRow
              icon={<Archive />}
              name={TRANSLATIONS[language].settings.closeToSystemTray}
              help={TRANSLATIONS[language].settings.pressingXKeepsTheAppActiveInThe}
              checked={closeToTray}
              onToggle={(next) => handleToggleTray(next)}
              className="settings-switch-row"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                cursor: 'pointer'
              }}
            />

            <SettingsSwitchRow
              icon={<Minus />}
              name={TRANSLATIONS[language].settings.minimizeToSystemTray}
              help={TRANSLATIONS[language].settings.minimizingHidesTheAppFromTheTaskbar}
              checked={minimizeToTray}
              onToggle={(next) => handleToggleMinimizeToTray(next)}
              className="settings-switch-row"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                cursor: 'pointer'
              }}
            />

            <SettingsSwitchRow
              icon={<Sparkles />}
              name={TRANSLATIONS[language].settings.suiteRecommendations}
              help={TRANSLATIONS[language].settings.aboutStripAndTrayMenuEntry}
              checked={showSuitePromo}
              onToggle={(next) => handleToggleSuitePromo(next)}
              className="settings-switch-row"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                cursor: 'pointer'
              }}
            />

            {(closeToTray || minimizeToTray) && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => onOpenTrayPin?.()}
                style={{
                  padding: '9px 14px',
                  fontSize: 12,
                  gap: 8,
                  justifyContent: 'flex-start',
                }}
              >
                <Pin size={14} style={{ color: 'var(--accent)' }} />
                <span>{TRANSLATIONS[language].settings.keepVisibleInTheSystemTray}</span>
              </button>
            )}

            <SettingsSwitchRow
              icon={<Power />}
              name={TRANSLATIONS[language].settings.startWithWindows}
              help={TRANSLATIONS[language].settings.theAppStartsMinimizedToTrayOnSystem}
              checked={autoStart}
              onToggle={(next) => handleToggleAutoStart(next)}
              className="settings-switch-row"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                cursor: 'pointer'
              }}
            />

            </div>
          </div>
      <div className="settings-card settings-general-card">
          <SettingsHeading icon={<Download />}>
            {TRANSLATIONS[language].settings.groupUpdatesShortcuts}
          </SettingsHeading>
          <div className="settings-general-stack" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              gap: 16, padding: '12px 16px',
            }}>
              <SettingsOptionCopy icon={<Download />}>
                <span id="notes-update-notifications-title" className="settings-row-name">{updateCopy.autoUpdates}</span>
                <span id="notes-update-notifications-desc" className="settings-row-help">{updateCopy.autoUpdatesHint}</span>
              </SettingsOptionCopy>
              <button
                type="button"
                role="switch"
                aria-checked={updateNotifications === true}
                aria-labelledby="notes-update-notifications-title"
                aria-describedby="notes-update-notifications-desc"
                disabled={updateNotifications === null}
                onClick={() => changeUpdateNotifications(!updateNotifications)}
                className={`custom-switch ${updateNotifications ? 'active' : ''}`}
              />
            </div>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              padding: '12px 16px',
            }}>
              <SettingsOptionCopy icon={<ShieldCheck />}>
                <span className="settings-row-name">
                  {TRANSLATIONS[language].settings.dismissedWarnings}
                </span>
                <span className="settings-row-help">
                  {TRANSLATIONS[language].settings.showDismissedConfirmationsAndTheCloseWindowChoice}
                </span>
              </SettingsOptionCopy>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleRestoreDismissedConfirmations}
                disabled={dismissedConfirmationCount === 0}
                style={{
                  gap: 7,
                  fontSize: 'calc(12px * var(--ui-scale))',
                  flexShrink: 0,
                  padding: '7px 11px',
                  border: restoreNoticesFeedback
                    ? '1px solid color-mix(in srgb, var(--success) 55%, transparent)'
                    : '1px solid var(--border)',
                  background: restoreNoticesFeedback
                    ? 'color-mix(in srgb, var(--success) 14%, transparent)'
                    : 'var(--bg-surface)',
                  color: restoreNoticesFeedback ? 'var(--success)' : undefined,
                  boxShadow: restoreNoticesFeedback
                    ? '0 0 12px color-mix(in srgb, var(--success) 30%, transparent)'
                    : undefined,
                }}
              >
                {restoreNoticesFeedback ? <Check size={14} /> : <RotateCcw size={14} />}
                {restoreNoticesFeedback
                  ? (TRANSLATIONS[language].settings.warningsRestored)
                  : (TRANSLATIONS[language].settings.restoreWarnings)}
              </button>
            </div>

            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'space-between',
              gap: 16,
              padding: '12px 16px',
            }}>
              <SettingsOptionCopy icon={<Keyboard />}>
                <span className="settings-row-name">
                  {TRANSLATIONS[language].settings.globalWindowShortcut}
                </span>
                <span className="settings-note">
                  {mainHotkey.error ?? (TRANSLATIONS[language].settings.globalShortcutToShowHideCyberNotesClickTo)}
                </span>
              </SettingsOptionCopy>
              <div className="settings-hotkey-controls" style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <input
                  ref={mainHotkey.inputRef}
                  type="text"
                  readOnly
                  className="settings-hotkey-input"
                  data-capturing={mainHotkey.capturing ? 'true' : undefined}
                  value={mainHotkey.inputValue}
                  placeholder={
                    mainHotkey.capturing
                      ? (TRANSLATIONS[language].settings.pressKeys)
                      : (toggleHotkey ? toggleHotkey : (TRANSLATIONS[language].settings.disabled))
                  }
                  onClick={mainHotkey.startCapture}
                  onKeyDown={mainHotkey.handleKeyDown}
                  onKeyUp={mainHotkey.handleKeyUp}
                  style={{ color: toggleHotkey ? 'var(--accent-light)' : 'var(--text-muted)' }}
                />
                <Tooltip label={`${TRANSLATIONS[language].settings.restoreDefaultShortcut} (${DEFAULT_TOGGLE_HOTKEY})`} placement="top">
                  <button type="button" className="btn btn-ghost settings-hotkey-button" onClick={mainHotkey.restore}
                    aria-label={TRANSLATIONS[language].settings.restoreDefaultShortcut}>
                    <RotateCcw size={14} aria-hidden="true" />
                  </button>
                </Tooltip>
                <Tooltip label={TRANSLATIONS[language].settings.clearShortcut} placement="top">
                  <button type="button" className="btn btn-ghost settings-hotkey-button" onClick={mainHotkey.clear}
                    aria-label={TRANSLATIONS[language].settings.clearShortcut}>
                    <BrushCleaning size={14} aria-hidden="true" />
                  </button>
                </Tooltip>
              </div>
            </div>

            </div>
          </div>
      <div className="settings-card settings-general-card">
          <SettingsHeading icon={<Rows3 />}>
            {TRANSLATIONS[language].settings.groupSessionEditing}
          </SettingsHeading>
          <div className="settings-general-stack" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <SettingsSwitchRow
              icon={<Rows3 />}
              name={TRANSLATIONS[language].settings.restoreLatestTabsSession}
              help={TRANSLATIONS[language].settings.theAppReopensWithAllYourTabsAnd}
              checked={rememberLastNote}
              onToggle={(next) => onRememberLastNoteChange(next)}
              className="settings-switch-row"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                cursor: 'pointer'
              }}
            />

            <SettingsSwitchRow
              icon={<Save />}
              name={TRANSLATIONS[language].settings.autosave}
              help={TRANSLATIONS[language].settings.saveChangesAutomaticallyAsYouTypeIfDisabled}
              checked={autosaveEnabled}
              onToggle={(next) => onAutosaveEnabledChange(next)}
              className="settings-switch-row"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                cursor: 'pointer'
              }}
            />

          </div>
      </div>
      <div className="settings-card">
        <SettingsHeading icon={<Keyboard />}>
          {TRANSLATIONS[language].shortcuts.title}
        </SettingsHeading>
        <p className="settings-card-desc">
          {TRANSLATIONS[language].shortcuts.settingsHint}
        </p>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onOpenShortcuts?.()}
          style={{ gap: 8, fontSize: 'calc(12.5px * var(--ui-scale))', justifyContent: 'flex-start', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
        >
          <Keyboard size={14} />
          {TRANSLATIONS[language].shortcuts.openButton}
        </button>
      </div>
      <SettingsSearchItem searchText={TRANSLATIONS[language].settings.personalDictionarySpellCheckerWords}>
        <DictionaryWordsManager language={language} />
      </SettingsSearchItem>
    </>
  );
}
// Lets SettingsSearch expand this tab and index each of its cards.
SettingsGeneralTab.settingsCards = true;
