import { TRANSLATIONS, intlLocale, type Language } from '../languages';

/** 8912896 -> "8.5 MB" (los respaldos incluyen la copia de imágenes). */
export function formatBackupSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function formatBackupDate(iso: string | null, language: Language): string {
  if (!iso) return TRANSLATIONS[language].settings.never;
  try {
    return new Intl.DateTimeFormat(intlLocale(language), {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
