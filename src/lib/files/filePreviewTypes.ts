/**
 * Lightweight, framework-free file type predicates used to decide which rich
 * preview component applies to a file without eagerly bundling heavy previews.
 */

export type DetectedImageType =
  | 'png'
  | 'jpeg'
  | 'svg'
  | 'gif'
  | 'webp'
  | 'ico'
  | 'avif'
  | 'bmp';

export interface ImageTypeInfo {
  type: DetectedImageType;
  label: string;
  mimeType: string;
}

const IMAGE_TYPE_BY_EXT: Record<string, ImageTypeInfo> = {
  png: { type: 'png', label: 'PNG', mimeType: 'image/png' },
  jpg: { type: 'jpeg', label: 'JPEG', mimeType: 'image/jpeg' },
  jpeg: { type: 'jpeg', label: 'JPEG', mimeType: 'image/jpeg' },
  svg: { type: 'svg', label: 'SVG', mimeType: 'image/svg+xml' },
  gif: { type: 'gif', label: 'GIF', mimeType: 'image/gif' },
  webp: { type: 'webp', label: 'WebP', mimeType: 'image/webp' },
  ico: { type: 'ico', label: 'ICO', mimeType: 'image/x-icon' },
  avif: { type: 'avif', label: 'AVIF', mimeType: 'image/avif' },
  bmp: { type: 'bmp', label: 'BMP', mimeType: 'image/bmp' },
};

const IMAGE_TYPE_BY_MIME: Record<string, ImageTypeInfo> = {
  'image/png': IMAGE_TYPE_BY_EXT.png,
  'image/jpeg': IMAGE_TYPE_BY_EXT.jpeg,
  'image/jpg': IMAGE_TYPE_BY_EXT.jpeg,
  'image/svg+xml': IMAGE_TYPE_BY_EXT.svg,
  'image/gif': IMAGE_TYPE_BY_EXT.gif,
  'image/webp': IMAGE_TYPE_BY_EXT.webp,
  'image/x-icon': IMAGE_TYPE_BY_EXT.ico,
  'image/vnd.microsoft.icon': IMAGE_TYPE_BY_EXT.ico,
  'image/avif': IMAGE_TYPE_BY_EXT.avif,
  'image/bmp': IMAGE_TYPE_BY_EXT.bmp,
};

function extractExtension(path: string): string | null {
  const cleanPath = (path || '').trim().toLowerCase().split('?')[0].split('#')[0];
  const base = cleanPath.split('/').pop() || cleanPath;
  const dotIdx = base.lastIndexOf('.');
  return dotIdx > 0 ? base.slice(dotIdx + 1) : null;
}

function normalizeMime(mimeType?: string): string | null {
  if (!mimeType) return null;
  return mimeType.trim().toLowerCase().split(';')[0] || null;
}

/**
 * Detects supported image file types (PNG, JPEG, SVG, GIF, WebP, ICO, AVIF, BMP)
 * from a file path/name and optional MIME type.
 */
export function detectImageFileType(
  path: string,
  mimeType?: string
): ImageTypeInfo | null {
  const ext = extractExtension(path);
  if (ext && IMAGE_TYPE_BY_EXT[ext]) return IMAGE_TYPE_BY_EXT[ext];
  const cleanMime = normalizeMime(mimeType);
  if (cleanMime && IMAGE_TYPE_BY_MIME[cleanMime]) return IMAGE_TYPE_BY_MIME[cleanMime];
  return null;
}

export function isSupportedImageFile(path: string, mimeType?: string): boolean {
  return detectImageFileType(path, mimeType) !== null;
}

export function isSupportedCsvFile(path: string, mimeType?: string): boolean {
  const ext = extractExtension(path);
  if (ext === 'csv' || ext === 'tsv') return true;
  const cleanMime = normalizeMime(mimeType);
  return cleanMime === 'text/csv' || cleanMime === 'text/tab-separated-values';
}

export function isSupportedMarkdownFile(path: string, mimeType?: string): boolean {
  const ext = extractExtension(path);
  if (ext === 'md' || ext === 'markdown' || ext === 'mdx') return true;
  const cleanMime = normalizeMime(mimeType);
  return cleanMime === 'text/markdown' || cleanMime === 'text/x-markdown';
}
