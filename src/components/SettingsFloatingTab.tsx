import { BrushCleaning, Droplets, History, Keyboard, LayoutGrid, Maximize2, Palette, Pin, RotateCcw, ShieldCheck, SlidersHorizontal, Sparkles, StickyNote } from 'lucide-react';
import { TRANSLATIONS, type Language } from '../languages';
import { STICKY_ACCENTS } from '../../shared/sticky';
import type { HotkeyCapture } from '../hooks/useHotkeyCapture';
import { DEFAULT_STICKY_TOGGLE_HOTKEY } from '../hooks/useHotkeyCapture';
import CustomSelect from './CustomSelect';
import Tooltip from './Tooltip';
import { SettingsHeading, SettingsRow, SettingsSwitchRow } from './SettingsPrimitives';

export interface SettingsFloatingTabProps {
  language: Language;
  stickyRestoreOnStartup: boolean;
  handleToggleStickyRestore: (val: boolean) => void;
  stickySkipTaskbar: boolean;
  handleToggleStickySkipTaskbar: (val: boolean) => void;
  stickyLockAction: 'hide' | 'shield';
  handleChangeStickyLockAction: (val: 'hide' | 'shield') => void;
  floatingHotkey: HotkeyCapture;
  stickyToggleHotkey: string;
  stickyDefaultColor: string;
  handleChangeStickyDefaultColor: (val: string) => void;
  stickyDefaultOpacity: number;
  handleChangeStickyDefaultOpacity: (val: number) => void;
  stickyDefaultPinned: boolean;
  handleToggleStickyDefaultPinned: (val: boolean) => void;
  stickyDefaultZoom: number;
  handleChangeStickyDefaultZoom: (val: number) => void;
  stickyDefaultSize: string;
  handleChangeStickyDefaultSize: (val: string) => void;
}

const STICKY_COLOR_LABEL_KEYS = {
  'cyber-yellow': 'yellow',
  'neon-cyan': 'cyan',
  'matrix-green': 'green',
  'midnight-purple': 'purple',
  'cyber-pink': 'pink',
  'graphite': 'dark',
  'electric-blue': 'blue',
  'cyber-orange': 'orange',
  'acid-lime': 'lime',
  'cyber-red': 'red',
} as const;

function stickyColorIcon(color: string) {
  const swatch = STICKY_ACCENTS[color as keyof typeof STICKY_ACCENTS];
  return (
    <span
      className="settings-sticky-dot"
      style={{ background: swatch, boxShadow: `0 0 5px ${swatch}` }}
      aria-hidden="true"
    />
  );
}

