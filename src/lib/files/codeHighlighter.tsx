import React from 'react';

export type FilePreviewKind =
  | 'none'
  | 'markdown'
  | 'html'
  | 'json'
  | 'svg'
  | 'csv'
  | 'image'
  | 'pdf';

export interface LanguageInfo {
  id: string;
  label: string;
  previewKind: FilePreviewKind;
}

export type TokenType =
  | 'plain'
  | 'keyword'
  | 'string'
  | 'comment'
  | 'number'
  | 'type'
  | 'function'
  | 'property'
  | 'tag'
  | 'attr'
  | 'operator';

export interface SyntaxToken {
  type: TokenType;
  value: string;
}

const EXT_LANGUAGE_MAP: Record<string, LanguageInfo> = {
  ts: { id: 'typescript', label: 'TypeScript', previewKind: 'none' },
  tsx: { id: 'tsx', label: 'TypeScript React', previewKind: 'none' },
  mts: { id: 'typescript', label: 'TypeScript (ESM)', previewKind: 'none' },
  cts: { id: 'typescript', label: 'TypeScript (CJS)', previewKind: 'none' },
  js: { id: 'javascript', label: 'JavaScript', previewKind: 'none' },
  jsx: { id: 'jsx', label: 'JavaScript React', previewKind: 'none' },
  mjs: { id: 'javascript', label: 'JavaScript (ESM)', previewKind: 'none' },
  cjs: { id: 'javascript', label: 'JavaScript (CJS)', previewKind: 'none' },
  rs: { id: 'rust', label: 'Rust', previewKind: 'none' },
  py: { id: 'python', label: 'Python', previewKind: 'none' },
  go: { id: 'go', label: 'Go', previewKind: 'none' },
  java: { id: 'typescript', label: 'Java', previewKind: 'none' },
  kt: { id: 'typescript', label: 'Kotlin', previewKind: 'none' },
  kts: { id: 'typescript', label: 'Kotlin Script', previewKind: 'none' },
  swift: { id: 'typescript', label: 'Swift', previewKind: 'none' },
  c: { id: 'typescript', label: 'C', previewKind: 'none' },
  h: { id: 'typescript', label: 'C Header', previewKind: 'none' },
  cpp: { id: 'typescript', label: 'C++', previewKind: 'none' },
  cc: { id: 'typescript', label: 'C++', previewKind: 'none' },
  hpp: { id: 'typescript', label: 'C++ Header', previewKind: 'none' },
  cs: { id: 'typescript', label: 'C#', previewKind: 'none' },
  rb: { id: 'python', label: 'Ruby', previewKind: 'none' },
  php: { id: 'typescript', label: 'PHP', previewKind: 'none' },
  dart: { id: 'typescript', label: 'Dart', previewKind: 'none' },
  zig: { id: 'rust', label: 'Zig', previewKind: 'none' },
  lua: { id: 'python', label: 'Lua', previewKind: 'none' },
  sol: { id: 'typescript', label: 'Solidity', previewKind: 'none' },
  proto: { id: 'typescript', label: 'Protocol Buffers', previewKind: 'none' },
  prisma: { id: 'typescript', label: 'Prisma', previewKind: 'none' },
  graphql: { id: 'typescript', label: 'GraphQL', previewKind: 'none' },
  gql: { id: 'typescript', label: 'GraphQL', previewKind: 'none' },
  html: { id: 'html', label: 'HTML', previewKind: 'html' },
  htm: { id: 'html', label: 'HTML', previewKind: 'html' },
  svg: { id: 'html', label: 'SVG', previewKind: 'svg' },
  xml: { id: 'html', label: 'XML', previewKind: 'none' },
  vue: { id: 'html', label: 'Vue', previewKind: 'none' },
  svelte: { id: 'html', label: 'Svelte', previewKind: 'none' },
  astro: { id: 'html', label: 'Astro', previewKind: 'none' },
  css: { id: 'css', label: 'CSS', previewKind: 'none' },
  scss: { id: 'css', label: 'SCSS', previewKind: 'none' },
  sass: { id: 'css', label: 'Sass', previewKind: 'none' },
  less: { id: 'css', label: 'Less', previewKind: 'none' },
  json: { id: 'json', label: 'JSON', previewKind: 'json' },
  jsonc: { id: 'json', label: 'JSONC', previewKind: 'json' },
  csv: { id: 'text', label: 'CSV', previewKind: 'csv' },
  tsv: { id: 'text', label: 'TSV', previewKind: 'csv' },
  png: { id: 'text', label: 'PNG Image', previewKind: 'image' },
  jpg: { id: 'text', label: 'JPEG Image', previewKind: 'image' },
  jpeg: { id: 'text', label: 'JPEG Image', previewKind: 'image' },
  gif: { id: 'text', label: 'GIF Image', previewKind: 'image' },
  webp: { id: 'text', label: 'WebP Image', previewKind: 'image' },
  ico: { id: 'text', label: 'Icon', previewKind: 'image' },
  avif: { id: 'text', label: 'AVIF Image', previewKind: 'image' },
  bmp: { id: 'text', label: 'BMP Image', previewKind: 'image' },
  pdf: { id: 'text', label: 'PDF Document', previewKind: 'pdf' },
  md: { id: 'markdown', label: 'Markdown', previewKind: 'markdown' },
  markdown: { id: 'markdown', label: 'Markdown', previewKind: 'markdown' },
  mdx: { id: 'markdown', label: 'MDX', previewKind: 'markdown' },
  yml: { id: 'yaml', label: 'YAML', previewKind: 'none' },
  yaml: { id: 'yaml', label: 'YAML', previewKind: 'none' },
  toml: { id: 'toml', label: 'TOML', previewKind: 'none' },
  ini: { id: 'toml', label: 'INI', previewKind: 'none' },
  lock: { id: 'toml', label: 'Lockfile', previewKind: 'none' },
  sh: { id: 'shell', label: 'Shell', previewKind: 'none' },
  bash: { id: 'shell', label: 'Bash', previewKind: 'none' },
  zsh: { id: 'shell', label: 'Zsh', previewKind: 'none' },
  fish: { id: 'shell', label: 'Fish', previewKind: 'none' },
  sql: { id: 'sql', label: 'SQL', previewKind: 'none' },
  diff: { id: 'diff', label: 'Diff', previewKind: 'none' },
  patch: { id: 'diff', label: 'Patch', previewKind: 'none' },
  env: { id: 'env', label: 'Environment', previewKind: 'none' },
  dockerfile: { id: 'shell', label: 'Dockerfile', previewKind: 'none' },
  diagram: { id: 'diagram', label: 'Architecture', previewKind: 'none' },
  architecture: { id: 'diagram', label: 'Architecture', previewKind: 'none' },
  tree: { id: 'diagram', label: 'Tree', previewKind: 'none' },
};

