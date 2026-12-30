import { logError, logWarn } from '../utils/logging';
import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { Rocket, X, RefreshCw, Sparkles, ExternalLink } from 'lucide-react';
import { Language, TRANSLATIONS } from '../languages';
import type { PendingUpdate, UpdateStatus } from '../types';
import Tooltip from './Tooltip';

const SKIP_KEY = 'cybernotes_skipped_update_version';
const PREVIEW_KEY = 'cybernotes_update_preview_enabled';
const PREVIEW_VERSION = '0.0.0-preview';
const PREVIEW_SIZE_BYTES = 92000000;
const RELEASES_REPO = 'CyberGems/CyberNotes';

function readPreviewEnabled(): boolean {
  try { return localStorage.getItem(PREVIEW_KEY) === 'true'; }
  catch { return false; }
}

function readSkippedVersion(): string | null {
  try {
    return localStorage.getItem(SKIP_KEY);
  } catch {
    return null;
  }
}

/** Recorta el cuerpo del release al idioma de la UI (réplica del piloto de CyberClock). */
export function extractReleaseSection(markdown: string, language: Language): string {
  if (!markdown) return '';
  if (language === 'es') {
    // Bloque <details> en español de la plantilla bilingüe.
    const m = markdown.match(/<details>[\s\S]*?<summary>[\s\S]*?(?:espa\u00f1ol|spanish)[\s\S]*?<\/summary>([\s\S]*?)<\/details>/i);
    const content = m?.[1]?.trim();
    if (content) return content;
  }
  // Inglés (o releases antiguos sin bloque ES): quitar los details en español
  // para no mezclar idiomas en el aviso.
  return markdown.replace(/<details>[\s\S]*?<summary>[\s\S]*?(?:espa\u00f1ol|spanish)[\s\S]*?<\/summary>[\s\S]*?<\/details>/gi, '');
}

/** Convierte las notas HTML que sirve el feed Atom en líneas con encabezados y viñetas. */
function htmlNotesToMarkdownLines(html: string): string {
  return html
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, level: string, content: string) => `\n${'#'.repeat(Number(level))} ${content}\n`)
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, content: string) => `\n- ${content.replace(/<\/?p[^>]*>/gi, ' ')}\n`)
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_m, content: string) => `\n${content}\n`)
    .replace(/<br\s*\/?>/gi, '\n');
}

export function releaseNotesHighlights(markdown?: string, language: Language = 'en'): string[] {
  if (!markdown) return [];
  const scoped = extractReleaseSection(markdown, language);
  if (!scoped.trim()) return [];
  // Las notas pueden llegar como markdown crudo o como HTML renderizado por
  // GitHub desde el feed Atom. En el segundo caso recuperamos la estructura de
  // encabezados y viñetas antes de quitar las etiquetas, porque el despojo a
  // nivel documento borra los <li> y deja el resumen como único texto.
  const structured = /<(?:h[1-6]|ul|ol|li)\b/i.test(scoped) ? htmlNotesToMarkdownLines(scoped) : scoped;
  const textOnly = structured
    .replace(/<\/?(?:strong|b|em|i|code|a|span|del|s|sup|sub)\b[^>]*>/gi, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)));
  const cleanInline = (text: string): string => text
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/:\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Restos sin contenido legible: URLs peladas, etc.
  const isJunk = (text: string): boolean => {
    if (!text) return true;
    if (/^https?:\/\/\S+$/i.test(text)) return true;
    return false;
  };
  const isInstallerRow = (text: string): boolean => {
    const lower = text.toLowerCase();
    return lower.includes('recommended installer') || lower.includes('setup installer');
  };
  const headingText = (line: string): string => line.replace(/^#{1,6}\s+/, '').trim();
  const isHeading = (line: string): boolean => /^#{1,6}\s+/.test(line);
  const isStopHeading = (line: string): boolean =>
    /(?:before you install|antes de instalar|downloads|packages|virustotal|assets|descargas|instrucciones|checksums|sha256)/i.test(headingText(line));
  const isHighlightsHeading = (line: string): boolean =>
    /(?:highlights|novedades destacadas|key features|lo m[aá]s destacado|cambios destacados)/i.test(headingText(line));
  const lines = textOnly.split(/\r?\n/);
  const allHighlights: string[] = [];
  let inHighlightsSection = false;
  let sawHighlightsHeading = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (isHeading(line)) {
      if (isStopHeading(line)) break;
      if (isHighlightsHeading(line)) {
        inHighlightsSection = true;
        sawHighlightsHeading = true;
      }
      continue;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      if (sawHighlightsHeading && !inHighlightsSection) continue;
      const cleaned = cleanInline(line.replace(/^[-*]\s+/, '').trim());
      if (!isJunk(cleaned) && !isInstallerRow(cleaned)) allHighlights.push(cleaned);
    }
  }

  if (allHighlights.length === 0) {
    for (const raw of lines) {
      const line = raw.trim();
      if (line.startsWith('- ') || line.startsWith('* ')) {
        const cleaned = cleanInline(line.replace(/^[-*]\s+/, ''));
        if (!isJunk(cleaned) && !isInstallerRow(cleaned)) allHighlights.push(cleaned);
      }
    }
  }

  if (allHighlights.length === 0) {
    for (const raw of lines) {
      const line = raw.trim();
      if (line && !line.startsWith('#') && !line.startsWith('---') && !line.startsWith('|')) {
        const cleaned = cleanInline(line);
        if (!isJunk(cleaned) && cleaned.length > 10) {
          allHighlights.push(cleaned);
          if (allHighlights.length >= 2) break;
        }
      }
    }
  }

  return allHighlights;
}

