#!/usr/bin/env node
/**
 * i18n guard: fails when a shipped locale drifts from the English reference.
 *
 * Checks, for every locale in `src/languages.json`:
 *   - missing keys     a catalog key the other locales do not have
 *   - orphaned keys    a key no other locale has, or from a renamed feature
 *   - empty values     a key that resolves to an empty string
 *   - placeholder drift  the same `{name}` set on both sides
 *   - plural categories  every category `Intl.PluralRules` can select
 *   - inline UI text   `title` / `aria-label` / `placeholder` / `alt` literals
 *   - wired catalog    a key that exists but nothing in src/ reads
 *
 * The catalog list comes from the app's own registry, so this guard and the
 * runtime cannot disagree about which languages exist.
 *
 * Usage: npm run i18n:check
 */

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const srcDir = path.join(root, 'src');
const localesDir = path.join(srcDir, 'locales');
// The main process renders the tray menu and the native dialogs, so it reads
// the same catalog. Scanning only `src/` would report those keys as unwired.
const SCAN_DIRS = [srcDir, path.join(root, 'electron'), path.join(root, 'shared')];
const REGISTRY = JSON.parse(fs.readFileSync(path.join(srcDir, 'languages.json'), 'utf8'));
const LOCALES = Object.keys(REGISTRY.languages);
const DEFAULT_LOCALE = REGISTRY.defaultLanguage;

// The index is not always the bare `language` variable: the main process calls
// `TRANSLATIONS[activeLanguage()].main.selectImage`. Accept any expression.
const STATIC_KEY_RE = /TRANSLATIONS\[\s*[^\]]+\s*\]((?:\.[A-Za-z_$][\w$]*)+)/g;
const DYNAMIC_KEY_RE = /\[([^\]]+)\]/;

/**
 * Per-category failure counts. Each check records what it found, so the run
 * ends with one summary instead of a dozen scattered messages. The exit code is
 * driven by the checks, never by this table.
 *
 * Shared contract with the suite's other guards: "Localization: N problem(s)
 * found:" followed by "  <category padded to 32> N", most frequent first.
 */
const failures = new Map();

function recordFailure(category, count = 1) {
  if (count <= 0) return;
  failures.set(category, (failures.get(category) ?? 0) + count);
}

function printFailureSummary() {
  if (failures.size === 0) return;
  const total = [...failures.values()].reduce((sum, count) => sum + count, 0);
  console.error(`\nLocalization: ${total} problem(s) found:`);
  for (const [category, count] of [...failures.entries()].sort((a, b) => b[1] - a[1])) {
    console.error(`  ${category.padEnd(32)} ${count}`);
  }
}

function flatten(value, prefix = '', acc = new Set()) {
  for (const [key, child] of Object.entries(value)) {
    if (child && typeof child === 'object') flatten(child, `${prefix}${key}.`, acc);
    else acc.add(`${prefix}${key}`);
  }
  return acc;
}

function flattenValues(value, prefix = '', acc = new Map()) {
  for (const [key, child] of Object.entries(value)) {
    if (child && typeof child === 'object') flattenValues(child, `${prefix}${key}.`, acc);
    else acc.set(`${prefix}${key}`, String(child));
  }
  return acc;
}

const PLACEHOLDER_RE = /\{(\w+)\}/g;

function placeholders(value) {
  return [...String(value).matchAll(PLACEHOLDER_RE)].map((match) => match[1]).sort().join(',');
}

// CLDR plural categories. A locale may ship forms English does not have, and
// those must not be reported as orphaned strings.
const PLURAL_SUFFIX_RE = /^(.*)_(zero|one|two|few|many|other)$/;

function pluralBase(key) {
  const match = PLURAL_SUFFIX_RE.exec(key);
  return match ? match[1] : null;
}

function isExtraPluralForm(key, reference) {
  const base = pluralBase(key);
  if (base === null) return false;
  return [...reference.keys()].some((referenceKey) => pluralBase(referenceKey) === base);
}

