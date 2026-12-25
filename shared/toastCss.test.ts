import { describe, expect, it } from 'vitest';

// The Electron renderer plugin replaces node:fs imports with a browser shim;
// read the real stylesheet through Node without going through that alias.
const fs = process.getBuiltinModule('fs') as typeof import('node:fs');
const css = fs.readFileSync(new URL('../public/toast.css', import.meta.url), 'utf8');

type Declaration = { property: string; value: string; important: boolean };
type Rule = { selector: string; declarations: Declaration[]; order: number };
type Specificity = [number, number, number];
type State = {
  anchor: 'top-right' | 'bottom-left';
  animations: 'on' | 'off';
  scheme: 'dark';
  classes: Set<string>;
};
type Candidate = { value: string; specificity: Specificity; order: number; important: boolean };

function parseRules(source: string): Rule[] {
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: Rule[] = [];
  let order = 0;
  for (const match of withoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectorText = match[1].trim();
    if (!selectorText || selectorText.startsWith('@')) continue;
    const declarations: Declaration[] = [];
    for (const part of match[2].split(';')) {
      const colon = part.indexOf(':');
      if (colon === -1) continue;
      const property = part.slice(0, colon).trim().toLowerCase();
      let value = part.slice(colon + 1).trim();
      if (!property || !value) continue;
      const important = /!important$/i.test(value);
      if (important) value = value.replace(/\s*!important$/i, '').trim();
      declarations.push({ property, value, important });
    }
    for (const selector of selectorText.split(',')) {
      const normalized = selector.trim().replace(/\s+/g, ' ');
      if (normalized) rules.push({ selector: normalized, declarations, order: order++ });
    }
  }
  return rules;
}

const rules = parseRules(css);

function splitCompound(compound: string) {
  const attributes = [...compound.matchAll(/\[([a-zA-Z-]+)(?:(\^=|=)"([^"]*)")?\]/g)].map(match => ({
    name: match[1],
    operator: match[2] ?? null,
    value: match[3] ?? null,
  }));
  const classes = [...compound.matchAll(/\.([a-zA-Z0-9_-]+)/g)].map(match => match[1]);
  const pseudoClasses: string[] = [];
  for (const match of compound.matchAll(/(::?)([a-zA-Z-]+)(?:\(([^)]*)\))?/g)) {
    if (match[1] === ':') pseudoClasses.push(match[2].toLowerCase());
  }
  const element = compound
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\.[a-zA-Z0-9_-]+/g, '')
    .replace(/::?[a-zA-Z-]+(?:\([^)]*\))?/g, '')
    .trim();
  return { attributes, classes, pseudoClasses, element: element || null };
}

function rootMatches(compound: string, state: State): boolean {
  const parts = splitCompound(compound);
  if (parts.element && parts.element !== 'html' && parts.element !== 'body') return false;
  if (parts.classes.length > 0) return false;
  if (parts.pseudoClasses.some(name => name !== 'root')) return false;
  for (const attr of parts.attributes) {
    const actual = attr.name === 'data-anchor'
      ? state.anchor
      : attr.name === 'data-animations'
        ? state.animations
        : attr.name === 'data-scheme'
          ? state.scheme
          : null;
    if (actual === null || attr.value === null) return false;
    if (attr.operator === '^=' && !actual.startsWith(attr.value)) return false;
    if (attr.operator === '=' && actual !== attr.value) return false;
  }
  return true;
}

function cardMatches(compound: string, state: State): boolean {
  const parts = splitCompound(compound);
  if (parts.element && parts.element !== 'div') return false;
  if (!parts.classes.includes('card')) return false;
  if (parts.classes.some(name => !state.classes.has(name))) return false;
  if (parts.pseudoClasses.length > 0) return false;
  if (parts.attributes.length > 0) return false;
  return true;
}

function selectorMatches(selector: string, state: State): boolean {
  const compounds = selector.split(' ').filter(Boolean);
  if (compounds.length === 1) return cardMatches(compounds[0], state);
  if (compounds.length === 2) return rootMatches(compounds[0], state) && cardMatches(compounds[1], state);
  return false;
}

