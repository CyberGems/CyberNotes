import { useState, type FormEvent } from 'react';
import { UserRound } from 'lucide-react';
import { Language, TRANSLATIONS } from '../languages';

interface Props {
  language: Language;
  initialName?: string | null;
  onSave: (name: string) => void | Promise<void>;
  onSkip: () => void | Promise<void>;
}

export default function WelcomeNameModal({ language, initialName, onSave, onSkip }: Props) {
  const [name, setName] = useState(initialName || '');
  const isSpanish = language === 'es';

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void onSave(name.trim());
  };

  return (
    <div
      className="welcome-name-overlay"
      role="presentation"
      onClick={() => void onSkip()}
    >
      <form
        className="welcome-name-card"
        onSubmit={handleSubmit}
        onClick={event => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-name-title"
      >
        <div className="welcome-name-icon" aria-hidden="true">
          <UserRound size={22} />
        </div>
        <div className="welcome-name-copy">
          <h2 id="welcome-name-title">
            {TRANSLATIONS[language].welcomeName.makeCyberNotesFeelMoreLikeYours}
          </h2>
          <p>
            {TRANSLATIONS[language].welcomeName.chooseTheNameWeShouldUseToGreet}
          </p>
        </div>
        <label className="welcome-name-field">
          <span>{TRANSLATIONS[language].settings.yourName}</span>
          <input
            className="input"
            value={name}
            onChange={event => setName(event.target.value)}
            placeholder={TRANSLATIONS[language].welcomeName.forExampleCarlos}
            autoFocus
            autoComplete="name"
          />
        </label>
        <div className="welcome-name-actions">
          <button type="button" className="btn btn-ghost" onClick={() => void onSkip()}>
            {TRANSLATIONS[language].welcomeName.notNow}
          </button>
          <button type="submit" className="btn btn-primary">
            {TRANSLATIONS[language].welcomeName.saveName}
          </button>
        </div>
      </form>
    </div>
  );
}