function pluralReference(reference, base, category) {
  const family = [...reference.entries()].filter(([key]) => pluralBase(key) === base);
  if (family.length === 0) return undefined;
  const exact = family.find(([key]) => key.endsWith(`_${category}`));
  if (exact) return exact[1];
  const other = family.find(([key]) => key.endsWith('_other'));
  if (other) return other[1];
  return family[0][1];
}

function* sourceFiles(dir, extensions) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'locales') continue;
      yield* sourceFiles(full, extensions);
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      yield full;
    }
  }
}

/**
 * Register a dotted access as used. The regex cannot tell a catalog path from a
 * method call (`t.version.replace(...)`), so shorten the path to the longest
 * prefix that exists in the reference catalog and register that.
 *
 * A section is registered only when the source named it exactly, as in
 * `suiteShort[slug]` or `TRANSLATIONS[...].main.suiteShort`. Shortening down to
 * a section means the remaining segment is not a catalog key (`t.openFolder`),
 * and recording `about` there would hide a dead key behind a parent that the
 * source never actually indexed dynamically.
 */
function recordAccess(used, fullPath, referencePaths, referenceKeys) {
  let path = fullPath;
  while (path) {
    // A leaf named exactly is read, whatever its parent does.
    if (referenceKeys.has(path)) {
      used.add(path);
      return;
    }
    if (referencePaths.has(path)) {
      // The path names a section. It counts as read only when the source named
      // it exactly (`suiteShort[slug]`); a shortened miss such as `t.openFolder`
      // means that key does not exist, not that the whole section is dynamic.
      if (path === fullPath) used.add(path);
      return;
    }
    const cut = path.lastIndexOf('.');
    if (cut === -1) break;
    path = path.slice(0, cut);
  }
}

/**
 * A key counts as read when the source names it, or when a proper prefix of it
 * is named: the prefix means the parent object is passed to a dynamic index
 * (`toolbar[id]`, `themeNames[theme.id]`, `suiteShort[slug]`).
 */
function isRead(key, used) {
  if (used.has(key)) return true;
  let cut = key.lastIndexOf('.');
  while (cut !== -1) {
    if (used.has(key.slice(0, cut))) return true;
    cut = key.lastIndexOf('.', cut - 1);
  }
  return false;
}

/**
 * Every path in the catalog, leaves and sections alike. `recordAccess` needs the
 * sections because a whole object can be read through a dynamic index.
 */
function catalogPaths(referenceKeys) {
  const paths = new Set();
  for (const key of referenceKeys) {
    let cut = key.lastIndexOf('.');
    while (cut !== -1) {
      paths.add(key.slice(0, cut));
      cut = key.lastIndexOf('.', cut - 1);
    }
  }
  return paths;
}