function specificity(selector: string): Specificity {
  let ids = 0;
  let classes = 0;
  let elements = 0;
  for (const compound of selector.split(' ').filter(Boolean)) {
    ids += [...compound.matchAll(/#[a-zA-Z0-9_-]+/g)].length;
    classes += [...compound.matchAll(/\.[a-zA-Z0-9_-]+/g)].length;
    classes += [...compound.matchAll(/\[[^\]]+\]/g)].length;
    for (const match of compound.matchAll(/(::?)([a-zA-Z-]+)(?:\(([^)]*)\))?/g)) {
      if (match[1] === '::') {
        elements += 1;
        continue;
      }
      if (match[2].toLowerCase() === 'not' && match[3]) {
        const inner = specificity(match[3]);
        ids += inner[0];
        classes += inner[1];
        elements += inner[2];
      } else {
        classes += 1;
      }
    }
    const stripped = compound
      .replace(/#[a-zA-Z0-9_-]+/g, '')
      .replace(/\.[a-zA-Z0-9_-]+/g, '')
      .replace(/\[[^\]]+\]/g, '')
      .replace(/::?[a-zA-Z-]+(?:\([^)]*\))?/g, '')
      .trim();
    if (stripped) {
      elements += stripped.split(/\s+/).filter(token => token && token !== '*' && !['>', '+', '~'].includes(token)).length;
    }
  }
  return [ids, classes, elements];
}

function compareCandidates(a: Candidate, b: Candidate): number {
  if (a.important !== b.important) return a.important ? 1 : -1;
  for (let index = 0; index < 3; index++) {
    if (a.specificity[index] !== b.specificity[index]) return a.specificity[index] - b.specificity[index];
  }
  return a.order - b.order;
}

function resolveTransform(
  anchor: State['anchor'],
  extraClasses: string[] = [],
  animations: State['animations'] = 'on',
): string | null {
  const state: State = {
    anchor,
    animations,
    scheme: 'dark',
    classes: new Set(['card', ...extraClasses]),
  };
  let winner: Candidate | null = null;
  for (const rule of rules) {
    if (!selectorMatches(rule.selector, state)) continue;
    for (const declaration of rule.declarations) {
      if (declaration.property !== 'transform') continue;
      const candidate: Candidate = {
        value: declaration.value,
        specificity: specificity(rule.selector),
        order: rule.order,
        important: declaration.important,
      };
      if (!winner || compareCandidates(candidate, winner) >= 0) winner = candidate;
    }
  }
  return winner?.value ?? null;
}

describe('lock keys toast stylesheet', () => {
  it('keeps the resting transforms for top and bottom anchors', () => {
    expect(resolveTransform('top-right')).toBe('translateY(-14px) scale(0.97)');
    expect(resolveTransform('bottom-left')).toBe('translateY(14px) scale(0.97)');
  });

  it('lets the visible state win for both anchors', () => {
    expect(resolveTransform('top-right', ['is-visible'])).toBe('translateY(0) scale(1)');
    // Top-anchor .card.is-visible has lower specificity than the bottom-anchor
    // base rule; the bottom visible selector must still win by the cascade.
    expect(resolveTransform('bottom-left', ['is-visible'])).toBe('translateY(0) scale(1)');
  });

  it('lets the leaving state win for both anchors', () => {
    expect(resolveTransform('top-right', ['is-leaving'])).toBe('translateY(-10px) scale(0.98)');
    expect(resolveTransform('bottom-left', ['is-leaving'])).toBe('translateY(10px) scale(0.98)');
  });

  it('keeps the final transforms when animations are disabled', () => {
    expect(resolveTransform('bottom-left', ['is-visible'], 'off')).toBe('translateY(0) scale(1)');
    expect(resolveTransform('bottom-left', ['is-leaving'], 'off')).toBe('translateY(10px) scale(0.98)');
  });
});