export type UpdateNoticeRequest = { version?: string };

export default function UpdaterBanner({ language, onNoticeChange, openRequest, beforeInstall }: {
  language: Language;
  onNoticeChange?: (version: string | null) => void;
  openRequest?: UpdateNoticeRequest | null;
  beforeInstall?: () => Promise<boolean>;
}) {
  const t = TRANSLATIONS[language].updater;
  const [updateStatus, setUpdateStatus] = useState<PendingUpdate | null>(null);
  const [hiddenStage, setHiddenStage] = useState<string | null>(null);
  const [manualVersion, setManualVersion] = useState<string | null>(null);
  const [autoCheckUpdates, setAutoCheckUpdates] = useState<boolean | null>(null);
  const [skippedVersion, setSkippedVersion] = useState(readSkippedVersion);
  const [previewEnabled, setPreviewEnabled] = useState(readPreviewEnabled);
  const previewEnabledRef = useRef(previewEnabled);
  const [previewStatus, setPreviewStatus] = useState<PendingUpdate>({ state: 'available', version: PREVIEW_VERSION });
  const [installedVersion, setInstalledVersion] = useState('');
  const [previewHiddenStage, setPreviewHiddenStage] = useState<string | null>(null);
  const [preparingInstall, setPreparingInstall] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const focusRequest = useRef<UpdateNoticeRequest | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const status = previewEnabled ? previewStatus : updateStatus;
  const currentVersion = status?.version ?? null;
  const visibleVersion = previewEnabled || (currentVersion !== null && (
    manualVersion === currentVersion || (autoCheckUpdates && skippedVersion !== currentVersion)
  )) ? currentVersion : null;
  const stage = status?.state === 'installing' ? 'downloaded' : status?.state;
  const stageKey = visibleVersion && stage ? `${visibleVersion}:${stage}` : null;
  const dismissed = stageKey === (previewEnabled ? previewHiddenStage : hiddenStage);

  const togglePreview = useCallback((enabled?: boolean) => {
    const next = enabled ?? !previewEnabledRef.current;
    previewEnabledRef.current = next;
    setPreviewEnabled(next);
    setPreviewHiddenStage(null);
    setPreviewStatus({ state: 'available', version: PREVIEW_VERSION });
    try {
      if (next) localStorage.setItem(PREVIEW_KEY, 'true');
      else localStorage.removeItem(PREVIEW_KEY);
    } catch (error) {
      logWarn('[Updater preview] Could not save the preview preference:', error);
    }
    return next;
  }, []);

  useEffect(() => {
    window.__CYBERNOTES_TOGGLE_UPDATE_PREVIEW__ = togglePreview;
    return () => {
      if (window.__CYBERNOTES_TOGGLE_UPDATE_PREVIEW__ === togglePreview) {
        delete window.__CYBERNOTES_TOGGLE_UPDATE_PREVIEW__;
      }
    };
  }, [togglePreview]);

  useEffect(() => {
    if (!previewEnabled || previewStatus.state !== 'downloading') return;
    const timer = setInterval(() => {
      setPreviewStatus(current => {
        if (current.state !== 'downloading') return current;
        const percent = current.percent + 20;
        if (percent >= 100) return { version: current.version, state: 'downloaded' };
        return { ...current, percent, transferred: PREVIEW_SIZE_BYTES * percent / 100 };
      });
    }, 400);
    return () => clearInterval(timer);
  }, [previewEnabled, previewStatus.state]);

  useEffect(() => {
    onNoticeChange?.(visibleVersion);
  }, [visibleVersion, onNoticeChange]);

  useEffect(() => {
    if (!openRequest) return;
    if (openRequest.version) {
      setManualVersion(openRequest.version);
      if (previewEnabledRef.current) togglePreview(false);
    }
    focusRequest.current = openRequest;
    setHiddenStage(null);
    setPreviewHiddenStage(null);
  }, [openRequest, togglePreview]);

  useEffect(() => {
    if (!cardRef.current || !focusRequest.current || dismissed) return;
    if (focusRequest.current.version && focusRequest.current.version !== visibleVersion) return;
    focusRequest.current = null;
    if (document.activeElement instanceof HTMLElement && !cardRef.current.contains(document.activeElement)) {
      returnFocus.current = document.activeElement;
      cardRef.current.focus();
    }
  }, [openRequest, visibleVersion, dismissed]);

  useEffect(() => {
    let active = true;
    let receivedEvent = false;
    const off = window.cyberNotesAPI.onSettingChanged(({ key, value }) => {
      if (key !== 'auto_check_updates') return;
      receivedEvent = true;
      setAutoCheckUpdates(value !== 'false');
    });
    void window.cyberNotesAPI.getSetting('auto_check_updates').then(value => {
      if (active && !receivedEvent) setAutoCheckUpdates(value !== 'false');
    }).catch(error => logWarn('[Updater] Could not read the update preference:', error));
    return () => { active = false; off(); };
  }, []);

  useEffect(() => {
    let active = true;
    let receivedEvent = false;
    const applyStatus = (next: UpdateStatus) => {
      if (next.state === 'not-available') {
        setUpdateStatus(null);
        setManualVersion(null);
        setHiddenStage(null);
      } else {
        setUpdateStatus(next);
        setManualVersion(version => version === next.version ? version : null);
      }
    };
    const off = window.cyberNotesAPI.onUpdateStatus(next => {
      receivedEvent = true;
      applyStatus(next);
    });
    void window.cyberNotesAPI.getUpdateStatus().then(snapshot => {
      if (active && !receivedEvent && snapshot) applyStatus(snapshot);
    }).catch(error => logWarn('[Updater] Could not read the update status:', error));
    return () => { active = false; off(); };
  }, []);

  // Installed app version for the notice header. If the API cannot supply it,
  // degrade to the latest badge only.
  useEffect(() => {
    let active = true;
    void window.cyberNotesAPI.getVersions?.().then(versions => {
      if (active && versions?.app) setInstalledVersion(versions.app);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!status?.state) return;
    setActionError(null);
  }, [status?.state, currentVersion]);

  const releaseNotes = previewEnabled ? TRANSLATIONS[language].updater.previewNotes : status?.releaseNotes;
  const notes = useMemo(
    () => releaseNotesHighlights(releaseNotes, language),
    [releaseNotes, language],
  );

  if (!status || !stageKey || dismissed) return null;

  const { version } = status;
  const githubUrl = status.releaseUrl || `https://github.com/${RELEASES_REPO}/releases/tag/v${version}`;
  const title = {
    available: t.available,
    downloading: status.state === 'downloading' && status.cancelling ? t.cancelling : t.downloading,
    downloaded: t.downloaded,
    installing: t.installing,
  }[status.state];
  const downloading = status.state === 'downloading';
  const installing = status.state === 'installing' || preparingInstall;
  const failure = (status.state === 'available' && status.downloadFailed && t.downloadFailed)
    || (status.state === 'downloaded' && status.installError === 'unsaved' && t.unsaved)
    || (status.state === 'downloaded' && status.installError === 'failed' && t.installFailed);

  const dismiss = () => {
    if (previewEnabled) setPreviewHiddenStage(stageKey);
    else setHiddenStage(stageKey);
    returnFocus.current?.focus();
    returnFocus.current = null;
  };

  const runAction = async (action: () => Promise<void>, errorMessage: string) => {
    setActionError(null);
    try {
      await action();
    } catch (error) {
      logError('[Updater] Could not complete the requested action:', error);
      setActionError(errorMessage);
    }
  };

  const skip = () => {
    if (previewEnabled) {
      togglePreview(false);
    } else {
      dismiss();
      try { localStorage.setItem(SKIP_KEY, version); }
      catch (error) { logWarn('[Updater] Could not persist the skipped version:', error); }
      setSkippedVersion(version);
      setManualVersion(null);
    }
  };

  const download = () => {
    if (previewEnabled) {
      setPreviewStatus({ state: 'downloading', version, percent: 0, transferred: 0, total: PREVIEW_SIZE_BYTES });
      return;
    }
    if (skippedVersion === version) {
      try { localStorage.removeItem(SKIP_KEY); }
      catch (error) { logWarn('[Updater] Could not clear the skipped version:', error); }
      setSkippedVersion(null);
    }
    setManualVersion(version);
    void runAction(() => window.cyberNotesAPI.downloadUpdate(version), t.downloadFailed);
  };

  const cancel = () => {
    if (previewEnabled) {
      setPreviewStatus({ state: 'available', version });
      return;
    }
    void runAction(() => window.cyberNotesAPI.cancelUpdateDownload(version), t.cancelFailed);
  };

  const install = async () => {
    if (previewEnabled) {
      togglePreview(false);
      return;
    }
    setPreparingInstall(true);
    try {
      await runAction(async () => {
        if (beforeInstall && !await beforeInstall()) {
          setActionError(t.saveFailed);
          return;
        }
        await window.cyberNotesAPI.installUpdate(version);
      }, t.installFailed);
    } finally {
      setPreparingInstall(false);
    }
  };

  const formatSize = (bytes: number) => new Intl.NumberFormat(language, {
    style: 'unit', unit: 'megabyte', maximumFractionDigits: 1,
  }).format(bytes / 1000000);

  return (
    <div
      className="update-notice"
      ref={cardRef}
      tabIndex={-1}
      role="dialog"
      aria-labelledby="update-notice-title"
      data-update-preview={previewEnabled || undefined}
      onKeyDown={event => {
        if (event.key === 'Escape' && !installing) {
          event.preventDefault();
          event.stopPropagation();
          dismiss();
        }
      }}
    >
      <div className="update-notice-header">
        <span className="update-notice-icon" aria-hidden="true">
          {downloading || installing ? <RefreshCw size={16} className="spin" />
            : status.state === 'downloaded' ? <Rocket size={16} /> : <Sparkles size={16} />}
        </span>
        <h2 id="update-notice-title">
          {title}{' '}
          {installedVersion && (
            <>
              <span
                className="update-notice-version-tag neutral"
                role="img"
                aria-label={t.installedVersion.replace('{version}', installedVersion)}
              >v{installedVersion}</span>{' '}
              <span className="update-notice-version-arrow" aria-hidden="true">→</span>{' '}
            </>
          )}
          <span
            className="update-notice-version-tag accent"
            role="img"
            aria-label={t.availableVersion.replace('{version}', version)}
          >v{version}</span>
        </h2>
        <Tooltip label={downloading ? t.background : t.dismiss} placement="top">
          <button
            type="button"
            className="btn-icon"
            onClick={dismiss}
            disabled={installing}
            aria-label={downloading ? t.background : t.dismiss}
          >
            <X size={15} />
          </button>
        </Tooltip>
      </div>

      <section className="update-release-notes" aria-label={t.whatsNew}>
        <h3>{t.whatsNew}</h3>
        {notes.length > 0
          ? <ul>{notes.map((item, index) => <li key={index}>{item}</li>)}</ul>
          : <p>{status.notesLoading ? t.notesLoading : t.notesUnavailable}</p>}
      </section>

      {downloading && (
        <div className="update-notice-progress">
          <div>
            <span id="update-progress-label">{t.progress}</span>
            <span>{status.transferred !== undefined && status.total
              ? `${formatSize(status.transferred)} / ${formatSize(status.total)}`
              : `${status.percent}%`}</span>
          </div>
          <progress max={100} value={status.percent} aria-labelledby="update-progress-label" />
        </div>
      )}

      {(actionError || failure) && <p className="update-notice-error" role="alert">{actionError || failure}</p>}

      <div className="update-notice-actions">
        {status.state === 'available' && (
          <>
            <button type="button" className="btn btn-ghost" onClick={() => {
              if (!previewEnabled) void runAction(async () => {
                if (!await window.cyberNotesAPI.openExternal(githubUrl)) {
                  setActionError(t.openFailed);
                }
              }, t.openFailed);
            }}>
              <ExternalLink size={13} aria-hidden="true" />
              {t.viewRelease}
            </button>
            <button type="button" className="btn btn-ghost" onClick={skip}>{t.skipUpdate}</button>
            <button type="button" className="btn btn-ghost" onClick={dismiss}>{t.later}</button>
            <button type="button" className="btn btn-primary" onClick={download}>{t.updateNow}</button>
          </>
        )}
        {downloading && (
          <>
            <button type="button" className="btn btn-ghost" onClick={dismiss}>{t.background}</button>
            <button type="button" className="btn btn-ghost" onClick={cancel} disabled={status.cancelling}>{t.cancelDownload}</button>
          </>
        )}
        {status.state === 'downloaded' && (
          <>
            <button type="button" className="btn btn-ghost" onClick={dismiss} disabled={preparingInstall}>{t.later}</button>
            <button type="button" className="btn btn-primary" onClick={install} disabled={preparingInstall}>{t.restartNow}</button>
          </>
        )}
      </div>
    </div>
  );
}
