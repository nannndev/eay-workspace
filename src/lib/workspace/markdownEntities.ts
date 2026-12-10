/**
 * Smart entity detection and extraction for assistant Markdown responses:
 * - Workspace file paths with optional :line(:col) suffix
 * - Shell / CLI commands in inline code spans
 * - External URLs & localhost dev URLs
 * - Source citation links for Research / web-grounded answers
 */

export interface DetectedFileRef {
  path: string;
  line?: number;
  col?: number;
  raw: string;
}

export interface ExtractedSourceLink {
  index: number;
  url: string;
  title: string;
  host: string;
  isLocalhost: boolean;
}

const KNOWN_FILE_EXTS = new Set([
  'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs',
  'rs', 'py', 'go', 'java', 'kt', 'swift', 'rb', 'php', 'c', 'cpp', 'h', 'hpp', 'cs',
  'html', 'htm', 'css', 'scss', 'sass', 'less', 'svg',
  'json', 'jsonc', 'yaml', 'yml', 'toml', 'xml', 'ini', 'env', 'conf',
  'md', 'mdx', 'txt', 'csv', 'tsv', 'sql', 'graphql', 'gql', 'prisma',
  'sh', 'bash', 'zsh', 'fish', 'ps1', 'bat', 'dockerfile', 'lock',
]);

const KNOWN_EXACT_FILENAMES = new Set([
  'package.json',
  'tsconfig.json',
  'vite.config.ts',
  'vite.config.js',
  'cargo.toml',
  'cargo.lock',
  'dockerfile',
  'makefile',
  'readme.md',
  'changelog.md',
  '.gitignore',
  '.env',
  '.env.example',
  '.env.local',
]);

const SHELL_COMMAND_PREFIXES = [
  'npm ', 'npx ', 'pnpm ', 'yarn ', 'bun ', 'bunx ',
  'cargo ', 'rustc ', 'rustup ',
  'git ', 'gh ',
  'docker ', 'docker-compose ', 'kubectl ',
  'python ', 'python3 ', 'pip ', 'pytest ', 'uv ',
  'node ', 'tsx ', 'vitest ', 'jest ', 'eslint ', 'tsc ',
  'curl ', 'wget ', 'ssh ', 'cd ', 'ls ', 'mkdir ', 'rm ', 'cp ', 'mv ', 'cat ', 'grep ', 'rg ',
  'eay-gateway ', 'eay ',
];

/**
 * Checks whether an inline code token represents a workspace file path (with optional :line[:col]).
 */
export function parseFilePathRef(rawToken: string): DetectedFileRef | null {
  const trimmed = rawToken.trim();
  if (!trimmed || trimmed.length > 220) return null;
  if (/\s/.test(trimmed)) return null;
  if (/^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)) return null;
  if (trimmed.startsWith('--') || trimmed.startsWith('v0.') || trimmed.startsWith('v1.')) return null;

  // Strip optional :line or :line:col suffix
  const lineMatch = trimmed.match(/^(.+?):(\d+)(?::(\d+))?$/);
  const basePath = lineMatch ? lineMatch[1] : trimmed;
  const line = lineMatch ? Number(lineMatch[2]) : undefined;
  const col = lineMatch?.[3] ? Number(lineMatch[3]) : undefined;

  // Clean leading ./
  const normalized = basePath.replace(/^\.\//, '');
  if (!normalized || normalized.startsWith('..') || normalized.endsWith('/')) return null;
  if (!/^[a-zA-Z0-9._/@-]+$/.test(normalized)) return null;

  const lower = normalized.toLowerCase();
  const baseName = lower.split('/').pop() || lower;
  if (KNOWN_EXACT_FILENAMES.has(baseName)) {
    return { path: normalized, line, col, raw: trimmed };
  }

  const extMatch = baseName.match(/\.([a-z0-9]+)$/);
  if (!extMatch) return null;
  const ext = extMatch[1];
  if (!KNOWN_FILE_EXTS.has(ext)) return null;

  // Avoid matching domain names like `example.com` or version numbers like `react.19`
  const hasSlash = normalized.includes('/');
  if (!hasSlash && (ext === 'com' || ext === 'io' || ext === 'org' || ext === 'net')) {
    return null;
  }

  return { path: normalized, line, col, raw: trimmed };
}

