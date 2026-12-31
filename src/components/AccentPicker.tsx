import { Check } from 'lucide-react';
import { TRANSLATIONS, type Language } from '../languages';
import { ACCENTS, type AccentId } from '../themes';
import Tooltip from './Tooltip';

interface AccentPickerProps {
  language: Language;
  accent: AccentId;
  onAccentChange?: (accent: AccentId) => void;
}

export default function AccentPicker({ language, accent, onAccentChange }: AccentPickerProps) {
  return (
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
  );
}
