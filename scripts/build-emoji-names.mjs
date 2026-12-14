/**
 * Regenerates `src/data/emoji-names.json` (de/fr/it/pt display names).
 *
 * Maintenance script, not part of the build: the names file is committed so a
 * checkout builds without network access. The source of truth is the CLDR
 * emoji annotations (`type="tts"` display names) for each language; glyphs
 * CLDR has not translated yet come from `scripts/emoji-name-overrides.json`
 * (shared with CyberPaste), and the skin-tone variants CLDR lists without a
 * localized spelling are composed from the localized base name plus the
 * localized tone term, mirroring the family's English structure (the same
 * decomposition the picker applies in `familyName`). Comparing characters
 * ignores U+FE0F, because the catalog and CLDR do not always spell the same
 * emoji with a variation selector. English and Spanish names stay in the
 * catalog tuples themselves.
 *
 * Usage (from the CyberNotes root):
 *   node scripts/build-emoji-names.mjs [--dir <folder-with-de-xml-files>]
 *
 * Without `--dir` the four annotation files are fetched from unicode-org/cldr.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const LANGS = ['de', 'fr', 'it', 'pt'];
const SOURCE = 'https://raw.githubusercontent.com/unicode-org/cldr/main/common/annotations';
const TONE_COMPONENTS = {
  light: '\u{1F3FB}',
  'medium-light': '\u{1F3FC}',
  medium: '\u{1F3FD}',
  'medium-dark': '\u{1F3FE}',
  dark: '\u{1F3FF}',
};
const TONE_PHRASE_RE = /(light|medium-light|medium|medium-dark|dark) skin tone/gi;

const args = process.argv.slice(2);
let localDir = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dir' && args[i + 1]) localDir = args[++i];
  else throw new Error(`Unknown or incomplete argument: ${args[i]}`);
}

const stripVariationSelector = (value) => value.replace(/\uFE0F/g, '');

/** The picker's rule: drop every tone phrase and the separators it leaves behind. */
function familyName(name) {
  return name
    .replace(TONE_PHRASE_RE, '')
    .replace(/:\s*,/g, ':')
    .replace(/[\s,]+$/, '')
    .replace(/:\s*$/, '')
    .trim();
}

async function loadAnnotations(lang) {
  const xml = localDir
    ? fs.readFileSync(path.join(localDir, `${lang}.xml`), 'utf8')
    : await (await fetch(`${SOURCE}/${lang}.xml`)).text();
  const names = new Map();
  for (const match of xml.matchAll(/<annotation cp="([^"]*)" type="tts">([^<]*)<\/annotation>/g)) {
    names.set(stripVariationSelector(match[1]), match[2]);
  }
  return names;
}

const catalog = JSON.parse(fs.readFileSync(path.join(root, 'src/data/emoji-catalog.json'), 'utf8'));
const components = JSON.parse(fs.readFileSync(path.join(root, 'src/data/emoji-components.json'), 'utf8'));
const overrides = JSON.parse(fs.readFileSync(path.join(here, 'emoji-name-overrides.json'), 'utf8'));
const entries = [...catalog.entries, ...components.entries];
const chars = [...new Set(entries.map((entry) => entry[0]))];
const enByChar = new Map(entries.map((entry) => [entry[0], entry[2]]));
const charByEn = new Map(entries.map((entry) => [entry[2], entry[0]]));

const names = { de: {}, fr: {}, it: {}, pt: {} };
const missing = [];
let fromOverrides = 0;
let composed = 0;

for (const lang of LANGS) {
  const cldr = await loadAnnotations(lang);
  const toneTerms = {};
  for (const [word, component] of Object.entries(TONE_COMPONENTS)) {
    const term = cldr.get(stripVariationSelector(component));
    if (!term) throw new Error(`${lang}: CLDR has no name for the ${word} skin tone component`);
    toneTerms[word] = term;
  }
  const colonSep = lang === 'fr' ? ' : ' : ': ';
  const resolveDirect = (char) =>
    cldr.get(stripVariationSelector(char)) ??
    overrides[char]?.[lang] ??
    overrides[stripVariationSelector(char)]?.[lang];

  // First pass: everything CLDR or the overrides cover directly.
  const pending = [];
  for (const char of chars) {
    const direct = resolveDirect(char);
    if (direct) {
      names[lang][char] = direct;
      if (!cldr.has(stripVariationSelector(char))) fromOverrides += 1;
    } else {
      pending.push(char);
    }
  }

  // Second pass: skin-tone variants composed from the localized base name.
  for (const char of pending) {
    const en = enByChar.get(char);
    const toneWords = [...en.matchAll(TONE_PHRASE_RE)].map((match) => match[1].toLowerCase());
    const baseChar = charByEn.get(familyName(en));
    const baseName = baseChar ? names[lang][baseChar] : undefined;
    if (!toneWords.length || !baseName) {
      missing.push(`${lang}: ${char} (${en})`);
      continue;
    }
    const terms = toneWords.map((word) => toneTerms[word]);
    const firstToneAt = en.search(TONE_PHRASE_RE);
    const head = en.slice(0, firstToneAt);
    // Whatever follows the tone phrases, separators stripped: empty when the
    // tones close the name (`waving hand: <tone> skin tone`), text when a
    // tone sits in the middle (`person: <tone> skin tone, blond hair`).
    const tailText = en.slice(firstToneAt).replace(TONE_PHRASE_RE, '').replace(/[\s:,]/g, '');
    if (!tailText) {
      const separator = head.trimEnd().endsWith(':') ? colonSep : ', ';
      names[lang][char] = `${baseName}${separator}${terms.join(', ')}`;
    } else if (terms.length === 1) {
      const colonAt = baseName.indexOf(':');
      if (colonAt !== -1) {
        // Insert right after the base name's first colon, mirroring English.
        const before = baseName.slice(0, colonAt).trimEnd();
        const after = baseName.slice(colonAt + 1).trimStart();
        names[lang][char] = `${before}${colonSep}${terms[0]}, ${after}`;
      } else {
        // The localized base carries no colon to insert into (the facing-right
        // sentences): append the tone instead.
        names[lang][char] = `${baseName}${colonSep}${terms[0]}`;
      }
    } else {
      missing.push(`${lang}: ${char} (${en})`);
      continue;
    }
    composed += 1;
  }
}

if (missing.length) {
  console.error(`No ${missing.length} localized name(s); add them to emoji-name-overrides.json:`);
  for (const line of missing.slice(0, 40)) console.error(`  - ${line}`);
  process.exit(1);
}

const orderedNames = { de: {}, fr: {}, it: {}, pt: {} };
for (const lang of LANGS) {
  for (const char of chars) orderedNames[lang][char] = names[lang][char];
}
const output = {
  version: catalog.version,
  license: catalog.license,
  source: 'unicode-org/cldr common/annotations (tts), plus scripts/emoji-name-overrides.json and composed skin-tone variants',
  names: orderedNames,
};
const target = path.join(root, 'src/data/emoji-names.json');
fs.writeFileSync(target, JSON.stringify(output));
console.log(`chars: ${chars.length} x ${LANGS.length} languages (${fromOverrides} from overrides, ${composed} composed)`);
console.log(`written: ${path.relative(root, target)} (${(fs.statSync(target).size / 1024).toFixed(0)} KB)`);