function collectUsedKeys(referenceKeys) {
  const used = new Set();
  const referencePaths = catalogPaths(referenceKeys);
  const files = SCAN_DIRS.flatMap((dir) => [...sourceFiles(dir, ['.ts', '.tsx'])]).sort();
  for (const file of files) {
    if (/\.test\.(ts|tsx)$/.test(file)) continue;
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(STATIC_KEY_RE)) {
      used.add(match[1].slice(1));
    }
    // Aliases: `const t = TRANSLATIONS[language]`, a section alias such as
    // `const copy = TRANSLATIONS[language].about`, and an alias indexed by any
    // expression (`const trayText = TRANSLATIONS[appearance.language]`). The
    // index is not always the bare `language` variable.
    const aliases = new Map();
    for (const match of source.matchAll(
      /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*TRANSLATIONS\[\s*[^\]]+\s*\]((?:\.[A-Za-z_$][\w$]*)*)/g
    )) {
      aliases.set(match[1], match[2].replace(/^\./, ''));
    }
    for (const [alias, prefix] of aliases) {
      // `matchAll` over a bare identifier would also hit `it`, `format` and
      // `setTimeout`, so check the access shape explicitly and skip a match
      // that is part of a longer identifier. A static regex avoids the double
      // escaping a dynamically built one needs.
      const accessRe = /([A-Za-z_$][\w$]*)((?:\.[A-Za-z_$][\w$]*)+)/g;
      for (const match of source.matchAll(accessRe)) {
        if (match[1] !== alias) continue;
        const before = source[(match.index ?? 0) - 1] ?? ' ';
        if (/[A-Za-z0-9_$]/.test(before)) continue;
        const suffix = match[2].slice(1);
        recordAccess(used, prefix ? `${prefix}.${suffix}` : suffix, referencePaths, referenceKeys);
        // A section alias also resolves its parent key (`t.version`), which is
        // itself a catalog value, so record the first segment as well.
        if (prefix) used.add(prefix);
      }
    }

    // A section can also arrive as a typed prop, for example a helper that
    // takes `t: (typeof TRANSLATIONS)['en']['about']`. The type names the
    // section, so every bare `prop.key` in the file belongs to it.
    for (const match of source.matchAll(
      /([A-Za-z_$][\w$]*)\s*:\s*\(typeof TRANSLATIONS\)((?:\[[^\]]+\]|\.\w+)+)(?!\s*as\b)/g
    )) {
      const [, prop, pathText] = match;
      // `['en']['about']` and `.en.about` both name the same section.
      const segments = [...pathText.matchAll(/\[['"]?([\w$]+)['"]?\]|\.([\w$]+)/g)].map(
        (segment) => segment[1] ?? segment[2]
      );
      const prefix = segments.filter((segment) => segment !== DEFAULT_LOCALE).join('.');
      if (!prefix) continue;
      const propAccessRe = /([A-Za-z_$][\w$]*)((?:\.[A-Za-z_$][\w$]*)+)/g;
      for (const use of source.matchAll(propAccessRe)) {
        if (use[1] !== prop) continue;
        const before = source[(use.index ?? 0) - 1] ?? ' ';
        if (/[A-Za-z0-9_$]/.test(before)) continue;
        recordAccess(used, `${prefix}${use[2]}`, referencePaths, referenceKeys);
      }
    }

    // A dynamic index over a small literal map still names resolvable keys:
    // `TRANSLATIONS[language].characterMap.groups[CATEGORY_KEYS[filter]]` with
    // `CATEGORY_KEYS = { latin: 'letters' }` means every value of that map is a
    // key under the same prefix.
    for (const match of source.matchAll(
      /TRANSLATIONS\[\s*(?:language|lang)\s*\]((?:\.[A-Za-z_$][\w$]*)*)\[([A-Za-z_$][\w$]*)\[/g
    )) {
      const [, prefixText, mapName] = match;
      const prefix = prefixText.replace(/^\./, '');
      const mapMatch = new RegExp(
        `(?:const|let|var)\\s+${mapName}[^=]*=\\s*\\{([\\s\\S]*?)\\n\\};`
      ).exec(source);
      if (!mapMatch) continue;
      for (const entry of mapMatch[1].matchAll(/:\s*'([^']+)'/g)) {
        used.add(prefix ? `${prefix}.${entry[1]}` : entry[1]);
      }
    }
  }
  return used;
}

function readCatalog(locale, problems) {
  const file = path.join(localesDir, `${locale}.json`);
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    console.error(`i18n:check: cannot parse ${locale}.json: ${error.message}`);
    problems.push(['Missing catalogs', `${locale}.json is unreadable or absent`]);
    return null;
  }
}

/**
 * The seeded example notes are content, not chrome, so they live beside the
 * seed code in `shared/factoryNotes.<locale>.json`. They are still user-facing
 * and still must exist for every shipped language, which is what this check
 * enforces: a new locale without its notes would fall back to English without
 * anyone noticing.
 */
function factoryNotesProblems(problems) {
  const sharedDir = path.join(root, 'shared');
  const reference = path.join(sharedDir, `factoryNotes.${DEFAULT_LOCALE}.json`);
  let referenceIds;
  try {
    referenceIds = Object.keys(JSON.parse(fs.readFileSync(reference, 'utf8'))).sort();
  } catch (error) {
    console.error(`i18n:check: cannot read factoryNotes.${DEFAULT_LOCALE}.json: ${error.message}`);
    problems.push(['Missing example notes', `${DEFAULT_LOCALE} example notes are unreadable`]);
    return;
  }

  const missingLocales = [];
  for (const locale of LOCALES) {
    const file = path.join(sharedDir, `factoryNotes.${locale}.json`);
    let notes;
    try {
      notes = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      missingLocales.push(`${locale} (${error.code === 'ENOENT' ? 'absent' : 'unreadable'})`);
      continue;
    }
    const ids = Object.keys(notes).sort();
    const missingIds = referenceIds.filter((id) => !ids.includes(id));
    const extraIds = ids.filter((id) => !referenceIds.includes(id));
    if (missingIds.length > 0) {
      console.error(`i18n:check: factoryNotes.${locale}.json is missing ${missingIds.join(', ')}`);
      problems.push(['Example note keys', missingIds.length]);
    }
    if (extraIds.length > 0) {
      console.error(`i18n:check: factoryNotes.${locale}.json has unknown ${extraIds.join(', ')}`);
      problems.push(['Example note keys', extraIds.length]);
    }
    for (const note of Object.values(notes)) {
      const blank = ['title', 'preview', 'content'].filter(
        (field) => typeof note[field] !== 'string' || note[field].trim() === ''
      );
      if (blank.length > 0) {
        console.error(`i18n:check: factoryNotes.${locale}.json has an empty ${blank.join('/')} in a note`);
        problems.push(['Example note text', blank.length]);
      }
    }
  }

  if (missingLocales.length > 0) {
    console.error(`i18n:check: no example notes for ${missingLocales.join(', ')}`);
    problems.push(['Missing example notes', missingLocales.length]);
  }
}

/**
 * Two keys in the same section carrying the same text in every shipped locale
 * are usually one string copied under a second name, which is how
 * `closeToTray`/`closeToSystemTray` survived until an audit found them.
 *
 * Being identical in every locale is the part that makes this safe to report:
 * one key here is gender or number agreement (`selectedOne`/`selectedMany`),
 * which a single language cannot tell apart but six can, because at least one
 * of them inflects. Duplicates are a warning, not a failure, so a legitimate
 * pair does not block a release.
 *
 * Some sections are lookup tables keyed by an identifier from code rather than
 * by a message name: `fontNames`, `fontCategories` and `fontDescriptions` all
 * carry the same font ids, and two fonts can legitimately share a category.
 * Recognise them by shape: two or more sibling sections with the exact same set
 * of leaf names are per-identifier tables, so a repeated value there is data,
 * not a copied string.
 */
function identifierSections(referenceValues) {
  const sectionKeys = new Map();
  for (const key of referenceValues.keys()) {
    const cut = key.lastIndexOf('.');
    if (cut === -1) continue;
    const section = key.slice(0, cut);
    const leaf = key.slice(cut + 1);
    const leaves = sectionKeys.get(section);
    if (leaves) leaves.push(leaf);
    else sectionKeys.set(section, [leaf]);
  }

  const byShape = new Map();
  for (const [section, leaves] of sectionKeys) {
    const signature = [...leaves].sort().join('\u0000');
    const siblings = byShape.get(signature);
    if (siblings) siblings.push(section);
    else byShape.set(signature, [section]);
  }

  const identifiers = new Set();
  for (const siblings of byShape.values()) {
    if (siblings.length > 1) for (const section of siblings) identifiers.add(section);
  }
  return identifiers;
}

function duplicateValueProblems(catalog, referenceValues, problems) {
  const identifierTables = identifierSections(referenceValues);
  const bySection = new Map();
  for (const [key, value] of referenceValues) {
    if (typeof value !== 'string' || value.trim() === '') continue;
    const cut = key.lastIndexOf('.');
    if (cut === -1) continue;
    const section = key.slice(0, cut);
    const entries = bySection.get(section);
    if (entries) entries.push([key, value]);
    else bySection.set(section, [[key, value]]);
  }

  const duplicates = [];
  for (const [section, entries] of bySection) {
    // A per-identifier table (fonts, themes) repeats values by design.
    if (identifierTables.has(section)) continue;
    const byValue = new Map();
    for (const [key, value] of entries) {
      const same = byValue.get(value);
      if (same) same.push(key);
      else byValue.set(value, [key]);
    }
    for (const [value, keys] of byValue) {
      if (keys.length < 2) continue;
      // Keep only the group whose keys carry the same text as each other in
      // every locale. That is what separates a copied string from a pair that
      // exists because a language needs agreement (`selectedOne`/`selectedMany`
      // read the same in English but not in the languages that inflect).
      const identical = keys.filter((key) => {
        if (!DEFAULT_LOCALE) return false;
        return LOCALES.every((locale) => {
          const values = catalog[locale];
          if (!values) return false;
          const perLocale = flattenValues(values);
          const peer = keys.find((other) => other !== key);
          return perLocale.get(key) !== undefined && perLocale.get(key) === perLocale.get(peer);
        });
      });
      if (identical.length > 1) duplicates.push({ value, keys: identical.sort() });
    }
  }

  if (duplicates.length > 0) {
    console.warn(`i18n:check: ${duplicates.length} value(s) appear under several keys in every locale (warning):`);
    for (const duplicate of duplicates.slice(0, 20)) {
      console.warn(`  - ${JSON.stringify(duplicate.value)}: ${duplicate.keys.join(', ')}`);
    }
    if (duplicates.length > 20) console.warn(`  ... and ${duplicates.length - 20} more`);
  }
}

function main() {
  const problems = [];
  const catalog = {};
  for (const locale of LOCALES) {
    const parsed = readCatalog(locale, problems);
    if (parsed) catalog[locale] = parsed;
  }

  // A catalog with no keys passes every comparison below, because there is
  // nothing to compare. That is a broken read, not a clean run.
  const reference = catalog[DEFAULT_LOCALE];
  if (!reference || flatten(reference).size === 0) {
    console.error(`i18n:check: ${DEFAULT_LOCALE}.json is empty, so nothing was checked`);
    process.exitCode = 1;
    return;
  }

  const referenceValues = flattenValues(reference);
  const referenceKeys = new Set(referenceValues.keys());

  // "A guard must prove it checked something": a source scan that finds no key
  // means the renderer moved or the call pattern changed.
  const used = collectUsedKeys(referenceKeys);
  if (used.size === 0) {
    console.error(
      `i18n:check: no catalog key is read under ${path.relative(root, srcDir)}. ` +
        'The renderer moved or the access pattern changed, so the guard checked nothing.'
    );
    process.exitCode = 1;
    return;
  }

  for (const locale of Object.keys(catalog)) {
    const values = flattenValues(catalog[locale]);
    const available = new Set(values.keys());

    const missing = [...referenceKeys].filter((key) => !available.has(key)).sort();
    if (missing.length > 0) {
      console.error(`i18n:check: ${missing.length} key(s) missing in ${locale}.json:`);
      for (const key of missing.slice(0, 40)) console.error(`  - ${key}`);
      problems.push(['Missing keys', missing.length]);
    } else {
      console.log(`i18n:check: ${locale}.json covers all ${referenceKeys.size} keys`);
    }

    if (locale !== DEFAULT_LOCALE) {
      const orphaned = [...available]
        .filter((key) => !referenceKeys.has(key) && !isExtraPluralForm(key, referenceValues))
        .sort();
      if (orphaned.length > 0) {
        console.error(`i18n:check: ${orphaned.length} orphaned key(s) in ${locale}.json:`);
        for (const key of orphaned.slice(0, 40)) console.error(`  - ${key}`);
        problems.push(['Orphaned keys', orphaned.length]);
      }
    }

    const empty = [...values.entries()].filter(([, value]) => value === '').map(([key]) => key);
    if (empty.length > 0) {
      console.error(`i18n:check: ${empty.length} empty value(s) in ${locale}.json:`);
      for (const key of empty.slice(0, 40)) console.error(`  - ${key}`);
      problems.push(['Empty values', empty.length]);
    }

    const mismatched = [...values.entries()]
      .map(([key, value]) => {
        if (referenceValues.has(key)) {
          return { key, expected: referenceValues.get(key), actual: value };
        }
        const base = pluralBase(key);
        if (base !== null) {
          const sibling = pluralReference(referenceValues, base, key.slice(base.length + 1));
          if (sibling !== undefined) return { key, expected: sibling, actual: value };
        }
        return null;
      })
      .filter(Boolean)
      .filter((entry) => placeholders(entry.expected) !== placeholders(entry.actual));
    if (mismatched.length > 0) {
      console.error(`i18n:check: ${mismatched.length} placeholder mismatch(es) in ${locale}.json:`);
      for (const entry of mismatched.slice(0, 40)) {
        console.error(
          `  - ${entry.key}: en has [${placeholders(entry.expected)}], ${locale} has [${placeholders(entry.actual)}]`
        );
      }
      problems.push(['Placeholder mismatches', mismatched.length]);
    }
  }

  // A key nobody reads is dead weight. It is reported as a warning instead of a
  // failure on purpose: the scan is pattern-based, so a key read through a shape
  // it does not model would be a false positive, and a guard that fails on those
  // stops being trusted. The count is printed every run so the debt cannot grow
  // unnoticed. `--list-unread` prints the whole list for an audit.
  //
  // A key also counts as read when a proper prefix of it is read, because that
  // means the parent object is handed to a dynamic index: `toolbar[id]`,
  // `spellLanguages[key]`, `settings.themeNames[theme.id]`, `suiteShort[slug]`.
  const unwired = [...referenceKeys]
    .filter((key) => !isRead(key, used))
    .sort();
  if (unwired.length > 0) {
    const listAll = process.argv.includes('--list-unread');
    console.warn(`i18n:check: ${unwired.length} key(s) no scanned source reads (warning):`);
    for (const key of listAll ? unwired : unwired.slice(0, 20)) console.warn(`  - ${key}`);
    if (!listAll && unwired.length > 20) console.warn(`  ... and ${unwired.length - 20} more`);
  }

  for (const [category, problem] of inlineAttributeProblems()) {
    problems.push([category, problem]);
  }

  for (const [category, problem] of inlineLanguageMapProblems()) {
    problems.push([category, problem]);
  }

  factoryNotesProblems(problems);

  emojiNameProblems(problems);

  duplicateValueProblems(catalog, referenceValues, problems);

  const pluralProblems = pluralCategoryProblems(catalog);
  for (const [category, problem] of pluralProblems) {
    problems.push([category, problem]);
  }

  if (problems.length > 0) {
    for (const [category, detail] of problems) {
      if (typeof detail === 'number') recordFailure(category, detail);
      else {
        console.error(`i18n:check: ${detail}`);
        recordFailure(category);
      }
    }
    printFailureSummary();
    process.exitCode = 1;
    return;
  }

  console.log(
    `i18n:check passed (${LOCALES.length} languages, ${referenceKeys.size} keys, ${used.size} wired)`
  );
}

/**
 * Localized emoji display names (`src/data/emoji-names.json`).
 *
 * The catalog tuples carry English and Spanish names; every other shipped
 * language reads theirs from the names file, keyed by character. A missing
 * spelling silently shows the English name, and a stale key would name an
 * emoji neither catalog ships any more.
 */
function emojiNameProblems(problems) {
  const readJson = (relative) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));
    } catch {
      return null;
    }
  };
  const catalog = readJson('src/data/emoji-catalog.json');
  const components = readJson('src/data/emoji-components.json');
  const namesFile = readJson('src/data/emoji-names.json');
  if (!catalog || !components || !namesFile) {
    console.error('i18n:check: cannot read the emoji catalogs or emoji-names.json');
    problems.push(['Emoji names', 1]);
    return;
  }
  const entries = [...(catalog.entries ?? []), ...(components.entries ?? [])];
  const chars = [...new Set(entries.map((entry) => entry[0]))];
  const charSet = new Set(chars);
  const enByChar = new Map(entries.map((entry) => [entry[0], entry[2]]));
  // The tuples carry the default locale and Spanish; the rest read the names file.
  const localizedLangs = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE && locale !== 'es');
  for (const lang of localizedLangs) {
    const localized = namesFile.names?.[lang];
    if (!localized || typeof localized !== 'object') {
      console.error(`i18n:check: emoji-names.json has no "${lang}" name map`);
      problems.push(['Emoji names', 1]);
      continue;
    }
    const missing = chars.filter((char) => !String(localized[char] ?? '').trim());
    if (missing.length > 0) {
      console.error(`i18n:check: ${missing.length} emoji(s) have no ${lang} name:`);
      for (const char of missing.slice(0, 20)) console.error(`  - ${char} (${enByChar.get(char) ?? '?'})`);
      problems.push(['Emoji names', missing.length]);
    }
    const orphaned = Object.keys(localized).filter((char) => !charSet.has(char));
    if (orphaned.length > 0) {
      console.error(
        `i18n:check: ${orphaned.length} ${lang} emoji name(s) name a character no catalog ships:`
      );
      for (const char of orphaned.slice(0, 20)) console.error(`  - ${char}`);
      problems.push(['Emoji names', orphaned.length]);
    }
  }
}

