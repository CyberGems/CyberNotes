import { Check, Droplets, Hash, Image, Keyboard, LayoutGrid, Map, Palette, PanelLeft, RotateCcw, Rows3, SlidersHorizontal, Sparkles, Trash2, Type, WrapText } from 'lucide-react';
import { TRANSLATIONS, fill, type Language } from '../languages';
import { ACCENTS, THEMES, getThemeVars, isColorfulTheme, type AccentId } from '../themes';
import { DEFAULT_EDITOR_FONT, EDITOR_FONTS, type EditorFontId } from '../fonts';
import { TOOLBAR_ITEMS, toolbarLabel, type ToolbarItemDef } from './NoteEditor';
import type { ThemeId } from '../types';
import CustomSelect from './CustomSelect';
import ThemePreview from './ThemePreview';
import Tooltip from './Tooltip';
import { SettingsHeading, SettingsOptionCopy, SettingsSliderRow, SettingsSwitchRow } from './SettingsPrimitives';
import { SettingsSearchGroup } from './SettingsSearch';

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
}: SettingsAppearanceTabProps) {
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
              const palette = getThemeVars(theme.id, colorIntensity, accent);
              const index = THEMES.findIndex((entry) => entry.id === theme.id);
              const themeName = (TRANSLATIONS[language].settings.themeNames as Record<string, string>)[theme.id] || theme.name;
              return (
                <button type="button" key={theme.id} role="radio" aria-checked={isCurrent}
                  aria-labelledby={`settings-theme-${theme.id}`}
                  tabIndex={isCurrent ? 0 : -1}
                  className={`settings-theme-option${isCurrent ? ' is-active' : ''}`}
                  onClick={() => onThemeChange(theme.id)}
                  onKeyDown={event => {
                    const direction = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0;
                    if (!direction && event.key !== 'Home' && event.key !== 'End') return;
                    event.preventDefault();
                    const next = event.key === 'Home' ? 0 : event.key === 'End' ? THEMES.length - 1 : (index + direction + THEMES.length) % THEMES.length;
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
          <div className="settings-accent-options" role="group" aria-label={TRANSLATIONS[language].settings.accent}>
            {ACCENTS.map(option => (
              <Tooltip key={option.id} placement="top" label={TRANSLATIONS[language].settings.accentNames[option.id]}>
                <button type="button" className="settings-accent-option"
                  aria-pressed={accent === option.id}
                  aria-label={TRANSLATIONS[language].settings.accentNames[option.id]}
                  onClick={() => onAccentChange?.(option.id)}>
                  <span className="settings-accent-swatch" style={{ background: option.color }} aria-hidden="true">
                    {accent === option.id && <Check size={14} />}
                  </span>
                </button>
              </Tooltip>
            ))}
          </div>
      </div>

      <div className="settings-card">
          <SettingsHeading icon={<Droplets />}>
            {TRANSLATIONS[language].settings.intensity}
          </SettingsHeading>
          <p className="settings-card-desc">
            {TRANSLATIONS[language].settings.intensityDescription}
          </p>
        <div style={{
          opacity: isColorfulTheme(currentTheme) ? 1 : 0.4,
          pointerEvents: isColorfulTheme(currentTheme) ? 'auto' : 'none',
          transition: 'opacity var(--transition)',
        }}>
          <SettingsSliderRow
            label={TRANSLATIONS[language].settings.intensity2}
            valueText={`${colorIntensity}%`}
            value={colorIntensity}
            min={0}
            max={100}
            step={5}
            onChange={onIntensityChange}
            ariaLabel={TRANSLATIONS[language].settings.intensity2}
            minLabel={TRANSLATIONS[language].settings.intensitySoft}
            maxLabel={TRANSLATIONS[language].settings.vibrant}
          />
          {!isColorfulTheme(currentTheme) && (
            <div className="settings-note" style={{ marginTop: 8, fontStyle: 'italic' }}>
              {fill(TRANSLATIONS[language].settings.notApplicableFor, {
                theme: (TRANSLATIONS[language].settings.themeNames as Record<string, string>)[currentTheme],
              })}
            </div>
          )}
        </div>
      </div>

      <div className="settings-card">
          <SettingsHeading icon={<Image />}>
            {TRANSLATIONS[language].settings.customBg}
          </SettingsHeading>
          <p className="settings-card-desc">
            {TRANSLATIONS[language].settings.customBgDescription}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <div style={{
                width: 80,
                height: 50,
                borderRadius: 8,
                background: bgImage ? `url("${bgImage}")` : 'var(--bg-surface)',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                border: '1px solid var(--border)',
                flexShrink: 0
              }} />
              <div className="settings-row-actions" style={{ flex: 1, display: 'flex', gap: 8 }}>
                <button 
                  className="btn btn-primary" 
                  style={{ flex: 1, fontSize: 12 }}
                  onClick={async () => {
                    const url = await window.cyberNotesAPI.selectAndSaveImage();
                    if (url) onBgImageChange(url);
                  }}
                >
                  {TRANSLATIONS[language].settings.changeImage2}
                </button>
                {bgImage && (
                  <Tooltip label={TRANSLATIONS[language].settings.removeBackgroundImage} placement="top">
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ padding: '8px 12px' }}
                      aria-label={TRANSLATIONS[language].settings.removeBackgroundImage}
                      onClick={() => onBgImageChange(null)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </Tooltip>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <SettingsSliderRow
                label={TRANSLATIONS[language].settings.glassBlurEffect}
                valueText={`${glassBlur}px`}
                value={glassBlur}
                min={0}
                max={40}
                step={1}
                onChange={onBlurChange}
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
                ariaLabel={TRANSLATIONS[language].settings.opacityOverlay}
              />
            </div>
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
          <div className="settings-option-row">
            <SettingsOptionCopy icon={<PanelLeft />}>
              <span className="settings-row-name">
                {TRANSLATIONS[language].settings.tabWidth}
              </span>
              <span className="settings-row-help">
                {TRANSLATIONS[language].settings.chooseTheHorizontalSizeOfTabsInThe}
              </span>
            </SettingsOptionCopy>
            <CustomSelect
              value={tabsWidthMode}
              onChange={(val) => onTabsWidthModeChange(val as 'normal' | 'wide')}
              options={[
                { value: 'normal', label: TRANSLATIONS[language].settings.normal },
                { value: 'wide', label: TRANSLATIONS[language].settings.wide30 },
              ]}
              ariaLabel={TRANSLATIONS[language].settings.tabWidth}
              className="settings-option-select"
            />
          </div>

          <SettingsSwitchRow
            icon={<Rows3 />}
            name={TRANSLATIONS[language].settings.tabTitleMarquee}
            help={TRANSLATIONS[language].settings.scrollLongTabTitlesOnHover}
            checked={tabsMarqueeEnabled}
            onToggle={(next) => onTabsMarqueeEnabledChange?.(next)}
            className="settings-option-row"
          />

          <SettingsSwitchRow
            icon={<Rows3 />}
            name={TRANSLATIONS[language].settings.showLineCounter2}
            help={TRANSLATIONS[language].settings.displayCurrentLineAndColumnInTheEditor}
            checked={showLineCounter}
            onToggle={(next) => onShowLineCounterChange(next)}
            className="settings-option-row"
          />

          <SettingsSwitchRow
            icon={<Hash />}
            name={TRANSLATIONS[language].settings.lineNumbersGutter}
            help={TRANSLATIONS[language].settings.showLineNumbersOnTheLeftSideOf}
            checked={showLineGutter}
            onToggle={(next) => onShowLineGutterChange(next)}
            className="settings-option-row"
          />

          <SettingsSwitchRow
            icon={<WrapText />}
            name={TRANSLATIONS[language].settings.wrappedLineGuides}
            help={TRANSLATIONS[language].settings.markWrappedContinuationRowsInTheGutter}
            checked={showWrapGuides}
            onToggle={(next) => onShowWrapGuidesChange(next)}
            className="settings-option-row"
          />

          <SettingsSwitchRow
            icon={<Map />}
            name={TRANSLATIONS[language].settings.minimap}
            help={TRANSLATIONS[language].settings.showADocumentMinimapForQuickNavigation}
            checked={showMinimap}
            onToggle={(next) => onShowMinimapChange(next)}
            className="settings-option-row"
          />

          <SettingsSwitchRow
            icon={<Hash />}
            name={TRANSLATIONS[language].settings.wordCounter}
            help={TRANSLATIONS[language].settings.showWordsCharactersAndReadingTimeInThe}
            checked={showWordCounter}
            onToggle={(next) => onShowWordCounterChange(next)}
            className="settings-option-row"
          />

          <SettingsSwitchRow
            icon={<Keyboard />}
            name={TRANSLATIONS[language].settings.keyboardIndicators}
            help={TRANSLATIONS[language].settings.showCAPSNUMAndINSInTheEditor}
            checked={showKeyboardIndicators}
            onToggle={(next) => onShowKeyboardIndicatorsChange(next)}
            className="settings-option-row"
          />

          <button type="button" role="switch" aria-checked={showFloatingToolbar} className="settings-option-row settings-toolbar-switch" onClick={() => onShowFloatingToolbarChange(!showFloatingToolbar)}>
            <SettingsOptionCopy icon={<Sparkles />}>
              <span className="settings-row-name">
                {TRANSLATIONS[language].settings.floatingTextToolbar}
              </span>
              <span className="settings-row-help">
                {TRANSLATIONS[language].settings.showTheMiniToolbarWhenSelectingTextIn}
              </span>
            </SettingsOptionCopy>
            <div className={`custom-switch ${showFloatingToolbar ? 'active' : ''}`} />
          </button>
          <button type="button" role="switch" aria-checked={showImageToolbar} className="settings-option-row settings-toolbar-switch" onClick={() => onShowImageToolbarChange(!showImageToolbar)}>
            <SettingsOptionCopy icon={<Image />}>
              <span className="settings-row-name">
                {TRANSLATIONS[language].settings.imageToolbar}
              </span>
              <span className="settings-row-help">
                {TRANSLATIONS[language].settings.showAlignmentAndSizeControlsWhenSelectingAn}
              </span>
            </SettingsOptionCopy>
            <div className={`custom-switch ${showImageToolbar ? 'active' : ''}`} />
          </button>
          <button type="button" role="switch" aria-checked={showTableToolbar} className="settings-option-row settings-toolbar-switch" onClick={() => onShowTableToolbarChange(!showTableToolbar)}>
            <SettingsOptionCopy icon={<LayoutGrid />}>
              <span className="settings-row-name">
                {TRANSLATIONS[language].settings.tableToolbar}
              </span>
              <span className="settings-row-help">
                {TRANSLATIONS[language].settings.showRowColumnAndHeaderControlsWhenEditing}
              </span>
            </SettingsOptionCopy>
            <div className={`custom-switch ${showTableToolbar ? 'active' : ''}`} />
          </button>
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
              <div role="radiogroup" aria-label={TRANSLATIONS[language].settings.editorTypography} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {EDITOR_FONTS.map((font, index) => {
                  const isCurrent = (editorFont || DEFAULT_EDITOR_FONT) === font.id;
                  const fontName = (TRANSLATIONS[language].settings.fontNames as Record<string,string>)[font.id] || font.name;
                  const categoryLabel = (TRANSLATIONS[language].settings.fontCategories as Record<string,string>)[font.id] || '';

                  return (
                    <button
                      key={font.id}
                      type="button"
                      role="radio"
                      className="settings-font-option"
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
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: 'var(--radius-md)',
                        border: isCurrent ? '1px solid var(--accent)' : '1px solid var(--border)',
                        background: isCurrent ? 'var(--accent-dim)' : 'var(--bg-surface)',
                        boxShadow: isCurrent ? '0 0 10px var(--accent-glow)' : 'none',
                        cursor: 'pointer',
                        textAlign: 'left',
                        transition: 'all var(--transition)',
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          width: 8,
                          height: 8,
                          flexShrink: 0,
                          borderRadius: '50%',
                          background: isCurrent ? 'var(--accent-light)' : 'transparent',
                          border: isCurrent ? 'none' : '1px solid var(--text-muted)',
                          boxShadow: isCurrent ? '0 0 6px var(--accent-glow)' : 'none',
                        }}
                      />
                      <span className="settings-font-name" style={{
                        flex: 1,
                        minWidth: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        fontFamily: font.family,
                        fontSize: 14,
                        fontWeight: 600,
                        color: 'var(--text-primary)',
                      }}>
                        {fontName}
                      </span>
                      <span style={{
                        flexShrink: 0,
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: 4,
                        background: isCurrent ? 'var(--accent)' : 'rgba(255, 255, 255, 0.08)',
                        color: isCurrent ? 'var(--text-on-accent)' : 'var(--text-muted)',
                        letterSpacing: '0.04em',
                      }}>
                        {categoryLabel}
                      </span>
                      <span className="settings-note" style={{ flexShrink: 0 }}>
                        {isCurrent ? (TRANSLATIONS[language].settings.active2) : (TRANSLATIONS[language].settings.select)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div style={{
                marginTop: 10,
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border)',
                background: 'var(--inset-bg, rgba(0, 0, 0, 0.25))',
              }}>
                <div style={{
                  fontFamily: activeFont.family,
                  fontSize: 16,
                  color: 'var(--text-primary)',
                }}>
                  {activeFont.sample}
                </div>
                <div className="settings-note" style={{ lineHeight: 1.4, marginTop: 6 }}>
                  {(TRANSLATIONS[language].settings.fontDescriptions as Record<string,string>)[activeFont.id] || ''}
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
