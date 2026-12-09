import { ArrowDown } from 'lucide-react';
import { TRANSLATIONS, fill, type Language } from '../languages';
import Tooltip from './Tooltip';

export default function TitleBarUpdateButton({ language, version, onClick }: {
  language: Language;
  version?: string | null;
  onClick?: () => void;
}) {
  if (!version) return null;
  // One catalog key carries the whole sentence, so the tooltip and the accessible
  // name can never drift from each other or from the other titlebars.
  const label = fill(TRANSLATIONS[language].updater.titleBarButton, { version });

  return (
    <Tooltip label={label} placement="bottom">
      <button type="button" className="titlebar-update-button" aria-label={label} onClick={onClick}>
        <ArrowDown size={14} strokeWidth={2.4} aria-hidden="true" />
      </button>
    </Tooltip>
  );
}