/**
 * Plural families must cover every category `Intl.PluralRules` can select for
 * the language. A missing category silently shows the wrong form, and the
 * categories come from the runtime so they stay right if a language is added.
 */
function pluralCategoryProblems(catalog) {
  const problems = [];
  for (const locale of Object.keys(catalog)) {
    const values = flattenValues(catalog[locale]);
    const keys = [...values.keys()];
    // `String.replace` would return the empty replacement, not the captured
    // family, so read the capture directly.
    const families = new Set(
      keys
        .map((key) => PLURAL_SUFFIX_RE.exec(key)?.[1])
        .filter((family) => family !== undefined && family !== '')
    );
    if (families.size === 0) continue;

    const rules = new Intl.PluralRules(locale);
    const reachable = new Set();
    for (const sample of [0, 1, 2, 5, 1000000, 2000000]) reachable.add(rules.select(sample));

    for (const family of families) {
      const present = new Set(
        keys.filter((key) => key.startsWith(`${family}_`)).map((key) => key.slice(family.length + 1))
      );
      for (const category of reachable) {
        if (!present.has(category)) {
          problems.push([
            'Plural categories',
            `${locale}.json: ${family}_${category} is missing (the language selects it)`,
          ]);
        }
      }
    }
  }
  return problems;
}

