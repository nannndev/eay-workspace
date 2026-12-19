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
