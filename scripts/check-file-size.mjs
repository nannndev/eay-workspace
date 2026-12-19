#!/usr/bin/env node
// Enforces the file-size standard in AGENTS.md: no source file under src/ may exceed MAX_LINES.
// Files that already did when the rule landed are listed in file-size-baseline.json and may only shrink.
// `--update` rewrites the baseline to the current offenders (use after splitting a file).
import fs from 'node:fs';
import path from 'node:path';

const MAX_LINES = 600;
const root = path.resolve(import.meta.dirname, '..');
const baselinePath = path.join(import.meta.dirname, 'file-size-baseline.json');

const countLines = (file) => {
  const text = fs.readFileSync(file, 'utf8');
  return text === '' ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
};

const sizes = {};
for (const rel of fs.readdirSync(path.join(root, 'src'), { recursive: true })) {
  if (!/\.(ts|tsx|css)$/.test(rel)) continue;
  const key = path.posix.join('src', rel.split(path.sep).join('/'));
  sizes[key] = countLines(path.join(root, key));
}

const offenders = Object.fromEntries(
  Object.entries(sizes).filter(([, n]) => n > MAX_LINES).sort(([a], [b]) => a.localeCompare(b)),
);

if (process.argv.includes('--update')) {
  fs.writeFileSync(baselinePath, JSON.stringify(offenders, null, 2) + '\n');
  console.log(`file-size baseline: ${Object.keys(offenders).length} file(s) over ${MAX_LINES} lines recorded.`);
  process.exit(0);
}

const baseline = fs.existsSync(baselinePath) ? JSON.parse(fs.readFileSync(baselinePath, 'utf8')) : {};
const errors = [];
for (const [file, n] of Object.entries(offenders)) {
  if (!(file in baseline)) errors.push(`${file}: ${n} lines (max ${MAX_LINES}). Split it.`);
  else if (n > baseline[file]) errors.push(`${file}: grew to ${n} lines (baseline ${baseline[file]}). Shrink or split it.`);
}
for (const [file, n] of Object.entries(baseline)) {
  const now = offenders[file];
  if (now === undefined || now < n) {
    errors.push(`${file}: baseline ${n} is stale (now ${sizes[file] ?? 'deleted'}). Run \`npm run check:size -- --update\`.`);
  }
}

if (errors.length) {
  console.error(`file-size check failed:\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log(`file-size check ok: ${Object.keys(offenders).length} baselined file(s) over ${MAX_LINES} lines, none grew.`);