/**
 * User-facing text written inline instead of through the catalog. The key
 * checks only see strings that already have a key, so an English literal in
 * JSX would ship untranslated and nothing would notice.
 *
 * A value is accepted when it is an expression (already localized) or an exact
 * catalog value (a translation that exists but was not wired up). Empty
 * `alt=""` is deliberate decoration and is skipped.
 */
function inlineAttributeProblems() {
  const ATTRIBUTES = ['title', 'aria-label', 'placeholder', 'alt'];
  const attributePattern = new RegExp(`\\b(${ATTRIBUTES.join('|')})="([^"]*)"`, 'g');
  const BRAND_ONLY = /^(CyberNotes|CyberGems)( Logo)?$/;
  // A URL scheme, a file extension or a code token is shown verbatim in every
  // language, so it is not a translatable string.
  const SYNTAX_ONLY = /^(https?:\/\/|www\.|\.\w+|[\w.-]+\/)$/;
  const referenceValues = new Set(
    flattenValues(JSON.parse(fs.readFileSync(path.join(localesDir, `${DEFAULT_LOCALE}.json`), 'utf8'))).values()
  );

  const problems = [];
  const files = SCAN_DIRS.flatMap((dir) => [...sourceFiles(dir, ['.ts', '.tsx'])]).sort();
  for (const file of files) {
    if (/\.test\.tsx?$/.test(file)) continue;
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*(\/\/|\*)/.test(line)) continue;
      for (const match of line.matchAll(attributePattern)) {
        const [, attribute, value] = match;
        if (value === '') continue;
        if (!/[A-Za-zÀ-ÿ]/.test(value)) continue;
        if (BRAND_ONLY.test(value) || SYNTAX_ONLY.test(value)) continue;
        const kind = referenceValues.has(value) ? 'key exists but not wired' : 'no catalog key';
        problems.push([
          'Inline UI strings',
          `${path.relative(root, file)}:${i + 1}  ${attribute}  ${kind}  "${value}"`,
        ]);
      }
    }
  }
  return problems;
}

