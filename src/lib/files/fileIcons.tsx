import React from 'react';

export interface OpenEditorFile {
  path: string;
  /** Baseline content from first load (or git HEAD original) for diffing */
  baselineContent: string;
  /** Latest content read from disk */
  diskContent: string;
  /** Current buffer in editor (may diverge from diskContent when user edits) */
  draftContent: string;
  /** Data URL for binary previews (images, PDFs) */
  dataUrl?: string;
  /** Resolved MIME type for preview/download */
  mimeType?: string;
  /** True when the file is binary (image, PDF, etc.) and shouldn't be text-edited */
  isBinary?: boolean;
  size?: number;
  truncated?: boolean;
  loading?: boolean;
  error?: string;
  /** Optional unified patch from git / agent when full before/after isn't available */
  patch?: string;
  changeSource?: 'git' | 'agent' | 'local' | 'disk';
  agentName?: string;
}

export interface FileIconMeta {
  id: string;
  label: string;
  colorClass: string;
}

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'avif', 'bmp']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a']);
const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'mkv', 'avi']);
const ARCHIVE_EXTS = new Set(['zip', 'tar', 'gz', 'tgz', 'bz2', 'xz', '7z', 'rar']);
const FONT_EXTS = new Set(['woff', 'woff2', 'ttf', 'otf', 'eot']);

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  ico: 'image/x-icon',
  avif: 'image/avif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  csv: 'text/csv',
  tsv: 'text/tab-separated-values',
  json: 'application/json',
  html: 'text/html',
  htm: 'text/html',
  md: 'text/markdown',
  txt: 'text/plain',
};

function getPathParts(path: string): { base: string; ext: string } {
  const clean = (path || '').trim().toLowerCase();
  const base = clean.split('/').pop() || clean;
  const dotIdx = base.lastIndexOf('.');
  const ext = dotIdx > 0 ? base.slice(dotIdx + 1) : '';
  return { base, ext };
}

export function getFileMimeType(path: string): string {
  const { ext } = getPathParts(path);
  return MIME_BY_EXT[ext] || 'application/octet-stream';
}

export function isImageFile(path: string): boolean {
  const { ext } = getPathParts(path);
  return IMAGE_EXTS.has(ext);
}

export function isPdfFile(path: string): boolean {
  const { ext } = getPathParts(path);
  return ext === 'pdf';
}

export function isBinaryPreviewFile(path: string): boolean {
  return isImageFile(path) || isPdfFile(path);
}

/**
 * Resolves exact filename & extension to a recognizable brand/language/tool icon identity.
 */
