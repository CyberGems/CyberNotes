import { useEffect, useState, type CSSProperties } from 'react';
import { Coffee, Sun, MoonStar } from 'lucide-react';
import { Language, TRANSLATIONS, intlLocale } from '../languages';

interface WelcomeGreetingProps {
  language: Language;
  name?: string | null;
  showName?: boolean;
  showDateTime?: boolean;
  dateFormat?: 'full' | 'short';
  className?: string;
  style?: CSSProperties;
}

export function formatDisplayName(rawName: string | null | undefined): string | null {
  if (!rawName) return null;
  const lastSegment = rawName.trim().split(/[\\/@]/).pop()?.trim() || '';
  if (!lastSegment) return null;
  return lastSegment
    .split(/[\s._-]+/)
    .filter(Boolean)
    .map(part => `${part.charAt(0).toLocaleUpperCase()}${part.slice(1).toLocaleLowerCase()}`)
    .join(' ');
}

export function getWelcomeGreeting(language: Language, name?: string | null, showName = true): string {
  const general = TRANSLATIONS[language].general;
  if (!showName) return general.welcomeBack;

  const displayName = name ? formatDisplayName(name) : '';
  if (!displayName) return general.welcomeBack;

  const hour = new Date().getHours();
  const key = hour < 12
    ? 'welcomeMorning'
    : hour < 18
      ? 'welcomeAfternoon'
      : 'welcomeEvening';

  return general[key].replace('{name}', displayName);
}

/** Capitalize the first letter of each whitespace-separated word without
 *  touching the rest: accented letters are not ASCII word characters, so a
 *  `\b`-based regex turned "mié" into "MiÉ". */
export function capitalizeDateWords(rawDate: string): string {
  return rawDate.replace(/(^|\s)(\S)/g, (_, lead: string, ch: string) => lead + ch.toUpperCase());
}

function getDateTimeParts(language: Language, now: Date, dateFormat: 'full' | 'short' = 'full'): { time: string; date: string } {
  const locale = intlLocale(language);
  const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', hour12: true }).format(now);
  if (dateFormat === 'short') {
    const rawDate = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(now);
    const date = capitalizeDateWords(rawDate);
    return { time, date };
  }
  const rawDate = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now);
  const date = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
  return { time, date };
}

type TimeOfDay = 'morning' | 'afternoon' | 'evening';

function getTimeOfDay(hour: number): TimeOfDay {
  if (hour < 12) return 'morning';
  if (hour < 19) return 'afternoon';
  return 'evening';
}

export default function WelcomeGreeting({
  language,
  name,
  showName = true,
  showDateTime = true,
  dateFormat = 'full',
  className,
  style,
}: WelcomeGreetingProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const msToNextMinute = 60000 - (Date.now() % 60000) + 500;
    let interval: ReturnType<typeof setInterval> | undefined;
    const timeout = setTimeout(() => {
      setNow(new Date());
      interval = setInterval(() => setNow(new Date()), 60000);
    }, msToNextMinute);
    return () => {
      clearTimeout(timeout);
      if (interval) clearInterval(interval);
    };
  }, []);

  const greeting = getWelcomeGreeting(language, name, showName);
  const { time, date } = showDateTime ? getDateTimeParts(language, now, dateFormat) : { time: '', date: '' };
  const timeOfDay = getTimeOfDay(now.getHours());
  const TimeIcon = timeOfDay === 'morning' ? Coffee : timeOfDay === 'afternoon' ? Sun : MoonStar;

  return (
    <div
      className={`welcome-greeting${className ? ` ${className}` : ''}`}
      style={style}
    >
      <TimeIcon size={13} strokeWidth={1.8} className="welcome-greeting-icon" aria-hidden="true" />
      <span className="welcome-greeting-text">{greeting}</span>
      {showDateTime && (
        <span className="welcome-greeting-datetime" aria-hidden="true">
          <span className="welcome-greeting-sep">·</span>
          <span>{time}</span>
          <span className="welcome-greeting-sep">·</span>
          <span>{date}</span>
        </span>
      )}
    </div>
  );
}
