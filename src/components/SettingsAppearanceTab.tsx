import { Droplets, Hash, Image, Keyboard, LayoutGrid, Map, Palette, PanelLeft, RotateCcw, Rows3, SlidersHorizontal, Sparkles, Trash2, Type, WrapText } from 'lucide-react';
import { TRANSLATIONS, fill, type Language } from '../languages';
import { THEMES, getThemeVars, type AccentId } from '../themes';
import { DEFAULT_EDITOR_FONT, EDITOR_FONTS, type EditorFontId } from '../fonts';
import { TOOLBAR_ITEMS, toolbarLabel, type ToolbarItemDef } from './NoteEditor';
import type { ThemeId } from '../types';
import { useState } from 'react';
import CustomSelect from './CustomSelect';
import AccentPicker from './AccentPicker';
import { SettingsSearchItem } from './SettingsSearch';
import ThemePreview from './ThemePreview';
import Tooltip from './Tooltip';
import { SettingsHeading, SettingsRow, SettingsSliderRow, SettingsSwitchRow } from './SettingsPrimitives';
import { sliderPeekHandlers, type AppearancePeekController } from '../utils/appearancePeek';

export interface SettingsAppearanceTabProps {
  language: Language;
  currentTheme: ThemeId;
  onThemeChange: (t: ThemeId) => void;
  colorIntensity: number;
  onIntensityChange: (v: number) => void;
  accent: AccentId;
  onAccentChange?: (accent: AccentId) => void;
  bgImage: string | null;
  onBgImageChange: (url: string | null) => void;
  glassBlur: number;
  onBlurChange: (v: number) => void;
  bgOpacity: number;
  onOpacityChange: (v: number) => void;
  tabsWidthMode: 'normal' | 'wide';
  onTabsWidthModeChange: (v: 'normal' | 'wide') => void;
  tabsMarqueeEnabled: boolean;
  onTabsMarqueeEnabledChange?: (v: boolean) => void;
  showLineCounter: boolean;
  onShowLineCounterChange: (v: boolean) => void;
  showLineGutter: boolean;
  onShowLineGutterChange: (v: boolean) => void;
  showWrapGuides: boolean;
  onShowWrapGuidesChange: (v: boolean) => void;
  showMinimap: boolean;
  onShowMinimapChange: (v: boolean) => void;
  showWordCounter: boolean;
  onShowWordCounterChange: (v: boolean) => void;
  showKeyboardIndicators: boolean;
  onShowKeyboardIndicatorsChange: (v: boolean) => void;
  showFloatingToolbar: boolean;
  onShowFloatingToolbarChange: (v: boolean) => void;
  showImageToolbar: boolean;
  onShowImageToolbarChange: (v: boolean) => void;
  showTableToolbar: boolean;
  onShowTableToolbarChange: (v: boolean) => void;
  hiddenToolbarIds: string[];
  onHiddenToolbarIdsChange: (ids: string[]) => void;
  editorFont: EditorFontId;
  onEditorFontChange?: (font: EditorFontId) => void;
  appearancePeek: AppearancePeekController;
}

