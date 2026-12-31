import { logError, logWarn } from './utils/logging';
import { useState, useEffect, useCallback, useRef } from 'react';
import { ThemeId } from './types';
import { applyThemeVars, normalizeThemeId, normalizeAccentId, resolveStoredColorIntensity, COLOR_INTENSITY_SCALE, DEFAULT_COLOR_INTENSITY, type AccentId } from './themes';
import { applyEditorFont, DEFAULT_EDITOR_FONT } from './fonts';
import { Language, resolveLanguage } from './languages';
import LockScreen from './components/LockScreen';
import MainApp from './components/MainApp';
import AppLoader from './components/AppLoader';
import StickyNoteApp from './components/StickyNoteApp';
import WelcomeNameModal from './components/WelcomeNameModal';
import OnboardingModal from './components/OnboardingModal';
import GlobalErrorToast from './components/GlobalErrorToast';
import { formatDisplayName } from './components/WelcomeGreeting';

type AppView = 'loading' | 'lock' | 'app';

export default function App() {
  const stickyNoteId = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('sticky') : null;

  // The sticky-note window is a different surface with its own component. Keep
  // it in a wrapper so the shell's hooks are never called conditionally.
  return stickyNoteId ? <StickyNoteApp noteId={stickyNoteId} /> : <AppShell />;
}

