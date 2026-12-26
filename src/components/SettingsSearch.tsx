import {
  Children,
  cloneElement,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from 'react';
import { SettingsOptionCopy, SettingsRow, SettingsSliderRow, SettingsSwitchRow } from './SettingsPrimitives';

export function normalizeSettingsSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().trim();
}

/** Groups the cards of one tab. `id` keeps the result section key stable. */
export function SettingsSearchGroup({ children }: { id?: string; label: string; keywords?: string; children: ReactNode }) {
  return <>{children}</>;
}

/** Extra searchable text for cards rendered by a separate component. */
export function SettingsSearchItem({ children }: { searchText?: string; keywords?: string; children: ReactNode }) {
  return <>{children}</>;
}

type SearchableProps = {
  children?: ReactNode;
  searchText?: string;
  keywords?: string;
  'aria-label'?: string;
  ariaLabel?: string;
  placeholder?: string;
  title?: string;
  alt?: string;
  label?: unknown;
  name?: unknown;
  help?: unknown;
  note?: unknown;
  valueText?: unknown;
  options?: unknown;
  className?: string;
};

const TEXT_PROPS = ['searchText', 'keywords', 'aria-label', 'ariaLabel', 'placeholder', 'title', 'alt'] as const;

/** Text carried by props rather than children: accessible names, tooltips,
 *  placeholders, closed select options and the labels of the settings rows. */
function ownText(node: ReactElement<SearchableProps>): string {
  const props = node.props;
  const parts: string[] = [];
  for (const key of TEXT_PROPS) {
    const value = props[key];
    if (typeof value === 'string' && value) parts.push(value);
  }
  for (const key of ['label', 'name', 'help', 'note', 'valueText'] as const) {
    const value = props[key];
    if (typeof value === 'string' || typeof value === 'number') parts.push(String(value));
  }
  if (Array.isArray(props.options)) {
    for (const option of props.options) {
      if (option && typeof option === 'object' && 'label' in option) {
        const label = (option as { label?: unknown }).label;
        if (typeof label === 'string' || typeof label === 'number') parts.push(String(label));
      }
    }
  }
  return parts.join(' ');
}

export function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  if (!isValidElement<SearchableProps>(node)) return '';
  return `${ownText(node)} ${textOf(node.props.children)}`;
}

type RowNode = { node: ReactElement; text: string };

function isRowElement(node: ReactElement<SearchableProps>): boolean {
  if (node.type === SettingsSwitchRow || node.type === SettingsRow || node.type === SettingsSliderRow) return true;
  const classes = typeof node.props.className === 'string' ? node.props.className.split(/\s+/) : [];
  if (classes.includes('settings-option-row') || classes.includes('settings-switch-row')) return true;
  return Children.toArray(node.props.children).some(child => isValidElement(child) && child.type === SettingsOptionCopy);
}

/** Splits a card into the text around its rows (headings, descriptions, notes)
 *  and the rows themselves, so a query can match rows independently. */
