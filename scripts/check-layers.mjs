#!/usr/bin/env node
// Enforces the dependency direction in AGENTS.md: components -> hooks -> lib -> types.
// Non-test code in src/hooks and src/lib may not import runtime values from src/components (import type is fine).
import fs from 'node:fs';
import path from 'node:path';

const src = path.resolve(import.meta.dirname, '..', 'src');
const IMPORT_RE = /^\s*(import|export)\s+(type\s+)?[^;]*?from\s+['"]([^'"]+)['"]/gms;
const errors = [];

for (const layer of ['hooks', 'lib']) {
  for (const rel of fs.readdirSync(path.join(src, layer), { recursive: true })) {
    if (!/\.(ts|tsx)$/.test(rel) || /\.test\.(ts|tsx)$/.test(rel)) continue;
    const file = path.join(src, layer, rel);
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(IMPORT_RE)) {
      if (m[2] || !m[3].startsWith('.')) continue;
      const target = path.relative(src, path.resolve(path.dirname(file), m[3]));
      if (target.split(path.sep)[0] === 'components') {
        errors.push(`${path.relative(path.dirname(src), file)}: imports ${m[3]} (move it down a layer, or use import type)`);
      }
    }
  }
}

if (errors.length) {
  console.error(`layer check failed (hooks/lib -> components):\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log('layer check ok: hooks/ and lib/ import nothing at runtime from components/.');
