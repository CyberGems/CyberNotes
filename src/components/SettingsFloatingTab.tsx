import { BrushCleaning, Droplets, History, Keyboard, LayoutGrid, Maximize2, Palette, Pin, RotateCcw, ShieldCheck, SlidersHorizontal, Sparkles, StickyNote } from 'lucide-react';
import { TRANSLATIONS, type Language } from '../languages';
import { STICKY_ACCENTS } from '../../shared/sticky';
import type { HotkeyCapture } from '../hooks/useHotkeyCapture';
import { DEFAULT_STICKY_TOGGLE_HOTKEY } from '../hooks/useHotkeyCapture';
import CustomSelect from './CustomSelect';
import Tooltip from './Tooltip';
import { SettingsHeading, SettingsOptionCopy, SettingsSwitchRow } from './SettingsPrimitives';
import { SettingsSearchGroup } from './SettingsSearch';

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
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {/* Card 1: Comportamiento / Behavior */}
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
                className="settings-option-row"
              />

              <SettingsSwitchRow
                icon={<LayoutGrid />}
                name={TRANSLATIONS[language].settings.stickySkipTaskbar}
                help={TRANSLATIONS[language].settings.stickySkipTaskbarDesc}
                checked={stickySkipTaskbar}
                onToggle={(next) => handleToggleStickySkipTaskbar(next)}
                className="settings-option-row"
              />

              <div className="settings-option-row">
                <SettingsOptionCopy icon={<ShieldCheck />}>
                  <span className="settings-row-name">
                    {TRANSLATIONS[language].settings.stickyLockAction}
                  </span>
                  <span className="settings-row-help">
                    {TRANSLATIONS[language].settings.chooseWhetherNotesAreHiddenOrRemainVisible}
                  </span>
                </SettingsOptionCopy>
                <CustomSelect
                  value={stickyLockAction}
                  onChange={(val) => handleChangeStickyLockAction(val as 'hide' | 'shield')}
                  options={[
                    { value: 'hide', label: TRANSLATIONS[language].settings.hideWhileLocked },
                    { value: 'shield', label: TRANSLATIONS[language].settings.keepVisibleWithAnOpaqueBlurredLayer },
                  ]}
                  ariaLabel={TRANSLATIONS[language].settings.stickyLockAction}
                  className="settings-option-select"
                />
              </div>

              {/* Global floating notes shortcut */}
              <div className="settings-option-row" style={{ alignItems: 'center' }}>
                <SettingsOptionCopy icon={<Keyboard />}>
                  <span className="settings-row-name">
                    {TRANSLATIONS[language].settings.globalFloatingNotesShortcut}
                  </span>
                  <span className="settings-note">
                    {floatingHotkey.error ?? (TRANSLATIONS[language].settings.globalShortcutToShowHideAllActiveFloating)}
                  </span>
                </SettingsOptionCopy>
                <div className="settings-hotkey-controls" style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  <input
                    ref={floatingHotkey.inputRef}
                    type="text"
                    readOnly
                    className="settings-hotkey-input"
                    data-capturing={floatingHotkey.capturing ? 'true' : undefined}
                    value={floatingHotkey.inputValue}
                    placeholder={
                      floatingHotkey.capturing
                        ? (TRANSLATIONS[language].settings.pressKeys)
                        : (stickyToggleHotkey ? stickyToggleHotkey : (TRANSLATIONS[language].settings.disabled))
                    }
                    onClick={floatingHotkey.startCapture}
                    onKeyDown={floatingHotkey.handleKeyDown}
                    onKeyUp={floatingHotkey.handleKeyUp}
                    style={{ color: stickyToggleHotkey ? 'var(--accent-light)' : 'var(--text-muted)' }}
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
              </div>
            </div>
          </div>

          {/* Card 2: Valores predeterminados / Defaults for new notes */}
          <div className="settings-card">
            <SettingsHeading icon={<Sparkles />}>
              {TRANSLATIONS[language].settings.defaultsForNewNotes}
            </SettingsHeading>
            <p className="settings-card-desc">
              {TRANSLATIONS[language].settings.configureTheInitialAppearanceAndBehaviorForNewly}
            </p>
            <div className="settings-option-stack">
              {/* Default Color */}
              <div className="settings-option-row">
                <SettingsOptionCopy icon={<Palette />}>
                  <span className="settings-row-name">
                    {TRANSLATIONS[language].settings.stickyDefaultColor}
                  </span>
                  <span className="settings-row-help">
                    {TRANSLATIONS[language].settings.stickyDefaultColorDesc}
                  </span>
                </SettingsOptionCopy>
                <CustomSelect
                  value={stickyDefaultColor}
                  onChange={(val) => handleChangeStickyDefaultColor(val)}
                  options={[
                    {
                      value: 'random',
                      label: TRANSLATIONS[language].settings.stickyColorRandom,
                      icon: <span style={{ fontSize: 13, lineHeight: 1 }}>🎲</span>,
                    },
                    {
                      value: 'cyber-yellow',
                      label: TRANSLATIONS[language].editor.stickyColors.yellow,
                      icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['cyber-yellow'], boxShadow: `0 0 5px ${STICKY_ACCENTS['cyber-yellow']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                    },
                    {
                      value: 'neon-cyan',
                      label: TRANSLATIONS[language].editor.stickyColors.cyan,
                      icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['neon-cyan'], boxShadow: `0 0 5px ${STICKY_ACCENTS['neon-cyan']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                    },
                    {
                      value: 'matrix-green',
                      label: TRANSLATIONS[language].editor.stickyColors.green,
                      icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['matrix-green'], boxShadow: `0 0 5px ${STICKY_ACCENTS['matrix-green']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                    },
                    {
                      value: 'midnight-purple',
                      label: TRANSLATIONS[language].editor.stickyColors.purple,
                      icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['midnight-purple'], boxShadow: `0 0 5px ${STICKY_ACCENTS['midnight-purple']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                    },
                    {
                      value: 'cyber-pink',
                      label: TRANSLATIONS[language].editor.stickyColors.pink,
                      icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['cyber-pink'], boxShadow: `0 0 5px ${STICKY_ACCENTS['cyber-pink']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                    },
                    {
                      value: 'graphite',
                      label: TRANSLATIONS[language].editor.stickyColors.dark,
                      icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS.graphite, boxShadow: `0 0 5px ${STICKY_ACCENTS.graphite}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                    },
                    {
                      value: 'electric-blue',
                      label: TRANSLATIONS[language].editor.stickyColors.blue,
                      icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['electric-blue'], boxShadow: `0 0 5px ${STICKY_ACCENTS['electric-blue']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                    },
                    {
                      value: 'cyber-orange',
                      label: TRANSLATIONS[language].editor.stickyColors.orange,
                      icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['cyber-orange'], boxShadow: `0 0 5px ${STICKY_ACCENTS['cyber-orange']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                    },
                    {
                      value: 'acid-lime',
                      label: TRANSLATIONS[language].editor.stickyColors.lime,
                      icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['acid-lime'], boxShadow: `0 0 5px ${STICKY_ACCENTS['acid-lime']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                    },
                    {
                      value: 'cyber-red',
                      label: TRANSLATIONS[language].editor.stickyColors.red,
                      icon: <span style={{ width: 10, height: 10, borderRadius: '50%', background: STICKY_ACCENTS['cyber-red'], boxShadow: `0 0 5px ${STICKY_ACCENTS['cyber-red']}`, border: '1px solid rgba(255, 255, 255, 0.35)', display: 'inline-block' }} />,
                    },
                  ]}
                  ariaLabel={TRANSLATIONS[language].settings.stickyDefaultColor}
                  className="settings-option-select"
                />
              </div>

              {/* Default Opacity */}
              <div className="settings-option-row">
                <SettingsOptionCopy icon={<Droplets />}>
                  <span className="settings-row-name">
                    {TRANSLATIONS[language].settings.stickyDefaultOpacity}
                  </span>
                  <span className="settings-row-help">
                    {TRANSLATIONS[language].settings.stickyDefaultOpacityDesc}
                  </span>
                </SettingsOptionCopy>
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
                  className="settings-option-select"
                />
              </div>

              {/* Always on top by default */}
              <SettingsSwitchRow
                icon={<Pin />}
                name={TRANSLATIONS[language].settings.stickyDefaultPinned}
                help={TRANSLATIONS[language].settings.stickyDefaultPinnedDesc}
                checked={stickyDefaultPinned}
                onToggle={(next) => handleToggleStickyDefaultPinned(next)}
                className="settings-option-row"
              />

              {/* Default Zoom */}
              <div className="settings-option-row">
                <SettingsOptionCopy icon={<SlidersHorizontal />}>
                  <span className="settings-row-name">
                    {TRANSLATIONS[language].settings.stickyDefaultZoom}
                  </span>
                  <span className="settings-row-help">
                    {TRANSLATIONS[language].settings.stickyDefaultZoomDesc}
                  </span>
                </SettingsOptionCopy>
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
                  className="settings-option-select"
                />
              </div>

              {/* Default Window Size */}
              <div className="settings-option-row">
                <SettingsOptionCopy icon={<Maximize2 />}>
                  <span className="settings-row-name">
                    {TRANSLATIONS[language].settings.stickyDefaultSize}
                  </span>
                  <span className="settings-row-help">
                    {TRANSLATIONS[language].settings.stickyDefaultSizeDesc}
                  </span>
                </SettingsOptionCopy>
                <CustomSelect
                  value={stickyDefaultSize}
                  onChange={(val) => handleChangeStickyDefaultSize(val)}
                  options={[
                    { value: 'compact', label: TRANSLATIONS[language].settings.stickySizeCompact },
                    { value: 'standard', label: TRANSLATIONS[language].settings.standard320360Default },
                    { value: 'large', label: TRANSLATIONS[language].settings.stickySizeLarge },
                  ]}
                  ariaLabel={TRANSLATIONS[language].settings.stickyDefaultSize}
                  className="settings-option-select"
                />
              </div>
            </div>
          </div>
        </div>
    </>
  );
}
// Lets SettingsSearch expand this tab and index each of its cards.
SettingsFloatingTab.settingsCards = true;