function AppShell() {
  const [view, setView] = useState<AppView>('loading');
  const [theme, setTheme] = useState<ThemeId>(() => normalizeThemeId(document.documentElement.dataset.theme));
  const [accent, setAccent] = useState<AccentId>('cyan');
  const [colorIntensity, setColorIntensity] = useState(DEFAULT_COLOR_INTENSITY);
  const [language, setLanguage] = useState<Language>(() => resolveLanguage(document.documentElement.lang));
  const [bgImage, setBgImage] = useState<string | null>(null);
  const [glassBlur, setGlassBlur] = useState(0);
  const [bgOpacity, setBgOpacity] = useState(0.5);
  const [privacyShield, setPrivacyShield] = useState(false);
  const [autoLockMinutes, setAutoLockMinutes] = useState(0);
  const [hasPassword, setHasPassword] = useState(false);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [showWelcomeNameSetup, setShowWelcomeNameSetup] = useState(false);
  const [onboardingPending, setOnboardingPending] = useState(false);
  const [showOnboardingPreview, setShowOnboardingPreview] = useState(false);

  const lastActivityRef = useRef<number>(Date.now());
  const hasPasswordRef = useRef<boolean>(false);
  const autoLockMinutesRef = useRef<number>(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockPreparationRef = useRef<(() => Promise<void>) | null>(null);
  const lockInProgressRef = useRef(false);

  hasPasswordRef.current = hasPassword;
  autoLockMinutesRef.current = autoLockMinutes;

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (view !== 'app' || onboardingPending) return;
    const show = () => { setShowOnboardingPreview(true); };
    window.__CYBERNOTES_SHOW_ONBOARDING_PREVIEW__ = show;
    return () => {
      if (window.__CYBERNOTES_SHOW_ONBOARDING_PREVIEW__ === show) delete window.__CYBERNOTES_SHOW_ONBOARDING_PREVIEW__;
    };
  }, [view, onboardingPending]);

  const registerLockPreparation = useCallback((handler: () => Promise<void>) => {
    lockPreparationRef.current = handler;
    return () => {
      if (lockPreparationRef.current === handler) {
        lockPreparationRef.current = null;
      }
    };
  }, []);

  const handleLock = useCallback(async () => {
    if (lockInProgressRef.current) return;
    lockInProgressRef.current = true;
    try {
      await lockPreparationRef.current?.();
      // Drafts are durable before MainApp is unmounted, so the locked view
      // must not wait for an editor dialog that no longer exists.
      await window.cyberNotesAPI.setUnsavedChanges(false);
      setPrivacyShield(false);
      setView('lock');
      await window.cyberNotesAPI.setSessionLocked(true);
    } finally {
      lockInProgressRef.current = false;
    }
  }, []);

  const pendingAppearanceMigration = useRef(false);
  const handleUnlock = useCallback(async () => {
    if (pendingAppearanceMigration.current || await window.cyberNotesAPI.encryptionStatus()) {
      window.location.reload();
      return;
    }
    lastActivityRef.current = Date.now();
    setPrivacyShield(false);
    setView('app');
  }, []);

  // Cargar tema, intensidad, auto-bloqueo y estado de contraseña guardados
  useEffect(() => {
    const init = async () => {
      try {
        const [s, systemUserName] = await Promise.all([
          window.cyberNotesAPI.getSettings([
            'theme', 'accent', 'colorIntensity', 'colorIntensityVersion', 'language',
            'bg_image', 'glass_blur', 'bg_opacity',
            'auto_lock_minutes', 'editor_font',
            'welcome_name', 'welcome_name_prompt_dismissed', 'onboarding_pending',
          ]),
          window.cyberNotesAPI.getUserName().catch(() => null),
        ]);
        
        const t = normalizeThemeId(s.theme);
        const i = resolveStoredColorIntensity(s.colorIntensity, s.colorIntensityVersion);
        const l = s.language ? (s.language as Language) : 'en';
        const autoLock = s.auto_lock_minutes ? parseInt(s.auto_lock_minutes) : 0;

        setAccent(normalizeAccentId(s.accent));
        setTheme(t);
        setColorIntensity(i);
        setLanguage(l);
        const hasCustomName = s.welcome_name !== null;
        setDisplayName(hasCustomName ? s.welcome_name : formatDisplayName(systemUserName));
        setOnboardingPending(s.onboarding_pending === 'true');
        setShowWelcomeNameSetup(s.onboarding_pending !== 'true' && !hasCustomName && s.welcome_name_prompt_dismissed !== 'true');
        setAutoLockMinutes(Number.isFinite(autoLock) ? autoLock : 0);
        applyThemeVars(t, i, s.accent);
        // Locked profiles expose appearance for rendering only. Reread the
        // authenticated settings after unlock before persisting a migration.
        const locked = await window.cyberNotesAPI.isSessionLocked();
        const migrateTheme = !!s.theme && s.theme !== t;
        const migrateIntensity = s.colorIntensityVersion !== COLOR_INTENSITY_SCALE;
        pendingAppearanceMigration.current = locked && (migrateTheme || migrateIntensity);
        if (!locked && migrateTheme) {
          void window.cyberNotesAPI.setSetting('theme', t).catch(error => {
            logWarn('Could not save the migrated theme:', error);
          });
        }
        if (!locked && migrateIntensity) {
          void Promise.all([
            window.cyberNotesAPI.setSetting('colorIntensity', String(i)),
            window.cyberNotesAPI.setSetting('colorIntensityVersion', COLOR_INTENSITY_SCALE),
          ]).catch(error => {
            logWarn('Could not save the migrated color intensity:', error);
          });
        }
        applyEditorFont(s.editor_font || DEFAULT_EDITOR_FONT);
        if (s.bg_image) setBgImage(s.bg_image);
        if (s.glass_blur) setGlassBlur(parseFloat(s.glass_blur));
        if (s.bg_opacity) setBgOpacity(parseFloat(s.bg_opacity));

        const hp = await window.cyberNotesAPI.hasPassword();
        setHasPassword(hp);
        if (hp && await window.cyberNotesAPI.isSessionLocked()) {
          setView('lock');
        } else {
          setView('app');
        }
      } catch (err) {
        logError('Init error:', err);
        setView('lock');
      }
    };
    init();
  }, []);

  // Sincronización de eventos de bloqueo forzado y escudo de privacidad
  useEffect(() => {
    const offForceLock = window.cyberNotesAPI.onForceLock(() => {
      handleLock();
    });

    const offShieldEnable = window.cyberNotesAPI.onShieldEnable?.(() => {
      if (hasPasswordRef.current) {
        setPrivacyShield(true);
      }
    });

    const offShieldDisable = window.cyberNotesAPI.onShieldDisable?.(() => {
      setPrivacyShield(false);
    });

    const offSettingChanged = window.cyberNotesAPI.onSettingChanged?.((data) => {
      if (data.key === 'password_hash') {
        const hp = data.value === 'set';
        setHasPassword(hp);
      } else if (data.key === 'auto_lock_minutes') {
        const mins = parseInt(data.value) || 0;
        setAutoLockMinutes(mins);
      }
    });

    return () => {
      offForceLock();
      if (offShieldEnable) offShieldEnable();
      if (offShieldDisable) offShieldDisable();
      if (offSettingChanged) offSettingChanged();
    };
  }, [handleLock]);

  // Detección síncrona de visibilidad y foco (Wall-clock check)
  useEffect(() => {
    const checkIdleAndLock = () => {
      if (hasPasswordRef.current && autoLockMinutesRef.current > 0) {
        const elapsed = Date.now() - lastActivityRef.current;
        if (elapsed >= autoLockMinutesRef.current * 60 * 1000) {
          handleLock();
          return true;
        }
      }
      return false;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (hasPasswordRef.current) {
          setPrivacyShield(true);
        }
      } else if (document.visibilityState === 'visible') {
        const locked = checkIdleAndLock();
        if (!locked) {
          setPrivacyShield(false);
        }
      }
    };

    const handleFocus = () => {
      const locked = checkIdleAndLock();
      if (!locked) {
        setPrivacyShield(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [handleLock]);

  // Temporizador de actividad del usuario en primer plano
  useEffect(() => {
    if (view !== 'app' || !hasPassword || autoLockMinutes <= 0) {
      if (timerRef.current) clearTimeout(timerRef.current);
      return;
    }

    let lastReset = 0;
    const resetTimer = () => {
      const now = Date.now();
      lastActivityRef.current = now;
      if (now - lastReset >= 1000) {
        lastReset = now;
        window.cyberNotesAPI.reportActivity();
      }
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        handleLock();
      }, autoLockMinutes * 60 * 1000);
    };

    const events = ['mousedown', 'mousemove', 'keydown', 'wheel', 'touchstart'];
    events.forEach(e => window.addEventListener(e, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      events.forEach(e => window.removeEventListener(e, resetTimer));
    };
  }, [view, hasPassword, autoLockMinutes, handleLock]);

  const handleThemeChange = useCallback(async (t: ThemeId) => {
    setTheme(t);
    applyThemeVars(t, colorIntensity, accent);
    await window.cyberNotesAPI.setSetting('theme', t);
  }, [colorIntensity, accent]);

  const handleIntensityChange = useCallback(async (v: number) => {
    setColorIntensity(v);
    applyThemeVars(theme, v, accent);
    await window.cyberNotesAPI.setSetting('colorIntensity', v.toString());
    await window.cyberNotesAPI.setSetting('colorIntensityVersion', COLOR_INTENSITY_SCALE);
  }, [theme, accent]);

  const handleAccentChange = useCallback(async (value: AccentId) => {
    setAccent(value);
    applyThemeVars(theme, colorIntensity, value);
    await window.cyberNotesAPI.setSetting('accent', value);
  }, [theme, colorIntensity]);

  const handleLanguageChange = useCallback(async (lang: Language) => {
    setLanguage(lang);
    await window.cyberNotesAPI.setSetting('language', lang);
  }, []);

  const handleWelcomeNameSave = useCallback(async (name: string) => {
    const trimmedName = name.trim();
    setDisplayName(trimmedName || null);
    setShowWelcomeNameSetup(false);
    await window.cyberNotesAPI.setSetting('welcome_name', trimmedName);
    await window.cyberNotesAPI.setSetting('welcome_name_prompt_dismissed', 'true');
  }, []);

  const handleWelcomeNameSkip = useCallback(async () => {
    setShowWelcomeNameSetup(false);
    await window.cyberNotesAPI.setSetting('welcome_name_prompt_dismissed', 'true');
  }, []);

  const handleDisplayNameChange = useCallback(async (name: string) => {
    const trimmedName = name.trim();
    setDisplayName(trimmedName || null);
    await window.cyberNotesAPI.setSetting('welcome_name', trimmedName);
    await window.cyberNotesAPI.setSetting('welcome_name_prompt_dismissed', 'true');
  }, []);

  const handleAutoLockChange = useCallback(async (v: number) => {
    setAutoLockMinutes(v);
    await window.cyberNotesAPI.setSetting('auto_lock_minutes', v.toString());
  }, []);

  if (view === 'loading') {
    return <AppLoader language={language} />;
  }

  if (view === 'lock') {
    return (
      <>
        <LockScreen
          language={language}
          onUnlock={handleUnlock}
          bgImage={bgImage}
          glassBlur={glassBlur}
          bgOpacity={bgOpacity}
        />
        <GlobalErrorToast language={language} />
      </>
    );
  }

  if (onboardingPending) return <OnboardingModal alreadyProtected={hasPassword} initialLanguage={language} initialTheme={theme} accent={accent} colorIntensity={colorIntensity} />;

  return (
    <>
      <MainApp
        language={language}
        displayName={displayName}
        onDisplayNameChange={handleDisplayNameChange}
        onLanguageChange={handleLanguageChange}
        accent={accent}
        onAccentChange={handleAccentChange}
        currentTheme={theme}
        onThemeChange={handleThemeChange}
        colorIntensity={colorIntensity}
        onIntensityChange={handleIntensityChange}
        onLock={handleLock}
        onRegisterLockPreparation={registerLockPreparation}
        autoLockMinutes={autoLockMinutes}
        onAutoLockChange={handleAutoLockChange}
        hasPassword={hasPassword}
      />
      {showWelcomeNameSetup && (
        <WelcomeNameModal
          language={language}
          initialName={displayName}
          onSave={handleWelcomeNameSave}
          onSkip={handleWelcomeNameSkip}
        />
      )}
      {showOnboardingPreview && <OnboardingModal initialLanguage={language} initialTheme={theme} accent={accent} colorIntensity={colorIntensity} onClosePreview={() => setShowOnboardingPreview(false)} />}
      {privacyShield && (
        <AppLoader isShield={true} language={language} />
      )}
      <GlobalErrorToast language={language} />
    </>
  );
}