export function getFileIconMeta(path: string): FileIconMeta {
  const { base, ext } = getPathParts(path);

  // Exact filenames & config conventions first
  if (base === 'package.json') {
    return { id: 'npm', label: 'npm package', colorClass: 'text-[#CB3837]' };
  }
  if (
    base === 'package-lock.json' ||
    base === 'pnpm-lock.yaml' ||
    base === 'yarn.lock' ||
    base === 'bun.lockb' ||
    base === 'bun.lock' ||
    base === 'cargo.lock' ||
    ext === 'lock'
  ) {
    return { id: 'lock', label: 'Lockfile', colorClass: 'text-[#D97706]' };
  }
  if (base.startsWith('tsconfig') && ext === 'json') {
    return { id: 'tsconfig', label: 'TypeScript Config', colorClass: 'text-[#3178C6]' };
  }
  if (base.startsWith('vite.config.')) {
    return { id: 'vite', label: 'Vite Config', colorClass: 'text-[#9F55FF]' };
  }
  if (base.startsWith('vitest.config.')) {
    return { id: 'vitest', label: 'Vitest Config', colorClass: 'text-[#729B1B]' };
  }
  if (base.startsWith('next.config.')) {
    return { id: 'nextjs', label: 'Next.js Config', colorClass: 'text-[var(--text-primary)]' };
  }
  if (base.startsWith('tailwind.config.')) {
    return { id: 'tailwind', label: 'Tailwind Config', colorClass: 'text-[#06B6D4]' };
  }
  if (base.startsWith('eslint') || base === '.eslintrc' || base.startsWith('.eslintrc.')) {
    return { id: 'eslint', label: 'ESLint', colorClass: 'text-[#4B32C3]' };
  }
  if (base.startsWith('prettier') || base.startsWith('.prettier')) {
    return { id: 'prettier', label: 'Prettier', colorClass: 'text-[#F7B93E]' };
  }
  if (base === 'dockerfile' || base.startsWith('dockerfile.') || base.startsWith('docker-compose')) {
    return { id: 'docker', label: 'Docker', colorClass: 'text-[#2496ED]' };
  }
  if (base === 'rules.md' || base === '.cursorrules' || base === 'claude.md') {
    return { id: 'rules', label: 'Project Rules', colorClass: 'text-[var(--accent)]' };
  }
  if (base.endsWith('.eay') || path.includes('/.eay/') || path.startsWith('.eay/')) {
    return { id: 'eay', label: 'Eay Footprint', colorClass: 'text-[var(--accent)]' };
  }
  if (base === '.gitignore' || base === '.gitattributes' || base === '.gitmodules') {
    return { id: 'git', label: 'Git', colorClass: 'text-[#F05032]' };
  }
  if (base === '.env' || base.startsWith('.env.')) {
    return { id: 'env', label: 'Environment', colorClass: 'text-[#EAB308]' };
  }
  if (base === 'cargo.toml') {
    return { id: 'rust', label: 'Cargo / Rust', colorClass: 'text-[#E43717]' };
  }
  if (base === 'go.mod' || base === 'go.sum') {
    return { id: 'go', label: 'Go Module', colorClass: 'text-[#00ADD8]' };
  }
  if (base === 'makefile') {
    return { id: 'shell', label: 'Makefile', colorClass: 'text-[#22C55E]' };
  }
  if (base.startsWith('readme')) {
    return { id: 'readme', label: 'README', colorClass: 'text-[#38BDF8]' };
  }
  if (base.includes('.test.') || base.includes('.spec.')) {
    return { id: 'test', label: 'Test File', colorClass: 'text-[#10B981]' };
  }

  // Extensions
  switch (ext) {
    case 'tsx':
      return { id: 'react-ts', label: 'React TypeScript', colorClass: 'text-[#00D8FF]' };
    case 'jsx':
      return { id: 'react-js', label: 'React JavaScript', colorClass: 'text-[#61DAFB]' };
    case 'ts':
    case 'mts':
    case 'cts':
      return { id: 'ts', label: 'TypeScript', colorClass: 'text-[#3178C6]' };
    case 'js':
    case 'mjs':
    case 'cjs':
      return { id: 'js', label: 'JavaScript', colorClass: 'text-[#EAB308]' };
    case 'rs':
      return { id: 'rust', label: 'Rust', colorClass: 'text-[#EA580C]' };
    case 'py':
      return { id: 'python', label: 'Python', colorClass: 'text-[#3776AB]' };
    case 'go':
      return { id: 'go', label: 'Go', colorClass: 'text-[#00ADD8]' };
    case 'html':
    case 'htm':
      return { id: 'html', label: 'HTML5', colorClass: 'text-[#E34F26]' };
    case 'css':
      return { id: 'css', label: 'CSS3', colorClass: 'text-[#264DE4]' };
    case 'scss':
    case 'sass':
      return { id: 'sass', label: 'Sass / SCSS', colorClass: 'text-[#CC6699]' };
    case 'less':
      return { id: 'css', label: 'Less', colorClass: 'text-[#1D365D]' };
    case 'vue':
      return { id: 'vue', label: 'Vue', colorClass: 'text-[#42B883]' };
    case 'svelte':
      return { id: 'svelte', label: 'Svelte', colorClass: 'text-[#FF3E00]' };
    case 'astro':
      return { id: 'astro', label: 'Astro', colorClass: 'text-[#FF5D01]' };
    case 'json':
    case 'jsonc':
      return { id: 'json', label: 'JSON', colorClass: 'text-[#F59E0B]' };
    case 'yml':
    case 'yaml':
      return { id: 'yaml', label: 'YAML', colorClass: 'text-[#A855F7]' };
    case 'toml':
    case 'ini':
      return { id: 'toml', label: 'TOML', colorClass: 'text-[#9CA3AF]' };
    case 'md':
    case 'markdown':
    case 'mdx':
      return { id: 'markdown', label: 'Markdown', colorClass: 'text-[#38BDF8]' };
    case 'sql':
      return { id: 'sql', label: 'SQL', colorClass: 'text-[#0EA5E9]' };
    case 'sh':
    case 'bash':
    case 'zsh':
    case 'fish':
      return { id: 'shell', label: 'Shell', colorClass: 'text-[#22C55E]' };
    case 'graphql':
    case 'gql':
      return { id: 'graphql', label: 'GraphQL', colorClass: 'text-[#E10098]' };
    case 'prisma':
      return { id: 'prisma', label: 'Prisma', colorClass: 'text-[#14B8A6]' };
    case 'java':
      return { id: 'java', label: 'Java', colorClass: 'text-[#EA2D2E]' };
    case 'kt':
    case 'kts':
      return { id: 'kotlin', label: 'Kotlin', colorClass: 'text-[#7F52FF]' };
    case 'swift':
      return { id: 'swift', label: 'Swift', colorClass: 'text-[#F05138]' };
    case 'c':
    case 'h':
      return { id: 'c', label: 'C', colorClass: 'text-[#5C6BC0]' };
    case 'cpp':
    case 'cc':
    case 'hpp':
      return { id: 'cpp', label: 'C++', colorClass: 'text-[#00599C]' };
    case 'cs':
      return { id: 'csharp', label: 'C#', colorClass: 'text-[#68217A]' };
    case 'php':
      return { id: 'php', label: 'PHP', colorClass: 'text-[#777BB4]' };
    case 'rb':
      return { id: 'ruby', label: 'Ruby', colorClass: 'text-[#CC342D]' };
    case 'dart':
      return { id: 'dart', label: 'Dart', colorClass: 'text-[#0175C2]' };
    case 'zig':
      return { id: 'zig', label: 'Zig', colorClass: 'text-[#F7A41D]' };
    case 'lua':
      return { id: 'lua', label: 'Lua', colorClass: 'text-[#3B82F6]' };
    case 'xml':
      return { id: 'xml', label: 'XML', colorClass: 'text-[#F97316]' };
    case 'csv':
    case 'tsv':
      return { id: 'csv', label: 'CSV / Table', colorClass: 'text-[#10B981]' };
    case 'svg':
      return { id: 'svg', label: 'SVG Vector', colorClass: 'text-[#F59E0B]' };
    case 'pdf':
      return { id: 'pdf', label: 'PDF Document', colorClass: 'text-[#EF4444]' };
    default:
      if (IMAGE_EXTS.has(ext)) {
        return { id: 'image', label: 'Image', colorClass: 'text-[#EC4899]' };
      }
      if (AUDIO_EXTS.has(ext) || VIDEO_EXTS.has(ext)) {
        return { id: 'media', label: 'Media', colorClass: 'text-[#A855F7]' };
      }
      if (ARCHIVE_EXTS.has(ext)) {
        return { id: 'archive', label: 'Archive', colorClass: 'text-[#D97706]' };
      }
      if (FONT_EXTS.has(ext)) {
        return { id: 'font', label: 'Font', colorClass: 'text-[#8B5CF6]' };
      }
      return { id: 'file', label: 'File', colorClass: 'text-[var(--text-muted)]' };
  }
}