export function isCodeLanguage(langId: string): boolean {
  return Boolean(langId) && langId !== 'text';
}

export function detectLanguage(pathOrLang: string): LanguageInfo {
  const clean = pathOrLang.trim().toLowerCase();
  if (!clean) return { id: 'text', label: 'Plain Text', previewKind: 'none' };

  // Direct language match
  if (EXT_LANGUAGE_MAP[clean]) return EXT_LANGUAGE_MAP[clean];
  if (clean === 'typescript') return EXT_LANGUAGE_MAP.ts;
  if (clean === 'javascript') return EXT_LANGUAGE_MAP.js;
  if (clean === 'rust') return EXT_LANGUAGE_MAP.rs;
  if (clean === 'python') return EXT_LANGUAGE_MAP.py;
  if (clean === 'golang') return EXT_LANGUAGE_MAP.go;
  if (clean === 'shell' || clean === 'console') return EXT_LANGUAGE_MAP.sh;
  if (clean === 'image') return EXT_LANGUAGE_MAP.png;

  const base = clean.split('/').pop() || clean;
  if (base === 'dockerfile' || base.startsWith('dockerfile.')) return EXT_LANGUAGE_MAP.dockerfile;
  if (base.startsWith('.env')) return EXT_LANGUAGE_MAP.env;
  if (base === 'makefile') return { id: 'shell', label: 'Makefile', previewKind: 'none' };

  const dotIdx = base.lastIndexOf('.');
  if (dotIdx !== -1) {
    const ext = base.slice(dotIdx + 1);
    if (EXT_LANGUAGE_MAP[ext]) return EXT_LANGUAGE_MAP[ext];
  }

  return { id: 'text', label: 'Plain Text', previewKind: 'none' };
}

