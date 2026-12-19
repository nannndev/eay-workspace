import type { SyntaxToken } from './codeHighlighter';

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