/**
 * A per-language table that misses a language the app ships.
 *
 * This repo had one: CharacterMapModal described 297 characters with an
 * `es`/`en` pair and picked between them with `language === 'es'`, so German,
 * French, Italian and Portuguese all read English. No catalog key is involved,
 * which is why no other check can see it.
 *
 * The rule counts languages, it does not match a shape. A correct six-language
 * table still writes `en: '…', es: '…'` on one line, so a pair match would fail
 * the fix along with the bug. Each entry is checked on its own: reading the
 * codes for a whole block passes as soon as one entry names them all, which is
 * how a partial revert slips through.
 *
 * A file whose per-language terms are data rather than text goes in the skip
 * map with the reason written next to it. The map is empty because this repo
 * has none.
 */
const INLINE_LANGUAGE_MAP_SKIP = new Map();
// A typed table writes `: Record<…>` between the name and the initializer, so
// the annotation is skipped instead of requiring a bare `NAME = {`.
const DESC_BLOCK_RE = /\bconst\s+([A-Za-z_$][\w$]*)\s*(?::\s*[^=\n]+)?=\s*\{/g;
const ENTRY_HEAD_RE = /([A-Za-z][\w]*)\s*:\s*\{/g;
const LANGUAGE_KEY_RE = /(?:^|[\s{,])([a-z]{2})\s*:\s*['"`]/g;

/** Index of the `}` that closes the `{` at `open`, or -1 when unbalanced. */
function closingBrace(source, open) {
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    const char = source[i];
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function inlineLanguageTableProblems(source, locales = LOCALES) {
  const problems = [];
  const shipped = new Set(locales);
  for (const block of source.matchAll(DESC_BLOCK_RE)) {
    const [, name] = block;
    const open = block.index + block[0].length - 1;
    const close = closingBrace(source, open);
    if (close === -1) continue;
    const body = source.slice(open + 1, close);
    for (const entry of body.matchAll(ENTRY_HEAD_RE)) {
      const entryOpen = entry.index + entry[0].length - 1;
      const entryClose = closingBrace(body, entryOpen);
      const entryBody =
        entryClose === -1 ? body.slice(entryOpen + 1) : body.slice(entryOpen + 1, entryClose);
      const present = new Set([...entryBody.matchAll(LANGUAGE_KEY_RE)].map((m) => m[1]));
      // A per-language entry names a shipped code anywhere inside it.
      if (![...present].some((code) => shipped.has(code))) continue;
      const missing = locales.filter((code) => !present.has(code));
      if (missing.length === 0) continue;
      const line = source.slice(0, open + 1 + entry.index).split('\n').length;
      // A nested entry repeats what its parent already carries; report the
      // outermost one only.
      if (problems.some((problem) => problem.line === line)) continue;
      problems.push({ name, entry: entry[1], missing, line });
    }
  }
  return problems;
}

function inlineLanguageMapProblems() {
  const problems = [];
  const files = SCAN_DIRS.flatMap((dir) => [...sourceFiles(dir, ['.ts', '.tsx'])]).sort();
  for (const file of files) {
    if (/\.test\.tsx?$/.test(file)) continue;
    const relative = path.relative(root, file).split(path.sep).join('/');
    if (INLINE_LANGUAGE_MAP_SKIP.has(relative)) continue;
    const source = fs.readFileSync(file, 'utf8');
    for (const problem of inlineLanguageTableProblems(source)) {
      problems.push([
        'Inline language maps',
        `${relative}:${problem.line}  ${problem.name}.${problem.entry} lacks ${problem.missing.join(', ')}`,
      ]);
    }
  }
  return problems;
}

module.exports = {
  placeholders,
  pluralBase,
  isExtraPluralForm,
  pluralReference,
  flatten,
  flattenValues,
  collectUsedKeys,
  recordFailure,
  printFailureSummary,
  inlineLanguageTableProblems,
};

if (require.main === module) main();