/**
 * Enhanced language detector for fenced code blocks: auto-detects unlabeled
 * architecture diagrams, crate/directory trees, and flow specs (as in architecture.md).
 */
export function detectCodeBlockLanguage(pathOrLang: string, code?: string): LanguageInfo {
  const detected = detectLanguage(pathOrLang);
  if (detected.id !== 'text' || !code) return detected;

  const hasTreeChars = /[├└│▼▲→←⇄]/.test(code);
  const hasHttpFlow = /\b(GET|POST|PUT|PATCH|DELETE)\s+\/[a-zA-Z0-9_/:.-]+/.test(code);
  const hasLoopSpec = /^\s*(loop\s*\(|for each\b|policies\s*=|offered\s*=)/m.test(code);

  if (hasTreeChars || hasHttpFlow || hasLoopSpec) {
    return {
      id: 'diagram',
      label: hasHttpFlow ? 'Request Flow' : /[├└]/.test(code) ? 'Architecture Tree' : 'Architecture',
      previewKind: 'none',
    };
  }
  return detected;
}

const JS_KEYWORDS = new Set([
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger',
  'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally',
  'for', 'from', 'function', 'if', 'implements', 'import', 'in', 'instanceof', 'interface',
  'let', 'new', 'null', 'of', 'package', 'private', 'protected', 'public', 'readonly',
  'return', 'static', 'super', 'switch', 'this', 'throw', 'true', 'try', 'type', 'typeof',
  'undefined', 'var', 'void', 'while', 'with', 'yield', 'as', 'is', 'keyof', 'satisfies',
]);

const RUST_KEYWORDS = new Set([
  'as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'dyn', 'else', 'enum',
  'extern', 'false', 'fn', 'for', 'if', 'impl', 'in', 'let', 'loop', 'match', 'mod',
  'move', 'mut', 'pub', 'ref', 'return', 'self', 'Self', 'static', 'struct', 'super',
  'trait', 'true', 'type', 'unsafe', 'use', 'where', 'while', 'Some', 'None', 'Ok', 'Err',
]);

const PYTHON_KEYWORDS = new Set([
  'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del',
  'elif', 'else', 'except', 'False', 'finally', 'for', 'from', 'global', 'if', 'import',
  'in', 'is', 'lambda', 'None', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return',
  'True', 'try', 'while', 'with', 'yield', 'match', 'case', 'self',
]);

const GO_KEYWORDS = new Set([
  'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else', 'fallthrough',
  'for', 'func', 'go', 'goto', 'if', 'import', 'interface', 'map', 'package', 'range',
  'return', 'select', 'struct', 'switch', 'type', 'var', 'true', 'false', 'nil',
]);

const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
  'CREATE', 'TABLE', 'ALTER', 'DROP', 'INDEX', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER',
  'ON', 'AS', 'ORDER', 'BY', 'GROUP', 'HAVING', 'LIMIT', 'OFFSET', 'AND', 'OR', 'NOT',
  'NULL', 'IS', 'IN', 'EXISTS', 'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'DISTINCT',
  'UNION', 'ALL', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'BEGIN', 'COMMIT', 'ROLLBACK',
]);

const SHELL_KEYWORDS = new Set([
  'if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'while', 'case', 'esac',
  'function', 'return', 'export', 'local', 'readonly', 'set', 'unset', 'echo', 'exit',
  'cd', 'npm', 'npx', 'git', 'cargo', 'docker', 'curl', 'true', 'false',
]);

