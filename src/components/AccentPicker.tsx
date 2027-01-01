import { Check } from 'lucide-react';
import { TRANSLATIONS, type Language } from '../languages';
import { ACCENTS, getAccentSwatchColor, type AccentId } from '../themes';
import type { ThemeId } from '../types';
import Tooltip from './Tooltip';

interface AccentPickerProps {
  language: Language;
  theme: ThemeId;
  intensity: number;
  accent: AccentId;
  onAccentChange?: (accent: AccentId) => void;
  onPreview?: (target: HTMLElement) => void;
}

export default function AccentPicker({ language, theme, intensity, accent, onAccentChange, onPreview }: AccentPickerProps) {
  return (
    <div className="settings-accent-options" role="group" aria-label={TRANSLATIONS[language].settings.accent}>
      {ACCENTS.map(option => (
        <Tooltip key={option.id} placement="top" label={TRANSLATIONS[language].settings.accentNames[option.id]}>
          <button type="button" className="settings-accent-option"
            aria-pressed={accent === option.id}
            aria-label={TRANSLATIONS[language].settings.accentNames[option.id]}
            onClick={(event) => {
              onPreview?.(event.currentTarget);
              onAccentChange?.(option.id);
            }}>
            <span className="settings-accent-swatch" style={{ background: getAccentSwatchColor(theme, intensity, option.id) }} aria-hidden="true">
              {accent === option.id && <Check size={14} />}
            </span>
          </button>
        </Tooltip>
      ))}
    </div>
  );
}