export function getFileExtBadgeColor(path: string): string {
  return getFileIconMeta(path).colorClass;
}

export type FileExtensionAccentTone =
  | 'green'
  | 'blue'
  | 'orange'
  | 'amber'
  | 'sky'
  | 'cyan'
  | 'indigo'
  | 'purple'
  | 'pink'
  | 'teal'
  | 'red'
  | 'neutral';

export interface FileExtensionAccent {
  tone: FileExtensionAccentTone;
  borderClass: string;
  activeBorderClass: string;
  iconTintClass: string;
}

const ACCENT_STYLES: Record<FileExtensionAccentTone, FileExtensionAccent> = {
  green: {
    tone: 'green',
    borderClass: 'border-l-emerald-500/45 hover:border-l-emerald-500',
    activeBorderClass: 'border-l-emerald-500',
    iconTintClass: 'bg-emerald-500/12 group-hover:bg-emerald-500/20',
  },
  blue: {
    tone: 'blue',
    borderClass: 'border-l-blue-500/45 hover:border-l-blue-500',
    activeBorderClass: 'border-l-blue-500',
    iconTintClass: 'bg-blue-500/12 group-hover:bg-blue-500/20',
  },
  orange: {
    tone: 'orange',
    borderClass: 'border-l-orange-500/45 hover:border-l-orange-500',
    activeBorderClass: 'border-l-orange-500',
    iconTintClass: 'bg-orange-500/12 group-hover:bg-orange-500/20',
  },
  amber: {
    tone: 'amber',
    borderClass: 'border-l-amber-500/45 hover:border-l-amber-500',
    activeBorderClass: 'border-l-amber-500',
    iconTintClass: 'bg-amber-500/12 group-hover:bg-amber-500/20',
  },
  sky: {
    tone: 'sky',
    borderClass: 'border-l-sky-500/45 hover:border-l-sky-500',
    activeBorderClass: 'border-l-sky-500',
    iconTintClass: 'bg-sky-500/12 group-hover:bg-sky-500/20',
  },
  cyan: {
    tone: 'cyan',
    borderClass: 'border-l-cyan-500/45 hover:border-l-cyan-500',
    activeBorderClass: 'border-l-cyan-500',
    iconTintClass: 'bg-cyan-500/12 group-hover:bg-cyan-500/20',
  },
  indigo: {
    tone: 'indigo',
    borderClass: 'border-l-indigo-500/45 hover:border-l-indigo-500',
    activeBorderClass: 'border-l-indigo-500',
    iconTintClass: 'bg-indigo-500/12 group-hover:bg-indigo-500/20',
  },
  purple: {
    tone: 'purple',
    borderClass: 'border-l-purple-500/45 hover:border-l-purple-500',
    activeBorderClass: 'border-l-purple-500',
    iconTintClass: 'bg-purple-500/12 group-hover:bg-purple-500/20',
  },
  pink: {
    tone: 'pink',
    borderClass: 'border-l-pink-500/45 hover:border-l-pink-500',
    activeBorderClass: 'border-l-pink-500',
    iconTintClass: 'bg-pink-500/12 group-hover:bg-pink-500/20',
  },
  teal: {
    tone: 'teal',
    borderClass: 'border-l-teal-500/45 hover:border-l-teal-500',
    activeBorderClass: 'border-l-teal-500',
    iconTintClass: 'bg-teal-500/12 group-hover:bg-teal-500/20',
  },
  red: {
    tone: 'red',
    borderClass: 'border-l-rose-500/45 hover:border-l-rose-500',
    activeBorderClass: 'border-l-rose-500',
    iconTintClass: 'bg-rose-500/12 group-hover:bg-rose-500/20',
  },
  neutral: {
    tone: 'neutral',
    borderClass: 'border-l-transparent hover:border-l-[var(--border-strong)]',
    activeBorderClass: 'border-l-[var(--accent)]',
    iconTintClass: 'bg-transparent',
  },
};

/**
 * Maps a file path/extension to subtle border accent and icon tint classes
 * for fast visual scannability in the project file tree.
 */