function getKeywordSet(lang: string): Set<string> {
  switch (lang) {
    case 'rust':
      return RUST_KEYWORDS;
    case 'python':
      return PYTHON_KEYWORDS;
    case 'go':
      return GO_KEYWORDS;
    case 'sql':
      return SQL_KEYWORDS;
    case 'shell':
      return SHELL_KEYWORDS;
    case 'typescript':
    case 'tsx':
    case 'javascript':
    case 'jsx':
    default:
      return JS_KEYWORDS;
  }
}

export function tokenizeLine(line: string, lang: string): SyntaxToken[] {
  if (!line) return [];
  if (lang === 'text') return [{ type: 'plain', value: line }];

  // Architecture / tree / request flow diagram highlighting (inspired by architecture.md)
  if (lang === 'diagram') {
    const tokens: SyntaxToken[] = [];
    // Detect crate/file tree lines with a right-hand column description: `├── providers.rs    description...`
    const treeDescMatch = line.match(
      /^(\s*(?:[│├└─ ]+)?)(?:([A-Za-z0-9_.-]+\/)|([A-Za-z0-9_.-]+\.[a-z0-9]+))(\s{2,})(.+)$/
    );
    if (treeDescMatch) {
      const [, prefix, dirName, fileName, gap, desc] = treeDescMatch;
      if (prefix) tokens.push({ type: 'operator', value: prefix });
      if (dirName) tokens.push({ type: 'type', value: dirName });
      if (fileName) tokens.push({ type: 'function', value: fileName });
      tokens.push({ type: 'plain', value: gap });
      tokens.push({ type: 'comment', value: desc });
      return tokens;
    }

    const diagRegex =
      /([├└]──|[├└]─|[│▼▲]|→|←|⇄|\b(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b|\b(?:non-2xx|2xx|3xx|4xx|5xx|\d{3})\b|\/[A-Za-z0-9_<>:.-]+(?:\/[A-Za-z0-9_<>:.-]*)*|\b[A-Za-z0-9_-]+\/|\b[A-Za-z_][A-Za-z0-9_]*(?:::[A-Za-z_][A-Za-z0-9_]*)*\([^)]*\)|\b[A-Za-z_][A-Za-z0-9_.]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*\b(?=\s*:)|\b(?:loop|for each|if|else|and|or|true|false|none)\b|<[a-zA-Z0-9_-]+>|\b[A-Z][A-Za-z0-9_]{2,}\b|`[^`]+`|\([^)]{3,}\))/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = diagRegex.exec(line)) !== null) {
      if (m.index > last) tokens.push({ type: 'plain', value: line.slice(last, m.index) });
      const raw = m[0];
      if (/^[├└│─]+$/.test(raw)) {
        tokens.push({ type: 'operator', value: raw });
      } else if (/^[▼▲→←⇄]$/.test(raw)) {
        tokens.push({ type: 'keyword', value: raw });
      } else if (/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|loop|for each|if|else|and|or|true|false|none)$/.test(raw)) {
        tokens.push({ type: 'keyword', value: raw });
      } else if (/^(non-2xx|2xx|3xx|4xx|5xx|\d{3})$/.test(raw)) {
        tokens.push({ type: 'number', value: raw });
      } else if (raw.startsWith('/') || raw.startsWith('`')) {
        tokens.push({ type: 'string', value: raw });
      } else if (raw.endsWith('/')) {
        tokens.push({ type: 'type', value: raw });
      } else if (raw.endsWith(')') && !raw.startsWith('(')) {
        tokens.push({ type: 'function', value: raw });
      } else if (raw.startsWith('<') && raw.endsWith('>')) {
        tokens.push({ type: 'tag', value: raw });
      } else if (raw.startsWith('(') && raw.endsWith(')')) {
        tokens.push({ type: 'comment', value: raw });
      } else if (/^[A-Z]/.test(raw)) {
        tokens.push({ type: 'type', value: raw });
      } else {
        tokens.push({ type: 'property', value: raw });
      }
      last = m.index + raw.length;
    }
    if (last < line.length) tokens.push({ type: 'plain', value: line.slice(last) });
    return tokens;
  }

  // Diff language: color by prefix
  if (lang === 'diff') {
    if (line.startsWith('@@')) return [{ type: 'function', value: line }];
    if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff ')) {
      return [{ type: 'keyword', value: line }];
    }
    if (line.startsWith('+')) return [{ type: 'string', value: line }];
    if (line.startsWith('-')) return [{ type: 'tag', value: line }];
    return [{ type: 'plain', value: line }];
  }

  // Markdown line highlighting
  if (lang === 'markdown') {
    if (/^\s*#{1,6}\s/.test(line)) return [{ type: 'keyword', value: line }];
    if (/^\s*```/.test(line)) return [{ type: 'comment', value: line }];
    if (/^\s*>\s?/.test(line)) return [{ type: 'comment', value: line }];
    const tokens: SyntaxToken[] = [];
    const mdRegex = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = mdRegex.exec(line)) !== null) {
      if (m.index > last) tokens.push({ type: 'plain', value: line.slice(last, m.index) });
      const raw = m[0];
      if (raw.startsWith('`')) tokens.push({ type: 'string', value: raw });
      else if (raw.startsWith('**')) tokens.push({ type: 'type', value: raw });
      else tokens.push({ type: 'function', value: raw });
      last = m.index + raw.length;
    }
    if (last < line.length) tokens.push({ type: 'plain', value: line.slice(last) });
    return tokens;
  }

  // JSON highlighting
  if (lang === 'json') {
    const tokens: SyntaxToken[] = [];
    const jsonRegex =
      /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|(\/\/.*$)/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = jsonRegex.exec(line)) !== null) {
      if (m.index > last) tokens.push({ type: 'plain', value: line.slice(last, m.index) });
      if (m[4]) {
        tokens.push({ type: 'comment', value: m[4] });
      } else if (m[1]) {
        tokens.push({ type: m[2] ? 'property' : 'string', value: m[1] });
        if (m[2]) tokens.push({ type: 'operator', value: m[2] });
      } else if (m[3]) {
        tokens.push({ type: 'keyword', value: m[3] });
      } else {
        tokens.push({ type: 'number', value: m[0] });
      }
      last = m.index + m[0].length;
    }
    if (last < line.length) tokens.push({ type: 'plain', value: line.slice(last) });
    return tokens;
  }

  // YAML / TOML / ENV highlighting
  if (lang === 'yaml' || lang === 'toml' || lang === 'env') {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('#')) return [{ type: 'comment', value: line }];
    if (lang === 'toml' && /^\[.*\]\s*$/.test(trimmed)) {
      return [{ type: 'type', value: line }];
    }
    const kvMatch =
      lang === 'yaml'
        ? line.match(/^(\s*-?\s*)([A-Za-z0-9_.-]+)(\s*:\s*)(.*)$/)
        : line.match(/^(\s*)([A-Za-z0-9_.-]+)(\s*=\s*)(.*)$/);
    if (kvMatch) {
      const tokens: SyntaxToken[] = [];
      if (kvMatch[1]) tokens.push({ type: 'plain', value: kvMatch[1] });
      tokens.push({ type: 'property', value: kvMatch[2] });
      tokens.push({ type: 'operator', value: kvMatch[3] });
      const val = kvMatch[4];
      if (val) {
        if (lang === 'toml' && val.trim().startsWith('{')) {
          const inlineRegex =
            /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|([A-Za-z0-9_.-]+)(\s*=\s*)|\b(true|false)\b|(-?\d+(?:\.\d+)?)|([{},])/g;
          let last = 0;
          let im: RegExpExecArray | null;
          while ((im = inlineRegex.exec(val)) !== null) {
            if (im.index > last) tokens.push({ type: 'plain', value: val.slice(last, im.index) });
            if (im[1]) tokens.push({ type: 'string', value: im[1] });
            else if (im[2]) {
              tokens.push({ type: 'attr', value: im[2] });
              tokens.push({ type: 'operator', value: im[3] });
            } else if (im[4]) tokens.push({ type: 'keyword', value: im[4] });
            else if (im[5]) tokens.push({ type: 'number', value: im[5] });
            else if (im[6]) tokens.push({ type: 'operator', value: im[6] });
            last = im.index + im[0].length;
          }
          if (last < val.length) tokens.push({ type: 'plain', value: val.slice(last) });
        } else if (/^(true|false|null|~)$/i.test(val.trim())) {
          tokens.push({ type: 'keyword', value: val });
        } else if (/^-?\d+(\.\d+)?$/.test(val.trim())) {
          tokens.push({ type: 'number', value: val });
        } else {
          tokens.push({ type: 'string', value: val });
        }
      }
      return tokens;
    }
    return [{ type: 'plain', value: line }];
  }

  // CSS highlighting
  if (lang === 'css') {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('/*') || trimmed.startsWith('*') || trimmed.endsWith('*/')) {
      return [{ type: 'comment', value: line }];
    }
    const propMatch = line.match(/^(\s*)([a-zA-Z-]+|--[a-zA-Z0-9-]+)(\s*:\s*)(.+?)(;?)$/);
    if (propMatch) {
      return [
        { type: 'plain', value: propMatch[1] },
        { type: 'property', value: propMatch[2] },
        { type: 'operator', value: propMatch[3] },
        { type: 'string', value: propMatch[4] },
        ...(propMatch[5] ? [{ type: 'operator' as const, value: propMatch[5] }] : []),
      ];
    }
    if (trimmed.startsWith('@')) return [{ type: 'keyword', value: line }];
    if (trimmed.includes('{')) return [{ type: 'type', value: line }];
    return [{ type: 'plain', value: line }];
  }

  // HTML / XML / SVG highlighting
  if (lang === 'html') {
    const tokens: SyntaxToken[] = [];
    const htmlRegex = /(<!--[\s\S]*?-->|<\/?[a-zA-Z][a-zA-Z0-9:-]*|\s+[a-zA-Z_:@-][a-zA-Z0-9_.:@-]*(?==)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/?>)/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = htmlRegex.exec(line)) !== null) {
      if (m.index > last) tokens.push({ type: 'plain', value: line.slice(last, m.index) });
      const raw = m[0];
      if (raw.startsWith('<!--')) tokens.push({ type: 'comment', value: raw });
      else if (raw.startsWith('<')) tokens.push({ type: 'tag', value: raw });
      else if (raw === '>' || raw === '/>') tokens.push({ type: 'tag', value: raw });
      else if (raw.startsWith('"') || raw.startsWith("'")) tokens.push({ type: 'string', value: raw });
      else tokens.push({ type: 'attr', value: raw });
      last = m.index + raw.length;
    }
    if (last < line.length) tokens.push({ type: 'plain', value: line.slice(last) });
    return tokens;
  }

  // General code languages (TS/JS/TSX/JSX/Rust/Python/Go/SQL/Shell)
  const keywords = getKeywordSet(lang);
  const hashComments = lang === 'python' || lang === 'shell';
  const sqlComments = lang === 'sql';
  const tokens: SyntaxToken[] = [];
  let i = 0;
  const len = line.length;

  while (i < len) {
    const ch = line[i];
    const next = line[i + 1];

    // Line comments
    if (
      (!hashComments && !sqlComments && ch === '/' && next === '/') ||
      (hashComments && ch === '#') ||
      (sqlComments && ch === '-' && next === '-')
    ) {
      tokens.push({ type: 'comment', value: line.slice(i) });
      break;
    }

    // Block comments on single line
    if (ch === '/' && next === '*') {
      const end = line.indexOf('*/', i + 2);
      const slice = end === -1 ? line.slice(i) : line.slice(i, end + 2);
      tokens.push({ type: 'comment', value: slice });
      i += slice.length;
      continue;
    }

    // Strings
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < len) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      tokens.push({ type: 'string', value: line.slice(i, j) });
      i = j;
      continue;
    }

    // JSX tags in tsx/jsx
    if ((lang === 'tsx' || lang === 'jsx') && ch === '<') {
      const tagMatch = line.slice(i).match(/^<\/?[A-Za-z][A-Za-z0-9._-]*/);
      if (tagMatch) {
        tokens.push({ type: 'tag', value: tagMatch[0] });
        i += tagMatch[0].length;
        continue;
      }
    }

    // Numbers
    if (/\d/.test(ch) && (i === 0 || !/[A-Za-z0-9_$]/.test(line[i - 1]))) {
      const numMatch = line.slice(i).match(/^(?:0x[0-9a-fA-F_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)/);
      if (numMatch) {
        tokens.push({ type: 'number', value: numMatch[0] });
        i += numMatch[0].length;
        continue;
      }
    }

    // Identifiers, keywords, types, functions, Rust macros
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < len && /[A-Za-z0-9_$]/.test(line[j])) j++;
      const word = line.slice(i, j);
      const checkWord = lang === 'sql' ? word.toUpperCase() : word;

      if (lang === 'rust' && line[j] === '!') {
        tokens.push({ type: 'function', value: `${word}!` });
        i = j + 1;
        continue;
      } else if (keywords.has(checkWord)) {
        tokens.push({ type: 'keyword', value: word });
      } else if (/^[A-Z][A-Za-z0-9_]*$/.test(word) && word.length > 1) {
        tokens.push({ type: 'type', value: word });
      } else if (line[j] === '(') {
        tokens.push({ type: 'function', value: word });
      } else if (lang === 'rust' && line[j] === ':' && line[j + 1] === ':') {
        tokens.push({ type: 'attr', value: word });
      } else if (i > 0 && line[i - 1] === '.') {
        tokens.push({ type: 'property', value: word });
      } else {
        tokens.push({ type: 'plain', value: word });
      }
      i = j;
      continue;
    }

    // Plain / punctuation run
    let j = i + 1;
    while (
      j < len &&
      !/[A-Za-z0-9_$"'`/#<-]/.test(line[j])
    ) {
      j++;
    }
    tokens.push({ type: 'plain', value: line.slice(i, j) });
    i = j;
  }

  return tokens;
}

