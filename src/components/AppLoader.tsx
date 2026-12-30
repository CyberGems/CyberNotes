import { Language, TRANSLATIONS } from '../languages';
import { zVar } from '../utils/zLayers';
import BrandIcon from './BrandIcon';

interface AppLoaderProps {
  language?: Language;
  isShield?: boolean;
  message?: string;
}

export default function AppLoader({ language = 'en', isShield = false, message }: AppLoaderProps) {
  const defaultMessage = isShield
    ? (TRANSLATIONS[language].loader.restoringSession)
    : (TRANSLATIONS[language].loader.starting);

  const displayMessage = message || defaultMessage;

  return (
    <div
      role="status"
      aria-busy="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: zVar('confirm-modal'),
        background: 'var(--loader-bg, radial-gradient(ellipse at 50% 45%, color-mix(in srgb, var(--accent, #00d4ff) 16%, transparent) 0%, color-mix(in srgb, var(--bg-app, #0c0c12) 96%, transparent) 55%, var(--loader-edge, #08090e) 100%))',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        userSelect: 'none',
        pointerEvents: 'all',
        overflow: 'hidden',
      }}
    >
      {/* Top drag strip so user can move window during loading */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 'var(--titlebar-height, 38px)',
          WebkitAppRegion: 'drag',
        } as React.CSSProperties}
      />

      <div
        className="app-loader-content"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        {/* Logo Container with Orbit Ring */}
        <div style={{ position: 'relative', width: 84, height: 84, minWidth: 84, minHeight: 84, flex: '0 0 84px', aspectRatio: '1 / 1', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
          {/* Glowing orbital ring */}
          <div
            className="app-loader-ring"
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              border: '2px solid var(--loader-ring-track, rgba(255, 255, 255, 0.06))',
              borderTopColor: 'var(--accent, #00d4ff)',
              borderRightColor: 'color-mix(in srgb, var(--accent, #00d4ff) 35%, transparent)',
            }}
          />

          {/* Secondary faint counter-orbit ring */}
          <div
            className="app-loader-ring-secondary"
            style={{
              position: 'absolute',
              inset: 6,
              borderRadius: '50%',
              border: '1px dashed color-mix(in srgb, var(--accent-light, #7ce8ff) 35%, transparent)',
            }}
          />

          {/* App Icon */}
          <BrandIcon size={52} className="app-loader-icon" />
        </div>

        {/* Title */}
        <div
          style={{
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: '-0.02em',
            color: 'var(--text-primary, #f8fafc)',
            marginBottom: 6,
          }}
        >
          <span className="branding-prefix" style={{ fontWeight: 600, opacity: 0.84 }}>Cyber</span>
          <span className="branding-suffix" style={{ color: 'var(--brand-wordmark-suffix, var(--text-primary, #f8fafc))' }}>Notes</span>
        </div>

        {/* Subtitle / Status message */}
        <div
          style={{
            fontSize: 12,
            fontWeight: 500,
            color: 'var(--text-muted, #94a3b8)',
            letterSpacing: '0.03em',
            marginBottom: 18,
            minHeight: 18,
          }}
        >
          {displayMessage}
        </div>

        {/* Modern Indeterminate Runner Bar */}
        <div
          style={{
            width: 140,
            height: 3,
            borderRadius: 999,
            background: 'var(--loader-track, rgba(255, 255, 255, 0.08))',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <div
            className="app-loader-runner"
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              background: 'linear-gradient(90deg, transparent, var(--accent, #00d4ff), var(--accent-light, #7ce8ff), transparent)',
              boxShadow: '0 0 10px var(--accent-glow, rgba(0, 212, 255, 0.6))',
              borderRadius: 999,
            }}
          />
        </div>
      </div>
    </div>
  );
}
