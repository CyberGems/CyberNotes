import { Archive, BrushCleaning, Check, Download, Keyboard, Languages, Minus, Pin, Power, RotateCcw, Rows3, Save, ShieldCheck, Sparkles, SlidersHorizontal, Type } from 'lucide-react';
import { LANGUAGE_OPTIONS, TRANSLATIONS, type Language } from '../languages';
import type { HotkeyCapture } from '../hooks/useHotkeyCapture';
import { DEFAULT_TOGGLE_HOTKEY } from '../hooks/useHotkeyCapture';
import type { InputContextMenu } from '../hooks/useInputContextMenu';
import CustomSelect from './CustomSelect';
import Tooltip from './Tooltip';
import { SettingsHeading, SettingsRow, SettingsSwitchRow } from './SettingsPrimitives';
import { SettingsSearchItem } from './SettingsSearch';
import { DictionaryWordsManager } from './SettingsCards';

type UpdateNotificationsChange = (value: boolean) => void | boolean | Promise<void | boolean | undefined>;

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
  changeUpdateNotifications: UpdateNotificationsChange;
  dismissedConfirmationCount: number;
  handleRestoreDismissedConfirmations: () => void;
  restoreNoticesFeedback: boolean;
  mainHotkey: HotkeyCapture;
  toggleHotkey: string;
  rememberLastNote: boolean;
  onRememberLastNoteChange: (v: boolean) => void;
  autosaveEnabled: boolean;
  onAutosaveEnabledChange: (v: boolean) => void;
  onOpenWelcome?: () => void;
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
  onOpenWelcome, onOpenShortcuts,
}: SettingsGeneralTabProps) {
  const updateCopy = TRANSLATIONS[language].about;
  return (
    <>
      <div className="settings-card settings-general-card">
        <div className="settings-welcome-heading">
          <SettingsHeading icon={<SlidersHorizontal />}>
            {TRANSLATIONS[language].settings.groupLanguageName}
          </SettingsHeading>
          <SettingsSearchItem keywords={TRANSLATIONS[language].onboarding.quickSetup}>
            <Tooltip label={TRANSLATIONS[language].onboarding.reopenHelp}>
              <button id="general.welcomeGuide" className="btn btn-ghost settings-welcome-button" type="button" onClick={onOpenWelcome}>
                <Sparkles size={14} aria-hidden="true" />{TRANSLATIONS[language].onboarding.reopen}
              </button>
            </Tooltip>
          </SettingsSearchItem>
        </div>
        <div className="settings-option-stack">
          <SettingsRow
            icon={<Languages />}
            name={TRANSLATIONS[language].settings.languageSelect}
            help={TRANSLATIONS[language].settings.selectYourPreferredLanguageForTheApplicationUI}
          >
            <CustomSelect
              value={language}
              onChange={(val) => onLanguageChange(val as Language)}
              options={[...LANGUAGE_OPTIONS]}
              ariaLabel={TRANSLATIONS[language].settings.languageSelect}
              className="settings-row-select"
            />
          </SettingsRow>

          <SettingsRow
            icon={<Type />}
            name={TRANSLATIONS[language].settings.greetingName}
            help={TRANSLATIONS[language].settings.usedToPersonalizeCyberNotesGreetings}
          >
            <input
              className="input settings-row-input"
              value={displayName || ''}
              onChange={event => { void onDisplayNameChange?.(event.target.value); }}
              onContextMenu={inputMenu.onContextMenu}
              placeholder={TRANSLATIONS[language].settings.yourName}
              aria-label={TRANSLATIONS[language].settings.greetingName}
            />
          </SettingsRow>
        </div>
      </div>

      <div className="settings-card settings-general-card">
        <SettingsHeading icon={<Archive />}>
          {TRANSLATIONS[language].settings.groupWindowTrayStartup}
        </SettingsHeading>
        <div className="settings-option-stack">
          <SettingsSwitchRow
            icon={<Archive />}
            name={TRANSLATIONS[language].settings.closeToSystemTray}
            help={TRANSLATIONS[language].settings.pressingXKeepsTheAppActiveInThe}
            checked={closeToTray}
            onToggle={(next) => handleToggleTray(next)}
            className="settings-switch-row settings-data-row"
          />

          <SettingsSwitchRow
            icon={<Minus />}
            name={TRANSLATIONS[language].settings.minimizeToSystemTray}
            help={TRANSLATIONS[language].settings.minimizingHidesTheAppFromTheTaskbar}
            checked={minimizeToTray}
            onToggle={(next) => handleToggleMinimizeToTray(next)}
            className="settings-switch-row settings-data-row"
          />

          <SettingsSwitchRow
            icon={<Sparkles />}
            name={TRANSLATIONS[language].settings.suiteRecommendations}
            help={TRANSLATIONS[language].settings.aboutStripAndTrayMenuEntry}
            checked={showSuitePromo}
            onToggle={(next) => handleToggleSuitePromo(next)}
            className="settings-switch-row settings-data-row"
          />

          {(closeToTray || minimizeToTray) && (
            <button
              type="button"
              className="btn btn-ghost settings-row-button"
              onClick={() => onOpenTrayPin?.()}
            >
              <Pin size={14} aria-hidden="true" />
              <span>{TRANSLATIONS[language].settings.keepVisibleInTheSystemTray}</span>
            </button>
          )}

          <SettingsSwitchRow
            icon={<Power />}
            name={TRANSLATIONS[language].settings.startWithWindows}
            help={TRANSLATIONS[language].settings.theAppStartsMinimizedToTrayOnSystem}
            checked={autoStart}
            onToggle={(next) => handleToggleAutoStart(next)}
            className="settings-switch-row settings-data-row"
          />
        </div>
      </div>

      <div className="settings-card settings-general-card">
        <SettingsHeading icon={<Download />}>
          {TRANSLATIONS[language].settings.groupUpdatesShortcuts}
        </SettingsHeading>
        <div className="settings-option-stack">
          <SettingsSwitchRow
            icon={<Download />}
            name={updateCopy.autoUpdates}
            help={updateCopy.autoUpdatesHint}
            checked={updateNotifications === true}
            onToggle={(next) => { void changeUpdateNotifications(next); }}
            disabled={updateNotifications === null}
            labelId="notes-update-notifications-title"
            helpId="notes-update-notifications-desc"
            className="settings-switch-row settings-data-row"
          />

          <SettingsRow
            icon={<ShieldCheck />}
            name={TRANSLATIONS[language].settings.dismissedWarnings}
            help={TRANSLATIONS[language].settings.showDismissedConfirmationsAndTheCloseWindowChoice}
          >
            <button
              type="button"
              className={`btn btn-ghost settings-row-button${restoreNoticesFeedback ? ' is-confirmed' : ''}`}
              onClick={handleRestoreDismissedConfirmations}
              disabled={dismissedConfirmationCount === 0}
            >
              {restoreNoticesFeedback ? <Check size={14} /> : <RotateCcw size={14} />}
              {restoreNoticesFeedback
                ? (TRANSLATIONS[language].settings.warningsRestored)
                : (TRANSLATIONS[language].settings.restoreWarnings)}
            </button>
          </SettingsRow>

          <SettingsRow
            icon={<Keyboard />}
            name={TRANSLATIONS[language].settings.globalWindowShortcut}
            note={mainHotkey.error ?? (TRANSLATIONS[language].settings.globalShortcutToShowHideCyberNotesClickTo)}
          >
            <div className="settings-hotkey-controls">
              <input
                ref={mainHotkey.inputRef}
                type="text"
                readOnly
                className="settings-hotkey-input"
                data-capturing={mainHotkey.capturing ? 'true' : undefined}
                data-empty={toggleHotkey ? undefined : 'true'}
                value={mainHotkey.inputValue}
                placeholder={
                  mainHotkey.capturing
                    ? (TRANSLATIONS[language].settings.pressKeys)
                    : (toggleHotkey ? toggleHotkey : (TRANSLATIONS[language].settings.disabled))
                }
                onClick={mainHotkey.startCapture}
                onKeyDown={mainHotkey.handleKeyDown}
                onKeyUp={mainHotkey.handleKeyUp}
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
          </SettingsRow>
        </div>
      </div>

      <div className="settings-card settings-general-card">
        <SettingsHeading icon={<Rows3 />}>
          {TRANSLATIONS[language].settings.groupSessionEditing}
        </SettingsHeading>
        <div className="settings-option-stack">
          <SettingsSwitchRow
            icon={<Rows3 />}
            name={TRANSLATIONS[language].settings.restoreLatestTabsSession}
            help={TRANSLATIONS[language].settings.theAppReopensWithAllYourTabsAnd}
            checked={rememberLastNote}
            onToggle={(next) => onRememberLastNoteChange(next)}
            className="settings-switch-row settings-data-row"
          />

          <SettingsSwitchRow
            icon={<Save />}
            name={TRANSLATIONS[language].settings.autosave}
            help={TRANSLATIONS[language].settings.saveChangesAutomaticallyAsYouTypeIfDisabled}
            checked={autosaveEnabled}
            onToggle={(next) => onAutosaveEnabledChange(next)}
            className="settings-switch-row settings-data-row"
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
          className="btn btn-ghost settings-row-button"
          onClick={() => onOpenShortcuts?.()}
        >
          <Keyboard size={14} aria-hidden="true" />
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