const BLOCK_COMMENT_LANGS = new Set([
  'typescript',
  'tsx',
  'javascript',
  'jsx',
  'rust',
  'go',
  'css',
  'sql',
]);

/**
 * Multi-line-aware tokenizer that preserves block comment state (`/* ... *\/`, `<!-- ... -->`)
 * and Python triple-quoted string blocks across lines.
 */
export function tokenizeCodeLines(lines: string[], lang: string): SyntaxToken[][] {
  if (lang === 'text') {
    return lines.map((line) => (line ? [{ type: 'plain', value: line }] : []));
  }

  let blockMode: 'none' | 'c-comment' | 'html-comment' | 'py-double' | 'py-single' = 'none';
  const supportsCBlock = BLOCK_COMMENT_LANGS.has(lang);
  const supportsHtmlBlock = lang === 'html';
  const supportsPyTriple = lang === 'python';

  return lines.map((line) => {
    if (!line) return [];

    // Continue an open multi-line comment or docstring
    if (blockMode !== 'none') {
      const endDelimiter =
        blockMode === 'c-comment'
          ? '*/'
          : blockMode === 'html-comment'
          ? '-->'
          : blockMode === 'py-double'
          ? '"""'
          : "'''";
      const tokenType: TokenType =
        blockMode === 'c-comment' || blockMode === 'html-comment' ? 'comment' : 'string';
      const endIdx = line.indexOf(endDelimiter);
      if (endIdx === -1) {
        return [{ type: tokenType, value: line }];
      }
      const splitAt = endIdx + endDelimiter.length;
      blockMode = 'none';
      const head: SyntaxToken = { type: tokenType, value: line.slice(0, splitAt) };
      const rest = line.slice(splitAt);
      if (!rest) return [head];
      return [head, ...tokenizeLine(rest, lang)];
    }

    const tokens = tokenizeLine(line, lang);

    // Detect unclosed multi-line delimiters on this line
    if (supportsCBlock) {
      const lastToken = tokens[tokens.length - 1];
      if (
        lastToken &&
        lastToken.type === 'comment' &&
        lastToken.value.startsWith('/*') &&
        !lastToken.value.endsWith('*/')
      ) {
        blockMode = 'c-comment';
      }
    } else if (supportsHtmlBlock) {
      const openIdx = line.lastIndexOf('<!--');
      const closeIdx = line.lastIndexOf('-->');
      if (openIdx !== -1 && openIdx > closeIdx) {
        blockMode = 'html-comment';
      }
    } else if (supportsPyTriple) {
      const doubleCount = (line.match(/"""/g) || []).length;
      const singleCount = (line.match(/'''/g) || []).length;
      if (doubleCount % 2 === 1) {
        blockMode = 'py-double';
      } else if (singleCount % 2 === 1) {
        blockMode = 'py-single';
      }
    }

    return tokens;
  });
}

export const SYNTAX_TOKEN_CLASS: Record<TokenType, string> = {
  plain: '',
  keyword: 'text-[var(--syn-keyword)]',
  string: 'text-[var(--syn-string)]',
  comment: 'text-[var(--syn-comment)] italic',
  number: 'text-[var(--syn-number)]',
  type: 'text-[var(--syn-type)]',
  function: 'text-[var(--syn-function)]',
  property: 'text-[var(--syn-property)]',
  tag: 'text-[var(--syn-tag)]',
  attr: 'text-[var(--syn-attr)]',
  operator: 'text-[var(--syn-operator)]',
};

function highlightSearchInText(
  text: string,
  query: string,
  caseSensitive: boolean,
  keyPrefix: string,
  isActiveLine: boolean
): React.ReactNode {
  if (!query) return text;
  const haystack = caseSensitive ? text : text.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  if (!haystack.includes(needle)) return text;

  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  let matchIdx = 0;

  while (cursor < text.length) {
    const found = haystack.indexOf(needle, cursor);
    if (found === -1) {
      nodes.push(text.slice(cursor));
      break;
    }
    if (found > cursor) {
      nodes.push(text.slice(cursor, found));
    }
    nodes.push(
      <mark
        key={`${keyPrefix}_m${matchIdx++}`}
        className={`text-inherit rounded-[2px] px-[1px] ${
          isActiveLine
            ? 'bg-[var(--editor-find-active-bg)]'
            : 'bg-[var(--editor-find-bg)]'
        }`}
      >
        {text.slice(found, found + query.length)}
      </mark>
    );
    cursor = found + query.length;
  }

  return nodes;
}

export function renderSyntaxTokens(
  tokens: SyntaxToken[],
  searchQuery = '',
  caseSensitive = false,
  isActiveMatchLine = false
): React.ReactNode {
  if (!tokens || tokens.length === 0) return '\u00A0';
  return tokens.map((tok, idx) => {
    const tokenClass = SYNTAX_TOKEN_CLASS[tok.type];
    const content = searchQuery
      ? highlightSearchInText(tok.value, searchQuery, caseSensitive, `t${idx}`, isActiveMatchLine)
      : tok.value;

    if (!tokenClass) {
      return <React.Fragment key={idx}>{content}</React.Fragment>;
    }
    return (
      <span key={idx} className={tokenClass}>
        {content}
      </span>
    );
  });
}

export function renderHighlightedLine(
  line: string,
  lang: string,
  searchQuery = '',
  caseSensitive = false,
  isActiveMatchLine = false
): React.ReactNode {
  if (!line) return '\u00A0';
  return renderSyntaxTokens(tokenizeLine(line, lang), searchQuery, caseSensitive, isActiveMatchLine);
}