export function getFileExtensionAccent(path: string): FileExtensionAccent {
  const { ext } = getPathParts(path);
  const { id } = getFileIconMeta(path);

  // Explicit extension-first tones for high-frequency source files
  if (ext === 'ts' || ext === 'mts' || ext === 'cts') return ACCENT_STYLES.green;
  if (ext === 'tsx') return ACCENT_STYLES.blue;
  if (ext === 'rs') return ACCENT_STYLES.orange;

  switch (id) {
    case 'ts':
    case 'test':
    case 'vitest':
    case 'shell':
    case 'vue':
    case 'csv':
      return ACCENT_STYLES.green;
    case 'react-ts':
    case 'tsconfig':
    case 'python':
    case 'docker':
    case 'cpp':
    case 'dart':
    case 'lua':
      return ACCENT_STYLES.blue;
    case 'rust':
    case 'html':
    case 'svelte':
    case 'astro':
    case 'xml':
    case 'swift':
    case 'git':
      return ACCENT_STYLES.orange;
    case 'js':
    case 'json':
    case 'env':
    case 'lock':
    case 'svg':
    case 'prettier':
    case 'zig':
    case 'archive':
      return ACCENT_STYLES.amber;
    case 'react-js':
    case 'markdown':
    case 'readme':
      return ACCENT_STYLES.sky;
    case 'go':
    case 'sql':
    case 'tailwind':
      return ACCENT_STYLES.cyan;
    case 'css':
    case 'c':
    case 'eslint':
      return ACCENT_STYLES.indigo;
    case 'yaml':
    case 'vite':
    case 'kotlin':
    case 'csharp':
    case 'php':
    case 'media':
    case 'font':
      return ACCENT_STYLES.purple;
    case 'sass':
    case 'graphql':
    case 'image':
      return ACCENT_STYLES.pink;
    case 'prisma':
      return ACCENT_STYLES.teal;
    case 'npm':
    case 'pdf':
    case 'java':
    case 'ruby':
      return ACCENT_STYLES.red;
    default:
      return ACCENT_STYLES.neutral;
  }
}

/**
 * Renders crisp, authentic full-color brand icons for programming languages,
 * frameworks, tools, and media/data files (readable in both dark and light themes).
 */
