#!/usr/bin/env node
// Measures the React Compiler rule findings without enforcing them.
//
// The regular guard (`lint:hooks`) only enforces rules-of-hooks and
// exhaustive-deps. This probe applies the full recommended set read-only and
// prints a summary per rule, so the remaining debt can be tracked over time.
// By default it exits 0; `--check` compares the count against the committed
// baseline and fails on regressions (a ratchet, not a cleanup gate).
//
// Usage:
//   npm run lint:compiler                 # summary for src and electron
//   npm run lint:compiler -- --list       # one line per finding
//   npm run lint:compiler -- --check      # fail if findings exceed the baseline
//   npm run lint:compiler -- --report out.txt
//   npm run lint:compiler -- src/App.tsx  # limit to a path

import { ESLint } from 'eslint';
import fs from 'node:fs';
import reactHooks from 'eslint-plugin-react-hooks';
import path from 'node:path';
import tseslint from 'typescript-eslint';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
let list = false;
let check = false;
let reportPath = null;
const patterns = [];
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === '--list') list = true;
  else if (arg === '--check') check = true;
  else if (arg === '--report') reportPath = args[++index] ?? null;
  else if (arg.startsWith('--report=')) reportPath = arg.slice('--report='.length);
  else if (!arg.startsWith('--')) patterns.push(arg);
}

const eslint = new ESLint({
  cwd: root,
  errorOnUnmatchedPattern: false,
  overrideConfigFile: true,
  overrideConfig: [
    {
      ignores: ['dist/**', 'dist-electron/**', 'release/**', 'node_modules/**', 'artifacts/**'],
    },
    {
      files: ['**/*.{ts,tsx}'],
      languageOptions: { parser: tseslint.parser },
      plugins: { 'react-hooks': reactHooks },
      rules: { ...reactHooks.configs.recommended.rules },
    },
  ],
});

const results = await eslint.lintFiles(patterns.length > 0 ? patterns : ['src']);

const counts = new Map();
const findings = [];
for (const result of results) {
  for (const message of result.messages) {
    const rule = message.ruleId ?? '(parse error)';
    counts.set(rule, (counts.get(rule) ?? 0) + 1);
    findings.push({
      file: path.relative(root, result.filePath).split(path.sep).join('/'),
      line: message.line,
      column: message.column,
      rule,
      text: message.message.split('\n')[0],
    });
  }
}

const total = findings.length;
const summaryLines = [`React Compiler probe: ${total} findings in ${results.length} files`];
for (const [rule, count] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
  summaryLines.push(`  ${String(count).padStart(4)}  ${rule}`);
}
const sortedFindings = [...findings].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
const findingLines = sortedFindings.map(finding =>
  `  ${finding.file}:${finding.line}:${finding.column}  ${finding.rule}  ${finding.text}`);
console.log(summaryLines.join('\n'));
if (list) {
  console.log('');
  console.log(findingLines.join('\n'));
}
if (reportPath) {
  fs.mkdirSync(path.dirname(path.resolve(root, reportPath)), { recursive: true });
  fs.writeFileSync(path.resolve(root, reportPath), [...summaryLines, '', ...findingLines].join('\n') + '\n');
}
if (check) {
  const baselinePath = path.join(root, 'scripts', 'lint-compiler-baseline.json');
  const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
  const regressions = [];
  if (total > baseline.total) regressions.push(`total ${total} > baseline ${baseline.total}`);
  for (const [rule, count] of counts) {
    const allowed = baseline.rules?.[rule] ?? 0;
    if (count > allowed) regressions.push(`${rule}: ${count} > baseline ${allowed}`);
  }
  if (regressions.length > 0) {
    console.error(`React Compiler ratchet failed:\n  ${regressions.join('\n  ')}`);
    process.exitCode = 1;
  } else {
    console.log(`React Compiler ratchet OK (${total} findings <= baseline ${baseline.total})`);
  }
}
