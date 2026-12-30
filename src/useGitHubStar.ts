import { logError } from './utils/logging';
import { useState } from 'react';
import { Language, TRANSLATIONS } from './languages';

type StarState = 'idle' | 'busy' | 'starred' | 'opened' | 'error';

const STAR_LABEL_KEYS: Record<StarState, 'githubStarIdle' | 'githubStarBusy' | 'githubStarStarred' | 'githubStarOpened' | 'githubStarError'> = {
  idle: 'githubStarIdle',
  busy: 'githubStarBusy',
  starred: 'githubStarStarred',
  opened: 'githubStarOpened',
  error: 'githubStarError',
};

export function useGitHubStar(request: () => Promise<string>, language: Language) {
  const [state, setState] = useState<StarState>('idle');
  const giveStar = async () => {
    if (state === 'busy') return;
    setState('busy');
    try { setState(await request() === 'starred' ? 'starred' : 'opened'); }
    catch (error) { logError(error); setState('error'); }
  };
  return { giveStar, starState: state, starLabel: TRANSLATIONS[language].about[STAR_LABEL_KEYS[state]] };
}
