import React from 'react';
import { tokenizeLine } from './codeHighlighterTokenize';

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

export { tokenizeLine };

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
        className={`text-inherit rounded-[2px] ${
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
