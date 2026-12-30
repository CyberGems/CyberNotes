import { logError } from '../utils/logging';
import { Component, type ReactNode } from 'react';
import { TRANSLATIONS, resolveLanguage } from '../languages';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/** Red de seguridad: un error de render no debe dejar la ventana en negro. */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown): void {
    logError('[CyberNotes] Uncaught render error:', error);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    // El idioma elegido por el usuario (App lo refleja en <html lang>) manda
    // sobre el del sistema; el catálogo completo cubre los seis idiomas.
    const lang = resolveLanguage(
      typeof document !== 'undefined' ? document.documentElement.lang : undefined,
      typeof navigator !== 'undefined' ? navigator.language : undefined,
    );
    const strings = TRANSLATIONS[lang].errors;
    const t = { title: strings.boundaryTitle, message: strings.boundaryMessage, retry: strings.boundaryRetry };
    return (
      <div
        role="alert"
        style={{
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          padding: 32,
          textAlign: 'center',
          background: 'var(--bg-app, #08090e)',
          color: 'var(--text-primary, #f8fafc)',
        }}
      >
        <div style={{ fontSize: 18, fontWeight: 700 }}>{t.title}</div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary, #a0a6b8)', maxWidth: 420 }}>{t.message}</div>
        <button
          type="button"
          onClick={this.handleReload}
          style={{
            marginTop: 8,
            padding: '8px 20px',
            borderRadius: 8,
            border: '1px solid var(--accent, #6366f1)',
            background: 'var(--accent-dim, rgba(99,102,241,0.15))',
            color: 'var(--accent-light, #a5b4fc)',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {t.retry}
        </button>
      </div>
    );
  }
}