export function renderFileIcon(path: string, className = 'w-3.5 h-3.5 shrink-0'): React.ReactNode {
  const { id } = getFileIconMeta(path);

  switch (id) {
    case 'ts':
    case 'tsconfig':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="1.5" y="1.5" width="13" height="13" rx="2.2" fill="#3178C6" />
          <path d="M3.8 7.1h4.1v1.1H6.5v4.3H5.2V8.2H3.8V7.1Z" fill="#FFFFFF" />
          <path
            d="M12.3 8.1c-.4-.2-.9-.3-1.4-.3-.6 0-1 .2-1 .5 0 .3.3.5 1.1.7 1.1.3 1.7.8 1.7 1.7 0 1.1-.9 1.9-2.4 1.9-.7 0-1.4-.2-1.9-.4l.3-1.1c.4.2 1 .4 1.5.4.7 0 1.1-.2 1.1-.6 0-.3-.3-.5-1.1-.8-1-.3-1.6-.8-1.6-1.6 0-1 .9-1.7 2.2-1.7.6 0 1.2.1 1.6.3l-.2 1Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'react-ts':
    case 'react-js': {
      const stroke = id === 'react-ts' ? '#0EA5E9' : '#06B6D4';
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="1.45" fill={stroke} />
          <ellipse cx="8" cy="8" rx="6.5" ry="2.55" stroke={stroke} strokeWidth="1.2" />
          <ellipse cx="8" cy="8" rx="6.5" ry="2.55" stroke={stroke} strokeWidth="1.2" transform="rotate(60 8 8)" />
          <ellipse cx="8" cy="8" rx="6.5" ry="2.55" stroke={stroke} strokeWidth="1.2" transform="rotate(120 8 8)" />
        </svg>
      );
    }

    case 'js':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="1.5" y="1.5" width="13" height="13" rx="2.2" fill="#F7DF1E" />
          <path
            d="M6.4 7.1h1.3v3.8c0 1.2-.7 1.8-1.9 1.8-.6 0-1.1-.1-1.5-.4l.3-1c.3.2.6.3 1 .3.5 0 .8-.2.8-.8V7.1Z"
            fill="#1F2937"
          />
          <path
            d="M12.3 8.1c-.4-.2-.8-.3-1.3-.3-.6 0-.9.2-.9.5 0 .3.3.5 1 .7 1.1.3 1.7.8 1.7 1.7 0 1.1-.9 1.9-2.3 1.9-.7 0-1.3-.2-1.8-.4l.3-1.1c.4.2 1 .4 1.5.4.6 0 1-.2 1-.6 0-.3-.3-.5-1-.8-1-.3-1.6-.8-1.6-1.6 0-1 .8-1.7 2.1-1.7.6 0 1.1.1 1.5.3l-.2 1Z"
            fill="#1F2937"
          />
        </svg>
      );

    case 'rust':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="5.3" stroke="#EA580C" strokeWidth="1.6" strokeDasharray="2.3 1.4" />
          <circle cx="8" cy="8" r="3.4" fill="#EA580C" fillOpacity="0.18" stroke="#EA580C" strokeWidth="1.1" />
          <path d="M6.6 10.2V5.9h1.7c.9 0 1.4.4 1.4 1.1 0 .5-.3.9-.8 1l1 2.2H8.6L7.8 8.3h-.2v1.9h-1Z" fill="#EA580C" />
        </svg>
      );

    case 'python':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path
            d="M7.9 2C5.4 2 5.6 3.1 5.6 3.1V4.5h2.5v.5H4.4C3 5 2 5.9 2 7.8c0 1.9.8 2.8 2 2.8h1V9.3c0-1 .8-1.8 1.9-1.8h2.6c.8 0 1.4-.6 1.4-1.4V3.4C10.9 2.5 9.8 2 7.9 2Z"
            fill="#3776AB"
          />
          <circle cx="6.7" cy="3.5" r="0.55" fill="#FFFFFF" />
          <path
            d="M8.1 14c2.5 0 2.3-1.1 2.3-1.1v-1.4H7.9V11h3.7c1.4 0 2.4-.9 2.4-2.8 0-1.9-.8-2.8-2-2.8h-1v1.3c0 1-.8 1.8-1.9 1.8H6.5c-.8 0-1.4.6-1.4 1.4v2.7c0 .9 1.1 1.4 3 1.4Z"
            fill="#FFD43B"
          />
          <circle cx="9.3" cy="12.5" r="0.55" fill="#1F2937" />
        </svg>
      );

    case 'go':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="1" y="3.5" width="14" height="9" rx="3" fill="#00ADD8" />
          <path
            d="M6.9 8.2v1.6c-.5.3-1.1.5-1.8.5-1.5 0-2.5-.9-2.5-2.3s1-2.3 2.5-2.3c.7 0 1.3.2 1.7.6l-.7.8c-.3-.2-.6-.4-1-.4-.8 0-1.3.5-1.3 1.3s.5 1.3 1.3 1.3c.3 0 .5-.1.7-.2V8.2h-.9v-.9h2Z"
            fill="#FFFFFF"
          />
          <circle cx="10.7" cy="8" r="1.7" stroke="#FFFFFF" strokeWidth="1.2" />
        </svg>
      );

    case 'html':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M2.6 1.8h10.8l-1 10.8L8 14.2l-4.4-1.6-1-10.8Z" fill="#E34F26" />
          <path d="M8 2.8v10.3l3.4-1.2.8-9.1H8Z" fill="#EF652A" />
          <path d="M5.1 5h5.8l-.2 1.4H6.5l.1 1.3h3.9l-.3 3.4-2.2.7-2.2-.7-.1-1.6h1.3l.1.7 1 .3 1-.3.1-1.3H5.4L5.1 5Z" fill="#FFFFFF" />
        </svg>
      );

    case 'css':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M2.6 1.8h10.8l-1 10.8L8 14.2l-4.4-1.6-1-10.8Z" fill="#264DE4" />
          <path d="M8 2.8v10.3l3.4-1.2.8-9.1H8Z" fill="#2965F1" />
          <path d="M5 5h6l-.2 1.4H7.6l-.1 1h3.2l-.3 3.7-2.4.7-2.3-.7-.1-1.5h1.3l.1.6 1 .3 1.1-.3.1-1.4H5.3L5 5Z" fill="#FFFFFF" />
        </svg>
      );

    case 'sass':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="#CC6699" />
          <path
            d="M10.8 5.4c-.5-.7-1.7-1-2.8-.6-1.4.4-2.2 1.5-1.9 2.5.3.9 1.6 1.2 2.5 1.7.9.5 1.3 1.2.8 2-.5.8-1.8 1.2-3 .8-.6-.2-1-.6-1.2-1"
            stroke="#FFFFFF"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'tailwind':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path
            d="M8 4.2C6 4.2 4.8 5.2 4.4 7.1c.7-1 1.6-1.3 2.6-1 .6.1 1 .5 1.4 1 .7.7 1.5 1.5 3.2 1.5 2 0 3.2-1 3.6-2.9-.7 1-1.6 1.3-2.6 1-.6-.1-1-.5-1.4-1-.7-.7-1.5-1.5-3.2-1.5ZM4.4 8.5C2.4 8.5 1.2 9.5.8 11.4c.7-1 1.6-1.3 2.6-1 .6.1 1 .5 1.4 1 .7.7 1.5 1.5 3.2 1.5 2 0 3.2-1 3.6-2.9-.7 1-1.6 1.3-2.6 1-.6-.1-1-.5-1.4-1-.7-.7-1.5-1.5-3.2-1.5Z"
            fill="#06B6D4"
          />
        </svg>
      );

    case 'vite':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M14 3.1L8.3 13.7a.4.4 0 0 1-.7 0L2 3.1a.4.4 0 0 1 .4-.6l5.6 1 5.6-1a.4.4 0 0 1 .4.6Z" fill="#646CFF" />
          <path d="M10.5 2.1L6.7 3l-.4 4.1 1.7-.4-.5 3.1 2.7-4.4-1.8.4.8-3.7Z" fill="#FFD62E" />
        </svg>
      );

    case 'vitest':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M2.2 3.4L8 13.8l5.8-10.4-3.1 1.1L8 9.4 5.3 4.5 2.2 3.4Z" fill="#729B1B" />
          <path d="M9.6 2.1L6.7 6.8h2l-1 4.4 3.5-5.6h-2l.4-3.5Z" fill="#FCC72B" />
        </svg>
      );

    case 'nextjs':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" fill="#18181B" stroke="#71717A" strokeWidth="0.9" />
          <path d="M5.5 11V5.2l5.7 7.1" stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10.5 5.2V8.6" stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );

    case 'vue':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M1.5 2.5h2.6L8 9.2l3.9-6.7h2.6L8 13.8 1.5 2.5Z" fill="#42B883" />
          <path d="M4.1 2.5h2.4L8 5.2l1.5-2.7h2.4L8 9.2 4.1 2.5Z" fill="#35495E" />
        </svg>
      );

    case 'svelte':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path
            d="M12.2 3.3c-1-1.4-2.9-1.8-4.4-.9L4.7 4.4C3.5 5.1 3 6.6 3.5 7.9c.2.4.4.8.8 1.1-.4.9-.3 2 .3 2.9 1 1.4 2.9 1.8 4.4.9l3.1-2c1.2-.7 1.7-2.2 1.2-3.5-.2-.4-.4-.8-.8-1.1.4-.9.3-2-.3-2.9Z"
            fill="#FF3E00"
          />
          <path
            d="M6.8 10.6c-.6.3-1.4.2-1.8-.4-.2-.3-.2-.7-.1-1l.1-.3.3.2c.6.4 1.3.7 2 .8l.2.1v.2c0 .2-.1.3-.3.4h-.4Zm2.4-5.2c.6-.3 1.4-.2 1.8.4.2.3.2.7.1 1l-.1.3-.3-.2c-.6-.4-1.3-.7-2-.8l-.2-.1v-.2c0-.2.1-.3.3-.4h.4Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'astro':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M5.7 2.2h4.6l2.9 8.7-2.6-.9-1.1-3.5H6.5L5.4 10l-2.6.9 2.9-8.7Z" fill="#8B5CF6" />
          <path d="M6.4 11.2c.7.6 1.6.9 2.4.6.4-.1.7-.4.9-.7.2.9-.4 2-1.5 2.5-1 .4-1.7.1-1.9-.6-.1-.6.1-1.2.1-1.8Z" fill="#FF5D01" />
        </svg>
      );

    case 'npm':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="1.5" y="1.5" width="13" height="13" rx="2" fill="#CB3837" />
          <path d="M4 4h8v8H9.8V6.2H8V12H4V4Z" fill="#FFFFFF" />
        </svg>
      );

    case 'docker':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="3.5" y="6.2" width="2" height="1.8" rx="0.3" fill="#2496ED" />
          <rect x="6" y="6.2" width="2" height="1.8" rx="0.3" fill="#2496ED" />
          <rect x="8.5" y="6.2" width="2" height="1.8" rx="0.3" fill="#2496ED" />
          <rect x="6" y="3.9" width="2" height="1.8" rx="0.3" fill="#2496ED" />
          <rect x="8.5" y="3.9" width="2" height="1.8" rx="0.3" fill="#2496ED" />
          <path d="M1.5 8.8h10.7c.7 0 1.4-.4 1.9-1 .4.5.6 1.2.3 1.9-.7 2-2.9 3.6-6.2 3.6-3.7 0-6.2-1.7-6.7-4.5Z" fill="#0EA5E9" />
        </svg>
      );

    case 'git':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="3.1" y="3.1" width="9.8" height="9.8" rx="1.8" transform="rotate(45 8 8)" fill="#F05032" />
          <circle cx="8" cy="5.6" r="1.1" fill="#FFFFFF" />
          <circle cx="8" cy="10.4" r="1.1" fill="#FFFFFF" />
          <circle cx="10.4" cy="8" r="1.1" fill="#FFFFFF" />
          <path d="M8 6.5v3M8.7 6.3l1.1 1.1" stroke="#FFFFFF" strokeWidth="1.1" />
        </svg>
      );

    case 'eslint':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M8 1.5L13.6 4.7v6.6L8 14.5 2.4 11.3V4.7L8 1.5Z" stroke="#6366F1" strokeWidth="1.5" fill="#4B32C3" fillOpacity="0.18" />
          <path d="M8 4.8L10.8 6.4v3.2L8 11.2 5.2 9.6V6.4L8 4.8Z" fill="#6366F1" />
        </svg>
      );

    case 'prettier':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="2" y="3" width="7" height="1.5" rx="0.75" fill="#56B3B4" />
          <rect x="10.5" y="3" width="3.5" height="1.5" rx="0.75" fill="#EA5E5E" />
          <rect x="2" y="6" width="4" height="1.5" rx="0.75" fill="#F7B93E" />
          <rect x="7.5" y="6" width="6.5" height="1.5" rx="0.75" fill="#BF85BF" />
          <rect x="2" y="9" width="8.5" height="1.5" rx="0.75" fill="#EA5E5E" />
          <rect x="2" y="12" width="5.5" height="1.5" rx="0.75" fill="#56B3B4" />
        </svg>
      );

    case 'json':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path
            d="M5.6 2.8c-1.1 0-1.6.6-1.6 1.6v1.9c0 .7-.4 1.3-1.1 1.7.7.4 1.1 1 1.1 1.7v1.9c0 1 .5 1.6 1.6 1.6"
            stroke="#F59E0B"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M10.4 2.8c1.1 0 1.6.6 1.6 1.6v1.9c0 .7.4 1.3 1.1 1.7-.7.4-1.1 1-1.1 1.7v1.9c0 1-.5 1.6-1.6 1.6"
            stroke="#F59E0B"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="8" cy="6.4" r="0.9" fill="#F59E0B" />
          <circle cx="8" cy="9.6" r="0.9" fill="#F59E0B" />
        </svg>
      );

    case 'yaml':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="1.5" y="2" width="13" height="12" rx="2.2" fill="#A855F7" fillOpacity="0.16" stroke="#A855F7" strokeWidth="1.2" />
          <path d="M4.5 5.5h3M4.5 8h5M6.5 10.5h5" stroke="#A855F7" strokeWidth="1.35" strokeLinecap="round" />
          <circle cx="9.6" cy="5.5" r="0.7" fill="#EC4899" />
        </svg>
      );

    case 'toml':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M4.5 3H2.8v10h1.7M11.5 3h1.7v10h-1.7" stroke="#64748B" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5.6 5.2h4.8M8 5.2v6.1" stroke="#0EA5E9" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'markdown':
    case 'readme':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="1.3" y="3" width="13.4" height="10" rx="2" fill="#0EA5E9" fillOpacity="0.15" stroke="#0EA5E9" strokeWidth="1.2" />
          <path d="M3.6 10.4V5.8l2 2.2 2-2.2v4.6" stroke="#0EA5E9" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M11.3 5.8v4.2m0 0-1.4-1.4m1.4 1.4 1.4-1.4" stroke="#0EA5E9" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'sql':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <ellipse cx="8" cy="4.2" rx="5" ry="2" fill="#0EA5E9" fillOpacity="0.25" stroke="#0EA5E9" strokeWidth="1.2" />
          <path d="M3 4.2v7.6c0 1.1 2.2 2 5 2s5-.9 5-2V4.2" stroke="#0EA5E9" strokeWidth="1.2" />
          <path d="M3 8c0 1.1 2.2 2 5 2s5-.9 5-2" stroke="#0EA5E9" strokeWidth="1.2" />
        </svg>
      );

    case 'shell':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="1.5" y="2.5" width="13" height="11" rx="2" fill="#16A34A" fillOpacity="0.16" stroke="#22C55E" strokeWidth="1.2" />
          <path d="M4.4 6l2.4 2-2.4 2" stroke="#22C55E" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M8.3 10.2h3.2" stroke="#22C55E" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case 'env':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="5.8" cy="8" r="3" stroke="#EAB308" strokeWidth="1.4" fill="#EAB308" fillOpacity="0.18" />
          <path d="M8.8 8h5.2m-2.3 0v2.1m2.1-2.1v1.5" stroke="#EAB308" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case 'lock':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="3.2" y="7" width="9.6" height="7" rx="1.6" fill="#D97706" fillOpacity="0.2" stroke="#D97706" strokeWidth="1.2" />
          <path d="M5.4 7V5.2a2.6 2.6 0 0 1 5.2 0V7" stroke="#D97706" strokeWidth="1.3" strokeLinecap="round" />
          <circle cx="8" cy="10.4" r="1" fill="#D97706" />
        </svg>
      );

    case 'test':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M6 2.2h4M6.8 2.2v3.6L3.4 11.7a1.5 1.5 0 0 0 1.3 2.2h6.6a1.5 1.5 0 0 0 1.3-2.2L9.2 5.8V2.2" stroke="#10B981" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4.8 10.2h6.4l1.1 1.8a.9.9 0 0 1-.8 1.3H4.5a.9.9 0 0 1-.8-1.3l1.1-1.8Z" fill="#10B981" fillOpacity="0.35" />
        </svg>
      );

    case 'graphql':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M8 2.2L13 5.1v5.8L8 13.8 3 10.9V5.1L8 2.2Z" stroke="#E10098" strokeWidth="1.15" />
          <path d="M8 2.2L13 10.9H3L8 2.2Z" stroke="#E10098" strokeWidth="1" strokeOpacity="0.7" />
          <circle cx="8" cy="2.2" r="1.2" fill="#E10098" />
          <circle cx="13" cy="5.1" r="1.2" fill="#E10098" />
          <circle cx="13" cy="10.9" r="1.2" fill="#E10098" />
          <circle cx="8" cy="13.8" r="1.2" fill="#E10098" />
          <circle cx="3" cy="10.9" r="1.2" fill="#E10098" />
          <circle cx="3" cy="5.1" r="1.2" fill="#E10098" />
        </svg>
      );

    case 'prisma':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M7.6 1.8L2.6 10.8l4.5 3.4 6.2-2.1L7.6 1.8Z" stroke="#14B8A6" strokeWidth="1.3" strokeLinejoin="round" fill="#14B8A6" fillOpacity="0.16" />
          <path d="M7.6 2.2l-.4 11.7" stroke="#14B8A6" strokeWidth="1.1" />
        </svg>
      );

    case 'csv':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="1.6" y="2.2" width="12.8" height="11.6" rx="1.8" fill="#10B981" fillOpacity="0.15" stroke="#10B981" strokeWidth="1.2" />
          <path d="M1.8 5.8h12.4M1.8 9.6h12.4M6 5.8v7.8M10.2 5.8v7.8" stroke="#10B981" strokeWidth="1.15" />
          <rect x="2.2" y="2.8" width="11.6" height="2.6" fill="#10B981" fillOpacity="0.35" />
        </svg>
      );

    case 'svg':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="1.6" y="1.6" width="12.8" height="12.8" rx="2.2" fill="#F59E0B" fillOpacity="0.14" stroke="#F59E0B" strokeWidth="1.15" />
          <path d="M4.2 11.2C4.2 7.2 11.8 8.8 11.8 4.8" stroke="#F59E0B" strokeWidth="1.35" strokeLinecap="round" />
          <circle cx="4.2" cy="11.2" r="1.4" fill="#F59E0B" />
          <circle cx="11.8" cy="4.8" r="1.4" fill="#EC4899" />
          <circle cx="8" cy="8" r="1.15" fill="#8B5CF6" />
        </svg>
      );

    case 'image':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="1.6" y="2.2" width="12.8" height="11.6" rx="2" fill="#EC4899" fillOpacity="0.14" stroke="#EC4899" strokeWidth="1.2" />
          <circle cx="5.4" cy="5.7" r="1.25" fill="#F59E0B" />
          <path d="M2.6 12.2l3.4-3.7 2.4 2.4 2.1-2.2 2.9 3.5H2.6Z" fill="#EC4899" fillOpacity="0.7" />
        </svg>
      );

    case 'pdf':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M3.2 1.8h6.4l3.2 3.2v9.2a1 1 0 0 1-1 1H3.2a1 1 0 0 1-1-1V2.8a1 1 0 0 1 1-1Z" fill="#EF4444" fillOpacity="0.16" stroke="#EF4444" strokeWidth="1.2" />
          <path d="M9.4 1.8v3.4h3.4" stroke="#EF4444" strokeWidth="1.1" />
          <rect x="3.5" y="8.2" width="9" height="4.2" rx="1" fill="#EF4444" />
          <path d="M4.8 11.4V9.2h1c.5 0 .8.3.8.7s-.3.7-.8.7h-.4v.8h-.6Zm2.5 0V9.2h.9c.7 0 1.2.4 1.2 1.1s-.5 1.1-1.2 1.1h-.9Zm2.7 0V9.2h1.5v.5h-.9v.4h.8v.5h-.8v.8H10Z" fill="#FFFFFF" />
        </svg>
      );

    case 'java':
    case 'kotlin':
    case 'swift':
    case 'c':
    case 'cpp':
    case 'csharp':
    case 'php':
    case 'ruby':
    case 'dart':
    case 'zig':
    case 'lua': {
      const badgeMap: Record<string, { bg: string; text: string }> = {
        java: { bg: '#EA2D2E', text: 'JV' },
        kotlin: { bg: '#7F52FF', text: 'KT' },
        swift: { bg: '#F05138', text: 'SW' },
        c: { bg: '#5C6BC0', text: 'C' },
        cpp: { bg: '#00599C', text: 'C+' },
        csharp: { bg: '#68217A', text: 'C#' },
        php: { bg: '#777BB4', text: 'HP' },
        ruby: { bg: '#CC342D', text: 'RB' },
        dart: { bg: '#0175C2', text: 'DT' },
        zig: { bg: '#F7A41D', text: 'ZG' },
        lua: { bg: '#2C5282', text: 'LU' },
      };
      const badge = badgeMap[id] || { bg: '#64748B', text: 'CD' };
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="1.5" y="1.5" width="13" height="13" rx="2.4" fill={badge.bg} />
          <text
            x="8"
            y="10.9"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="6.6"
            fontWeight="700"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            {badge.text}
          </text>
        </svg>
      );
    }

    case 'rules':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="1.5" y="1.5" width="13" height="13" rx="2.4" fill="var(--accent)" fillOpacity="0.16" stroke="var(--accent)" strokeWidth="1.2" />
          <path d="M5 5.5h6M5 8h6M5 10.5h4" stroke="var(--accent)" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );

    case 'eay':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke="var(--accent)" strokeWidth="1.2" />
          <path d="M5.5 6.5h5M5.5 8h4M5.5 9.5h5" stroke="var(--accent)" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
      );

    case 'xml':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path d="M5.4 4.5L2 8l3.4 3.5M10.6 4.5L14 8l-3.4 3.5M9.1 3.5L6.9 12.5" stroke="#F97316" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'media':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="1.6" y="2.4" width="12.8" height="11.2" rx="2.2" fill="#A855F7" fillOpacity="0.16" stroke="#A855F7" strokeWidth="1.2" />
          <path d="M6.4 5.5l4.4 2.5-4.4 2.5V5.5Z" fill="#A855F7" />
        </svg>
      );

    case 'archive':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="2" y="2.4" width="12" height="11.2" rx="1.8" fill="#D97706" fillOpacity="0.16" stroke="#D97706" strokeWidth="1.2" />
          <path d="M8 2.6v10.8" stroke="#D97706" strokeWidth="1.3" strokeDasharray="1.5 1.3" />
          <rect x="6.5" y="6.8" width="3" height="2.4" rx="0.6" fill="#D97706" />
        </svg>
      );

    case 'font':
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <rect x="1.6" y="1.8" width="12.8" height="12.4" rx="2" fill="#8B5CF6" fillOpacity="0.14" stroke="#8B5CF6" strokeWidth="1.15" />
          <path d="M4.2 11.4L7 4.6h1.2l2.8 6.8M5.2 9.4h4.8" stroke="#8B5CF6" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
          <path
            d="M3.4 1.8h6l3.2 3.2v9.2a1 1 0 0 1-1 1H3.4a1 1 0 0 1-1-1V2.8a1 1 0 0 1 1-1Z"
            stroke="currentColor"
            strokeWidth="1.25"
            className="text-[var(--text-muted)]"
          />
          <path d="M9.2 1.8v3.4h3.4M5 8h6M5 10.7h4.2" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" className="text-[var(--text-muted)]" />
        </svg>
      );
  }
}