/** Floating notes tab: behavior, shortcut and defaults for new notes. */
export function SettingsFloatingTab({
  language, stickyRestoreOnStartup, handleToggleStickyRestore,
  stickySkipTaskbar, handleToggleStickySkipTaskbar, stickyLockAction, handleChangeStickyLockAction,
  floatingHotkey, stickyToggleHotkey, stickyDefaultColor, handleChangeStickyDefaultColor,
  stickyDefaultOpacity, handleChangeStickyDefaultOpacity, stickyDefaultPinned, handleToggleStickyDefaultPinned,
  stickyDefaultZoom, handleChangeStickyDefaultZoom, stickyDefaultSize, handleChangeStickyDefaultSize,
}: SettingsFloatingTabProps) {
  return (
    <>
      <div className="settings-card settings-floating-card">
        <SettingsHeading icon={<StickyNote />}>
          {TRANSLATIONS[language].settings.floatingNotesBehavior}
        </SettingsHeading>
        <p className="settings-card-desc">
          {TRANSLATIONS[language].settings.floatingNotesBehaviorDescription}
        </p>
        <div className="settings-option-stack">
          <SettingsSwitchRow
            icon={<History />}
            name={TRANSLATIONS[language].settings.stickyRestoreOnStartup}
            help={TRANSLATIONS[language].settings.reopensActiveDesktopFloatingNotesWhenCyberNotesStarts}
            checked={stickyRestoreOnStartup}
            onToggle={(next) => handleToggleStickyRestore(next)}
          />

          <SettingsSwitchRow
            icon={<LayoutGrid />}
            name={TRANSLATIONS[language].settings.stickySkipTaskbar}
            help={TRANSLATIONS[language].settings.stickySkipTaskbarDesc}
            checked={stickySkipTaskbar}
            onToggle={(next) => handleToggleStickySkipTaskbar(next)}
          />

          <SettingsRow
            icon={<ShieldCheck />}
            name={TRANSLATIONS[language].settings.stickyLockAction}
            help={TRANSLATIONS[language].settings.chooseWhetherNotesAreHiddenOrRemainVisible}
          >
            <CustomSelect
              value={stickyLockAction}
              onChange={(val) => handleChangeStickyLockAction(val as 'hide' | 'shield')}
              options={[
                { value: 'hide', label: TRANSLATIONS[language].settings.hideWhileLocked },
                { value: 'shield', label: TRANSLATIONS[language].settings.keepVisibleWithAnOpaqueBlurredLayer },
              ]}
              ariaLabel={TRANSLATIONS[language].settings.stickyLockAction}
              className="settings-row-select"
            />
          </SettingsRow>

          <SettingsRow
            icon={<Keyboard />}
            name={TRANSLATIONS[language].settings.globalFloatingNotesShortcut}
            note={floatingHotkey.error ?? (TRANSLATIONS[language].settings.globalShortcutToShowHideAllActiveFloating)}
          >
            <div className="settings-hotkey-controls">
              <input
                ref={floatingHotkey.inputRef}
                type="text"
                readOnly
                className="settings-hotkey-input"
                data-capturing={floatingHotkey.capturing ? 'true' : undefined}
                data-empty={stickyToggleHotkey ? undefined : 'true'}
                value={floatingHotkey.inputValue}
                placeholder={
                  floatingHotkey.capturing
                    ? (TRANSLATIONS[language].settings.pressKeys)
                    : (stickyToggleHotkey ? stickyToggleHotkey : (TRANSLATIONS[language].settings.disabled))
                }
                onClick={floatingHotkey.startCapture}
                onKeyDown={floatingHotkey.handleKeyDown}
                onKeyUp={floatingHotkey.handleKeyUp}
              />
              <Tooltip label={`${TRANSLATIONS[language].settings.restoreDefaultShortcut} (${DEFAULT_STICKY_TOGGLE_HOTKEY})`} placement="top">
                <button type="button" className="btn btn-ghost settings-hotkey-button" onClick={floatingHotkey.restore}
                  aria-label={TRANSLATIONS[language].settings.restoreDefaultShortcut}>
                  <RotateCcw size={14} aria-hidden="true" />
                </button>
              </Tooltip>
              <Tooltip label={TRANSLATIONS[language].settings.clearShortcut} placement="top">
                <button type="button" className="btn btn-ghost settings-hotkey-button" onClick={floatingHotkey.clear}
                  aria-label={TRANSLATIONS[language].settings.clearShortcut}>
                  <BrushCleaning size={14} aria-hidden="true" />
                </button>
              </Tooltip>
            </div>
          </SettingsRow>
        </div>
      </div>

      <div className="settings-card">
        <SettingsHeading icon={<Sparkles />}>
          {TRANSLATIONS[language].settings.defaultsForNewNotes}
        </SettingsHeading>
        <p className="settings-card-desc">
          {TRANSLATIONS[language].settings.configureTheInitialAppearanceAndBehaviorForNewly}
        </p>
        <div className="settings-option-stack">
          <SettingsRow
            icon={<Palette />}
            name={TRANSLATIONS[language].settings.stickyDefaultColor}
            help={TRANSLATIONS[language].settings.stickyDefaultColorDesc}
          >
            <CustomSelect
              value={stickyDefaultColor}
              onChange={(val) => handleChangeStickyDefaultColor(val)}
              options={[
                {
                  value: 'random',
                  label: TRANSLATIONS[language].settings.stickyColorRandom,
                  icon: <span style={{ fontSize: 13, lineHeight: 1 }}>🎲</span>,
                },
                ...(Object.keys(STICKY_COLOR_LABEL_KEYS) as (keyof typeof STICKY_COLOR_LABEL_KEYS)[]).map((color) => ({
                  value: color,
                  label: TRANSLATIONS[language].editor.stickyColors[STICKY_COLOR_LABEL_KEYS[color]],
                  icon: stickyColorIcon(color),
                })),
              ]}
              ariaLabel={TRANSLATIONS[language].settings.stickyDefaultColor}
              className="settings-row-select settings-row-select-wide"
            />
          </SettingsRow>

          <SettingsRow
            icon={<Droplets />}
            name={TRANSLATIONS[language].settings.stickyDefaultOpacity}
            help={TRANSLATIONS[language].settings.stickyDefaultOpacityDesc}
          >
            <CustomSelect
              value={String(stickyDefaultOpacity)}
              onChange={(val) => handleChangeStickyDefaultOpacity(Number(val))}
              options={[
                { value: '1', label: `100% (${TRANSLATIONS[language].settings.opaqueDefault})` },
                { value: '0.9', label: '90%' },
                { value: '0.8', label: '80%' },
                { value: '0.7', label: '70%' },
                { value: '0.6', label: `60% (${TRANSLATIONS[language].settings.maxTransparency})` },
              ]}
              ariaLabel={TRANSLATIONS[language].settings.stickyDefaultOpacity}
              className="settings-row-select"
            />
          </SettingsRow>

          <SettingsSwitchRow
            icon={<Pin />}
            name={TRANSLATIONS[language].settings.stickyDefaultPinned}
            help={TRANSLATIONS[language].settings.stickyDefaultPinnedDesc}
            checked={stickyDefaultPinned}
            onToggle={(next) => handleToggleStickyDefaultPinned(next)}
          />

          <SettingsRow
            icon={<SlidersHorizontal />}
            name={TRANSLATIONS[language].settings.stickyDefaultZoom}
            help={TRANSLATIONS[language].settings.stickyDefaultZoomDesc}
          >
            <CustomSelect
              value={String(stickyDefaultZoom)}
              onChange={(val) => handleChangeStickyDefaultZoom(Number(val))}
              options={[
                { value: '0.9', label: '90%' },
                { value: '1', label: `100% (${TRANSLATIONS[language].settings.normalDefault})` },
                { value: '1.1', label: '110%' },
                { value: '1.2', label: '120%' },
                { value: '1.3', label: '130%' },
              ]}
              ariaLabel={TRANSLATIONS[language].settings.stickyDefaultZoom}
              className="settings-row-select"
            />
          </SettingsRow>

          <SettingsRow
            icon={<Maximize2 />}
            name={TRANSLATIONS[language].settings.stickyDefaultSize}
            help={TRANSLATIONS[language].settings.stickyDefaultSizeDesc}
          >
            <CustomSelect
              value={stickyDefaultSize}
              onChange={(val) => handleChangeStickyDefaultSize(val)}
              options={[
                { value: 'compact', label: TRANSLATIONS[language].settings.stickySizeCompact },
                { value: 'standard', label: TRANSLATIONS[language].settings.standard320360Default },
                { value: 'large', label: TRANSLATIONS[language].settings.stickySizeLarge },
              ]}
              ariaLabel={TRANSLATIONS[language].settings.stickyDefaultSize}
              className="settings-row-select"
            />
          </SettingsRow>
        </div>
      </div>
    </>
  );
}
// Lets SettingsSearch expand this tab and index each of its cards.
SettingsFloatingTab.settingsCards = true;