/** Appearance tab: theme, accent, background, editor and toolbar preferences. */
export function SettingsAppearanceTab({
  language, currentTheme, onThemeChange, colorIntensity, onIntensityChange, accent, onAccentChange,
  bgImage, onBgImageChange, glassBlur, onBlurChange, bgOpacity, onOpacityChange,
  tabsWidthMode, onTabsWidthModeChange, tabsMarqueeEnabled, onTabsMarqueeEnabledChange,
  showLineCounter, onShowLineCounterChange, showLineGutter, onShowLineGutterChange,
  showWrapGuides, onShowWrapGuidesChange, showMinimap, onShowMinimapChange,
  showWordCounter, onShowWordCounterChange, showKeyboardIndicators, onShowKeyboardIndicatorsChange,
  showFloatingToolbar, onShowFloatingToolbarChange, showImageToolbar, onShowImageToolbarChange,
  showTableToolbar, onShowTableToolbarChange, hiddenToolbarIds, onHiddenToolbarIdsChange,
  editorFont, onEditorFontChange,
  appearancePeek,
}: SettingsAppearanceTabProps) {
  const [intensityDraft, setIntensityDraft] = useState<number | null>(null);
  const intensity = intensityDraft ?? colorIntensity;
  const peekHandlers = sliderPeekHandlers(appearancePeek);

  // Preview the value in place while dragging; persist and re-theme once on release.
  const commitIntensity = (value: number) => {
    if (intensityDraft === null) return;
    setIntensityDraft(null);
    if (value !== colorIntensity) onIntensityChange(value);
  };

  return (
    <>
      <div className="settings-card settings-theme-card">
        <SettingsHeading icon={<Palette />}>
          {TRANSLATIONS[language].settings.themeSection}
        </SettingsHeading>
        <p className="settings-accent-description">{TRANSLATIONS[language].settings.themeSectionDescription}</p>
        <div className="settings-theme-grid" role="radiogroup" aria-label={TRANSLATIONS[language].onboarding.theme}>
          {THEMES.map((theme) => {
            const isCurrent = currentTheme === theme.id;
            const palette = getThemeVars(theme.id, intensity, accent);
            const index = THEMES.findIndex((entry) => entry.id === theme.id);
            const themeName = (TRANSLATIONS[language].settings.themeNames as Record<string, string>)[theme.id] || theme.name;
            return (
              <button type="button" key={theme.id} role="radio" aria-checked={isCurrent}
                aria-labelledby={`settings-theme-${theme.id}`}
                tabIndex={isCurrent ? 0 : -1}
                className={`settings-theme-option${isCurrent ? ' is-active' : ''}`}
                onClick={(event) => {
                  appearancePeek.start(event.currentTarget);
                  onThemeChange(theme.id);
                }}
                onKeyDown={event => {
                  const direction = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0;
                  if (!direction && event.key !== 'Home' && event.key !== 'End') return;
                  event.preventDefault();
                  const next = event.key === 'Home' ? 0 : event.key === 'End' ? THEMES.length - 1 : (index + direction + THEMES.length) % THEMES.length;
                  appearancePeek.start(event.currentTarget);
                  onThemeChange(THEMES[next].id);
                  event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
                }}>
                <ThemePreview palette={palette} />
                <span className="settings-theme-name" id={`settings-theme-${theme.id}`}>{themeName}</span>
              </button>
            );
          })}
        </div>

        <div className="settings-appearance-divider" />

        <SettingsHeading icon={<Palette />}>{TRANSLATIONS[language].settings.accent}</SettingsHeading>
        <p className="settings-accent-description">{TRANSLATIONS[language].settings.accentDescription}</p>
        <SettingsSearchItem keywords={Object.values(TRANSLATIONS[language].settings.accentNames).join(' ')}>
          <AccentPicker language={language} theme={currentTheme} intensity={intensity} accent={accent} onAccentChange={onAccentChange} onPreview={target => appearancePeek.start(target)} />
        </SettingsSearchItem>

        <div className="settings-appearance-divider" />

        <SettingsHeading icon={<Droplets />}>
          {TRANSLATIONS[language].settings.intensity}
        </SettingsHeading>
        <p className="settings-accent-description">
          {TRANSLATIONS[language].settings.intensityDescription}
        </p>
        <div className="settings-intensity-body">
          <SettingsSliderRow
            label={TRANSLATIONS[language].settings.intensity2}
            valueText={`${intensity}%`}
            value={intensity}
            min={0}
            max={100}
            step={5}
            onChange={setIntensityDraft}
            onCommit={commitIntensity}
            peekHandlers={peekHandlers}
            ariaLabel={TRANSLATIONS[language].settings.intensity2}
            minLabel={TRANSLATIONS[language].settings.intensitySoft}
            maxLabel={TRANSLATIONS[language].settings.intensityMax}
          />
        </div>
      </div>

      <div className="settings-card">
        <SettingsHeading icon={<Image />}>
          {TRANSLATIONS[language].settings.customBg}
        </SettingsHeading>
        <p className="settings-card-desc">
          {TRANSLATIONS[language].settings.customBgDescription}
        </p>
        <div className="settings-bg-row">
          <div
            className="settings-bg-thumb"
            style={bgImage ? { backgroundImage: `url("${bgImage}")` } : undefined}
            aria-hidden="true"
          />
          <div className="settings-row-actions settings-bg-actions">
            <button
              type="button"
              className="btn btn-primary settings-bg-change"
              onClick={async (event) => {
                const target = event.currentTarget;
                const url = await window.cyberNotesAPI.selectAndSaveImage();
                if (url) {
                  appearancePeek.start(target);
                  onBgImageChange(url);
                }
              }}
            >
              {TRANSLATIONS[language].settings.changeImage2}
            </button>
            {bgImage && (
              <Tooltip label={TRANSLATIONS[language].settings.removeBackgroundImage} placement="top">
                <button
                  type="button"
                  className="btn btn-danger settings-bg-remove"
                  aria-label={TRANSLATIONS[language].settings.removeBackgroundImage}
                  onClick={(event) => {
                    appearancePeek.start(event.currentTarget);
                    onBgImageChange(null);
                  }}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </Tooltip>
            )}
          </div>
        </div>
        <div className="settings-option-stack">
          <SettingsSliderRow
            label={TRANSLATIONS[language].settings.glassBlurEffect}
            valueText={`${glassBlur}px`}
            value={glassBlur}
            min={0}
            max={40}
            step={1}
            onChange={onBlurChange}
            peekHandlers={peekHandlers}
            ariaLabel={TRANSLATIONS[language].settings.glassBlurEffect}
          />
          <SettingsSliderRow
            label={TRANSLATIONS[language].settings.opacityOverlay}
            valueText={`${Math.round(bgOpacity * 100)}%`}
            value={bgOpacity}
            min={0}
            max={0.95}
            step={0.05}
            onChange={onOpacityChange}
            peekHandlers={peekHandlers}
            ariaLabel={TRANSLATIONS[language].settings.opacityOverlay}
          />
        </div>
      </div>

      <div className="settings-card settings-editor-card">
        <SettingsHeading icon={<PanelLeft />}>
          {TRANSLATIONS[language].settings.editor}
        </SettingsHeading>
        <p className="settings-card-desc">
          {TRANSLATIONS[language].settings.editorDescription}
        </p>
        <div className="settings-option-stack">
          <SettingsRow
            icon={<PanelLeft />}
            name={TRANSLATIONS[language].settings.tabWidth}
            help={TRANSLATIONS[language].settings.chooseTheHorizontalSizeOfTabsInThe}
          >
            <CustomSelect
              value={tabsWidthMode}
              onChange={(val) => onTabsWidthModeChange(val as 'normal' | 'wide')}
              options={[
                { value: 'normal', label: TRANSLATIONS[language].settings.normal },
                { value: 'wide', label: TRANSLATIONS[language].settings.wide30 },
              ]}
              ariaLabel={TRANSLATIONS[language].settings.tabWidth}
              className="settings-row-select"
            />
          </SettingsRow>

          <SettingsSwitchRow
            icon={<Rows3 />}
            name={TRANSLATIONS[language].settings.tabTitleMarquee}
            help={TRANSLATIONS[language].settings.scrollLongTabTitlesOnHover}
            checked={tabsMarqueeEnabled}
            onToggle={(next) => onTabsMarqueeEnabledChange?.(next)}
          />

          <SettingsSwitchRow
            icon={<Rows3 />}
            name={TRANSLATIONS[language].settings.showLineCounter2}
            help={TRANSLATIONS[language].settings.displayCurrentLineAndColumnInTheEditor}
            checked={showLineCounter}
            onToggle={(next) => onShowLineCounterChange(next)}
          />

          <SettingsSwitchRow
            icon={<Hash />}
            name={TRANSLATIONS[language].settings.lineNumbersGutter}
            help={TRANSLATIONS[language].settings.showLineNumbersOnTheLeftSideOf}
            checked={showLineGutter}
            onToggle={(next) => onShowLineGutterChange(next)}
          />

          <SettingsSwitchRow
            icon={<WrapText />}
            name={TRANSLATIONS[language].settings.wrappedLineGuides}
            help={TRANSLATIONS[language].settings.markWrappedContinuationRowsInTheGutter}
            checked={showWrapGuides}
            onToggle={(next) => onShowWrapGuidesChange(next)}
          />

          <SettingsSwitchRow
            icon={<Map />}
            name={TRANSLATIONS[language].settings.minimap}
            help={TRANSLATIONS[language].settings.showADocumentMinimapForQuickNavigation}
            checked={showMinimap}
            onToggle={(next) => onShowMinimapChange(next)}
          />

          <SettingsSwitchRow
            icon={<Hash />}
            name={TRANSLATIONS[language].settings.wordCounter}
            help={TRANSLATIONS[language].settings.showWordsCharactersAndReadingTimeInThe}
            checked={showWordCounter}
            onToggle={(next) => onShowWordCounterChange(next)}
          />

          <SettingsSwitchRow
            icon={<Keyboard />}
            name={TRANSLATIONS[language].settings.keyboardIndicators}
            help={TRANSLATIONS[language].settings.showCAPSNUMAndINSInTheEditor}
            checked={showKeyboardIndicators}
            onToggle={(next) => onShowKeyboardIndicatorsChange(next)}
          />

          <SettingsSwitchRow
            icon={<Sparkles />}
            name={TRANSLATIONS[language].settings.floatingTextToolbar}
            help={TRANSLATIONS[language].settings.showTheMiniToolbarWhenSelectingTextIn}
            checked={showFloatingToolbar}
            onToggle={(next) => onShowFloatingToolbarChange(next)}
          />

          <SettingsSwitchRow
            icon={<Image />}
            name={TRANSLATIONS[language].settings.imageToolbar}
            help={TRANSLATIONS[language].settings.showAlignmentAndSizeControlsWhenSelectingAn}
            checked={showImageToolbar}
            onToggle={(next) => onShowImageToolbarChange(next)}
          />

          <SettingsSwitchRow
            icon={<LayoutGrid />}
            name={TRANSLATIONS[language].settings.tableToolbar}
            help={TRANSLATIONS[language].settings.showRowColumnAndHeaderControlsWhenEditing}
            checked={showTableToolbar}
            onToggle={(next) => onShowTableToolbarChange(next)}
          />
        </div>
      </div>

      <div className="settings-card settings-toolbar-card">
        <SettingsHeading icon={<SlidersHorizontal />}>
          {TRANSLATIONS[language].settings.toolbar}
        </SettingsHeading>
        <p className="settings-toolbar-help">{TRANSLATIONS[language].settings.checkTheButtonsYouWantInTheToolbar}</p>
        {(() => {
          const hidden = new Set(hiddenToolbarIds.filter((id): id is ToolbarItemDef['id'] => TOOLBAR_ITEMS.some(item => item.id === id)));
          const groups: { key: keyof typeof TRANSLATIONS.en.settings.toolbarGroups; ids: ToolbarItemDef['id'][] }[] = [
            { key: 'editing', ids: ['undo', 'redo', 'copy', 'paste', 'find'] },
            { key: 'text', ids: ['fontFamily', 'fontSize', 'changeCase', 'clearFormat'] },
            { key: 'formatting', ids: ['bold', 'italic', 'underline', 'strike', 'highlight', 'h1', 'h2'] },
            { key: 'listsAndAlignment', ids: ['bullet', 'ordered', 'alignLeft', 'alignCenter', 'alignRight', 'alignJustify'] },
            { key: 'blocks', ids: ['quote', 'code'] },
            { key: 'insert', ids: ['link', 'image', 'table', 'video', 'characters', 'emojis'] },
          ];
          return <>
            <div className="settings-toolbar-summary">
              <span role="status">{fill(TRANSLATIONS[language].settings.inToolbarSizeInMoreValue2, { size: TOOLBAR_ITEMS.length - hidden.size, value2: hidden.size })}</span>
              <button type="button" className="btn btn-ghost" disabled={!hidden.size} onClick={() => onHiddenToolbarIdsChange([])}>
                <RotateCcw size={13} />{TRANSLATIONS[language].settings.showAll}
              </button>
            </div>
            <div className="settings-toolbar-groups">
              {groups.map(group => <fieldset key={group.key}>
                <legend>{TRANSLATIONS[language].settings.toolbarGroups[group.key]}</legend>
                {group.ids.map(id => {
                  const item = TOOLBAR_ITEMS.find(entry => entry.id === id)!;
                  const Icon = item.icon;
                  return <label key={id} className="settings-toolbar-item">
                    <input type="checkbox" checked={!hidden.has(id)} onChange={event => onHiddenToolbarIdsChange(event.target.checked
                      ? hiddenToolbarIds.filter(value => value !== id) : [...hiddenToolbarIds, id])} />
                    <Icon size={15} aria-hidden="true" />
                    <span>{toolbarLabel(item.id, language)}</span>
                  </label>;
                })}
              </fieldset>)}
            </div>
          </>;
        })()}
      </div>

      <div className="settings-card">
        <SettingsHeading icon={<Type />}>
          {TRANSLATIONS[language].settings.editorTypography}
        </SettingsHeading>
        <p className="settings-card-desc">
          {TRANSLATIONS[language].settings.baseFontForTheWholeEditorAppliesTo}
        </p>
        {(() => {
          const activeFont = EDITOR_FONTS.find(f => f.id === (editorFont || DEFAULT_EDITOR_FONT)) || EDITOR_FONTS[0];
          return (
            <>
              <div className="settings-font-options" role="radiogroup" aria-label={TRANSLATIONS[language].settings.editorTypography}>
                {EDITOR_FONTS.map((font, index) => {
                  const isCurrent = (editorFont || DEFAULT_EDITOR_FONT) === font.id;
                  const fontName = (TRANSLATIONS[language].settings.fontNames as Record<string, string>)[font.id] || font.name;
                  const categoryLabel = (TRANSLATIONS[language].settings.fontCategories as Record<string, string>)[font.id] || '';

                  return (
                    <button
                      key={font.id}
                      type="button"
                      role="radio"
                      className={`settings-font-option${isCurrent ? ' is-active' : ''}`}
                      aria-checked={isCurrent}
                      tabIndex={isCurrent ? 0 : -1}
                      onClick={() => onEditorFontChange?.(font.id)}
                      onKeyDown={event => {
                        const direction = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0;
                        if (!direction && event.key !== 'Home' && event.key !== 'End') return;
                        event.preventDefault();
                        const next = event.key === 'Home' ? 0 : event.key === 'End' ? EDITOR_FONTS.length - 1 : (index + direction + EDITOR_FONTS.length) % EDITOR_FONTS.length;
                        onEditorFontChange?.(EDITOR_FONTS[next].id);
                        event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
                      }}
                    >
                      <span className="settings-font-dot" aria-hidden="true" />
                      <span className="settings-font-name" style={{ fontFamily: font.family }}>
                        {fontName}
                      </span>
                      <span className="settings-font-badge">
                        {categoryLabel}
                      </span>
                      <span className="settings-note settings-font-status">
                        {isCurrent ? (TRANSLATIONS[language].settings.active2) : (TRANSLATIONS[language].settings.select)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="settings-font-preview">
                <div className="settings-font-sample" style={{ fontFamily: activeFont.family }}>
                  {activeFont.sample}
                </div>
                <div className="settings-note settings-font-description">
                  {(TRANSLATIONS[language].settings.fontDescriptions as Record<string, string>)[activeFont.id] || ''}
                </div>
              </div>
            </>
          );
        })()}
      </div>
    </>
  );
}
// Lets SettingsSearch expand this tab and index each of its cards.
SettingsAppearanceTab.settingsCards = true;