function collectCard(card: ReactElement<SearchableProps>): { context: string; rows: RowNode[] } {
  const parts: string[] = [ownText(card)];
  const rows: RowNode[] = [];
  const visit = (node: ReactNode) => {
    if (typeof node === 'string' || typeof node === 'number') {
      parts.push(String(node));
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (!isValidElement<SearchableProps>(node)) return;
    if (node.type === SettingsSearchItem) {
      parts.push(ownText(node));
      visit(node.props.children);
      return;
    }
    if (isRowElement(node)) {
      rows.push({ node, text: normalizeSettingsSearch(textOf(node)) });
      return;
    }
    parts.push(ownText(node));
    if (node.props.children !== undefined) visit(node.props.children);
  };
  visit(card.props.children);
  return { context: normalizeSettingsSearch(parts.join(' ')), rows };
}

type IndexedCard = { element: ReactElement<SearchableProps>; key: string };

type CardsComponent = ((props: SearchableProps) => ReactNode) & { settingsCards?: boolean };

/** Tab components return their cards as a fragment and are marked with
 *  `settingsCards`; expanding them lets search index every card on its own. */
function expandCardsComponent(node: ReactElement<SearchableProps>): ReactNode | null {
  const type = node.type as unknown as CardsComponent;
  if (typeof type !== 'function' || !type.settingsCards) return null;
  return type(node.props);
}

function cardsIn(children: ReactNode, prefix: string, counter: { n: number }): IndexedCard[] {
  const out: IndexedCard[] = [];
  Children.forEach(children, child => {
    if (!isValidElement<SearchableProps>(child)) return;
    const expanded = expandCardsComponent(child);
    if (expanded !== null) {
      out.push(...cardsIn(expanded, prefix, counter));
      return;
    }
    const isCard = child.type === SettingsSearchItem || child.props.className?.split(' ').includes('settings-card');
    if (isCard) {
      const key = child.key != null ? String(child.key) : `${prefix}-card-${counter.n}`;
      counter.n += 1;
      out.push({ element: child, key });
      return;
    }
    // Fragments and layout wrappers are transparent; card contents stay intact
    // so matched settings retain their original controls and descriptions.
    if (child.type === Fragment || typeof child.type === 'string') {
      out.push(...cardsIn(child.props.children, prefix, counter));
    }
  });
  return out;
}

/** Keeps only the matched rows inside a card, preserving its wrappers. */
function filterCardRows(card: ReactElement, keep: Set<ReactElement>): ReactElement | null {
  const filter = (node: ReactNode): ReactNode => {
    if (Array.isArray(node)) return node.map(filter);
    if (!isValidElement<SearchableProps>(node)) return node;
    if (node.type === SettingsSearchItem) return node;
    if (isRowElement(node)) return keep.has(node) ? node : null;
    if (node.props.children === undefined) return node;
    const next = Children.map(node.props.children, child => filter(child));
    const kept = Children.toArray(next);
    const isWrapper = node.type === 'div' || node.type === 'label' || node.type === 'section' || node.type === 'fieldset';
    if (isWrapper && kept.length === 0) return null;
    return cloneElement(node, {}, next);
  };
  const filtered = filter(card);
  return isValidElement(filtered) ? (filtered as ReactElement) : null;
}

export default function SettingsSearch({ query, emptyMessage, formatResultsCount, children }: {
  query: string;
  emptyMessage: string;
  formatResultsCount?: (count: number) => string;
  children: ReactNode;
}) {
  const terms = normalizeSettingsSearch(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return <>{children}</>;
  let totalMatches = 0;
  const groups = Children.toArray(children).flatMap(child => {
    if (!isValidElement<{ id?: string; label: string; keywords?: string; children: ReactNode }>(child) || child.type !== SettingsSearchGroup) return [];
    const groupContext = normalizeSettingsSearch(`${child.props.label} ${child.props.keywords ?? ''}`);
    const cards = cardsIn(child.props.children, child.props.id ?? child.props.label, { n: 0 }).flatMap(({ element, key }) => {
      const { context, rows } = collectCard(element);
      const full = `${groupContext} ${context} ${rows.map(row => row.text).join(' ')}`;
      if (!terms.every(term => full.includes(term))) return [];
      // Terms already present around the rows keep the whole card visible;
      // the rest may be spread across different rows of the same card.
      const nonRow = `${groupContext} ${context}`;
      const rowTerms = terms.filter(term => !nonRow.includes(term));
      if (!rowTerms.length) return [cloneElement(element, { key })];
      // Prefer rows that match every pending term (narrowing). Only when no
      // single row has them all, combine rows that cover the terms between them.
      const strictRows = rows.filter(row => rowTerms.every(term => row.text.includes(term)));
      const keptRows = strictRows.length
        ? strictRows
        : rows.filter(row => rowTerms.some(term => row.text.includes(term)));
      if (!rowTerms.every(term => keptRows.some(row => row.text.includes(term)))) return [];
      const filtered = filterCardRows(element, new Set(keptRows.map(row => row.node)));
      return filtered ? [cloneElement(filtered, { key })] : [];
    });
    if (!cards.length) return [];
    totalMatches += cards.length;
    return [(
      <section
        key={child.props.id ?? child.props.label}
        className="settings-search-results"
        data-settings-group={child.props.id}
        aria-label={child.props.label}
      >
        <h2>{child.props.label}</h2>
        {cards}
      </section>
    )];
  });
  if (!groups.length) return <p className="settings-search-empty" role="status">{emptyMessage}</p>;
  return (
    <>
      {groups}
      {formatResultsCount && (
        <p className="sr-only" aria-live="polite">{formatResultsCount(totalMatches)}</p>
      )}
    </>
  );
}