/**
 * Checks whether an inline code token looks like a runnable CLI/shell command.
 */
export function isInlineShellCommand(rawToken: string): boolean {
  const trimmed = rawToken.trim();
  if (trimmed.length < 4 || trimmed.length > 200) return false;
  const lower = trimmed.toLowerCase();
  return SHELL_COMMAND_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

/**
 * Determines if a URL is a localhost / local dev server URL.
 */
export function isLocalhostUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const h = parsed.hostname.toLowerCase();
    return h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h.endsWith('.local');
  } catch {
    return false;
  }
}

export function formatUrlHost(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    return parsed.port ? `${host}:${parsed.port}` : host;
  } catch {
    return url;
  }
}

/**
 * Extracts unique clickable web sources referenced inside an assistant markdown message.
 * Preserves first-seen order so `[1]`, `[2]` citations can map cleanly to sources.
 */
export function extractSourceLinks(markdown: string): ExtractedSourceLink[] {
  if (!markdown || !markdown.includes('http')) return [];
  // Strip fenced code blocks so code examples don't pollute citation sources
  const stripped = markdown.replace(/```[\s\S]*?```/g, '');
  const seen = new Map<string, ExtractedSourceLink>();

  // 1. Named markdown links [title](url)
  const mdLinkRe = /\[([^\]\n]{1,120})\]\((https?:\/\/[^\s)<>]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = mdLinkRe.exec(stripped)) !== null) {
    const rawTitle = m[1].replace(/[`*_]/g, '').trim();
    const url = m[2].replace(/[.,;:!?]+$/, '');
    if (seen.has(url)) continue;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      const host = formatUrlHost(url);
      const title =
        rawTitle && !/^\d+$/.test(rawTitle) && rawTitle.toLowerCase() !== 'source'
          ? rawTitle
          : host;
      seen.set(url, {
        index: seen.size + 1,
        url,
        title,
        host,
        isLocalhost: isLocalhostUrl(url),
      });
    } catch {
      // Ignore malformed URLs
    }
  }

  // 2. Bare URLs not already captured
  const bareUrlRe = /(?<![(\[])https?:\/\/[^\s<>()\]"']+/g;
  while ((m = bareUrlRe.exec(stripped)) !== null) {
    const url = m[0].replace(/[.,;:!?*`]+$/, '');
    if (seen.has(url)) continue;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      const host = formatUrlHost(url);
      const pathHint = parsed.pathname && parsed.pathname !== '/'
        ? parsed.pathname.split('/').filter(Boolean).slice(-1)[0]?.replace(/[-_]/g, ' ')
        : '';
      seen.set(url, {
        index: seen.size + 1,
        url,
        title: pathHint ? `${host} · ${pathHint}` : host,
        host,
        isLocalhost: isLocalhostUrl(url),
      });
    } catch {
      // Ignore malformed URLs
    }
  }

  return Array.from(seen.values()).slice(0, 12);
}

/**
 * Converts a parsed markdown table into clean RFC-4180 CSV text for download or Canvas export.
 */
export function markdownTableToCsv(headers: string[], rows: string[][]): string {
  const escapeCell = (val: string) => {
    const clean = val.replace(/\*\*|`|~~/g, '').trim();
    if (/[",\n]/.test(clean)) {
      return `"${clean.replace(/"/g, '""')}"`;
    }
    return clean;
  };
  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => headers.map((_, ci) => escapeCell(row[ci] ?? '')).join(',')),
  ];
  return lines.join('\n');
}
