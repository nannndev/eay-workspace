import { GatewayConfig } from '../../types/gateway';
import {
  ProjectFileEntry,
  fetchProjectBinaryDataUrl,
  getProjectFiles,
} from '../gateway';

export type ProjectIconPresetId =
  | 'folder'
  | 'code'
  | 'terminal'
  | 'globe'
  | 'server'
  | 'database'
  | 'cpu'
  | 'box'
  | 'layers'
  | 'rocket'
  | 'zap'
  | 'shield'
  | 'smartphone'
  | 'bot'
  | 'palette'
  | 'book'
  | 'flask'
  | 'shopping-bag'
  | 'bar-chart'
  | 'gamepad';

export type ProjectIconConfig =
  | { kind: 'preset'; presetId: ProjectIconPresetId; color?: string }
  | { kind: 'upload'; dataUrl: string; fileName?: string }
  | { kind: 'detected'; dataUrl: string; sourcePath: string }
  | { kind: 'system' };

export interface ProjectIconPresetMeta {
  id: ProjectIconPresetId;
  label: string;
}

export const PROJECT_ICON_PRESETS: readonly ProjectIconPresetMeta[] = [
  { id: 'folder', label: 'Folder' },
  { id: 'code', label: 'Code' },
  { id: 'terminal', label: 'Terminal' },
  { id: 'globe', label: 'Web' },
  { id: 'server', label: 'API / Server' },
  { id: 'database', label: 'Database' },
  { id: 'cpu', label: 'Engine / Core' },
  { id: 'box', label: 'Package' },
  { id: 'layers', label: 'Full-stack' },
  { id: 'rocket', label: 'Launch' },
  { id: 'zap', label: 'Fast / Edge' },
  { id: 'shield', label: 'Security' },
  { id: 'smartphone', label: 'Mobile' },
  { id: 'bot', label: 'Agent / AI' },
  { id: 'palette', label: 'Design' },
  { id: 'book', label: 'Docs' },
  { id: 'flask', label: 'Lab / R&D' },
  { id: 'shopping-bag', label: 'Commerce' },
  { id: 'bar-chart', label: 'Analytics' },
  { id: 'gamepad', label: 'Game' },
] as const;

export const PROJECT_ICON_COLORS: ReadonlyArray<{ id: string; label: string; value?: string }> = [
  { id: 'default', label: 'Theme default', value: undefined },
  { id: 'blue', label: 'Blue', value: '#3b82f6' },
  { id: 'emerald', label: 'Emerald', value: '#10b981' },
  { id: 'amber', label: 'Amber', value: '#f59e0b' },
  { id: 'rose', label: 'Rose', value: '#f43f5e' },
  { id: 'violet', label: 'Violet', value: '#8b5cf6' },
  { id: 'cyan', label: 'Cyan', value: '#06b6d4' },
  { id: 'orange', label: 'Orange', value: '#f97316' },
];

const VALID_PRESET_IDS = new Set<string>(PROJECT_ICON_PRESETS.map((p) => p.id));

const DETECTED_CACHE_STORAGE_KEY = 'eay_project_detected_icons_v1';
const MAX_CACHED_PROJECTS = 30;
const MAX_CACHE_DATA_URL_LEN = 65_000;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'ico']);

function isSafeImageDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  return /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon)[;,]/i.test(
    value
  );
}

/**
 * Strips script elements and inline event handlers from uploaded/detected SVGs
 * before embedding them as data URLs.
 */
export function sanitizeSvgMarkup(rawSvg: string): string {
  return rawSvg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

export function svgToDataUrl(rawSvg: string): string {
  const safe = sanitizeSvgMarkup(rawSvg).trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safe)}`;
}

/**
 * Parses `project.metadata.icon` safely. Returns `null` when absent or malformed
 * (which means "auto-detect if possible, otherwise fall back to system default").
 */
export function readProjectIconFromMetadata(
  metadata?: Record<string, unknown> | null
): ProjectIconConfig | null {
  if (!metadata || typeof metadata !== 'object') return null;
  const raw = (metadata as Record<string, unknown>).icon;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  if (obj.kind === 'system') {
    return { kind: 'system' };
  }
  if (obj.kind === 'preset' && typeof obj.presetId === 'string' && VALID_PRESET_IDS.has(obj.presetId)) {
    return {
      kind: 'preset',
      presetId: obj.presetId as ProjectIconPresetId,
      color: typeof obj.color === 'string' && obj.color.trim() ? obj.color.trim() : undefined,
    };
  }
  if (obj.kind === 'upload' && isSafeImageDataUrl(obj.dataUrl)) {
    return {
      kind: 'upload',
      dataUrl: obj.dataUrl,
      fileName: typeof obj.fileName === 'string' ? obj.fileName : undefined,
    };
  }
  if (
    obj.kind === 'detected' &&
    isSafeImageDataUrl(obj.dataUrl) &&
    typeof obj.sourcePath === 'string' &&
    obj.sourcePath.length > 0
  ) {
    return {
      kind: 'detected',
      dataUrl: obj.dataUrl,
      sourcePath: obj.sourcePath,
    };
  }
  return null;
}

export function mergeProjectIconIntoMetadata(
  metadata: Record<string, unknown> | undefined | null,
  icon: ProjectIconConfig | null
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...(metadata || {}) };
  if (!icon) {
    delete next.icon;
  } else {
    next.icon = icon;
  }
  return next;
}

// ---- Candidate Scoring for Auto-Detecting Project Default Icon ----

const ICON_CANDIDATE_SCORES: ReadonlyArray<{ pattern: RegExp; score: number }> = [
  { pattern: /^favicon\.svg$/i, score: 100 },
  { pattern: /^icon\.svg$/i, score: 96 },
  { pattern: /^logo\.svg$/i, score: 92 },
  { pattern: /^app-icon\.svg$/i, score: 90 },
  { pattern: /^favicon\.png$/i, score: 86 },
  { pattern: /^icon\.png$/i, score: 84 },
  { pattern: /^apple-touch-icon\.png$/i, score: 82 },
  { pattern: /^logo\.png$/i, score: 78 },
  { pattern: /^favicon\.ico$/i, score: 75 },
  { pattern: /^favicon\.webp$/i, score: 74 },
  { pattern: /^logo\.webp$/i, score: 70 },
  { pattern: /^(brand|mark|symbol)[-_]?(icon|logo)?\.(svg|png|webp)$/i, score: 64 },
  { pattern: /^icon[-_]?(32|64|128|192|512)?\.(png|svg)$/i, score: 62 },
];

const CANDIDATE_ASSET_DIRS = ['public', 'app', 'assets', 'static', 'icons', 'src'];

export function scoreIconCandidateName(fileName: string): number {
  for (const rule of ICON_CANDIDATE_SCORES) {
    if (rule.pattern.test(fileName)) return rule.score;
  }
  return 0;
}

export function pickBestIconCandidate(entries: ProjectFileEntry[], dirPath: string): string | null {
  let bestPath: string | null = null;
  let bestScore = 0;

  for (const entry of entries) {
    if (entry.dir) continue;
    const score = scoreIconCandidateName(entry.name);
    if (score > bestScore) {
      bestScore = score;
      bestPath = dirPath ? `${dirPath}/${entry.name}` : entry.name;
    }
  }
  return bestPath;
}

function mimeForIconPath(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'ico') return 'image/x-icon';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'gif') return 'image/gif';
  return 'image/png';
}

export interface DetectedProjectIconRecord {
  status: 'found' | 'none';
  dataUrl?: string;
  sourcePath?: string;
  checkedAt: number;
}

const memoryDetectedCache = new Map<string, DetectedProjectIconRecord>();
const inflightDetections = new Map<string, Promise<DetectedProjectIconRecord>>();
const cacheListeners = new Set<() => void>();

function notifyCacheListeners() {
  for (const fn of cacheListeners) fn();
}

export function subscribeDetectedIcons(listener: () => void): () => void {
  cacheListeners.add(listener);
  return () => {
    cacheListeners.delete(listener);
  };
}

export function buildProjectDetectCacheKey(projectId: string, root?: string): string {
  return `${projectId}:${root || ''}`;
}

function readDetectedStorage(): Record<string, DetectedProjectIconRecord> {
  try {
    const raw = localStorage.getItem(DETECTED_CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, DetectedProjectIconRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeDetectedStorage(store: Record<string, DetectedProjectIconRecord>) {
  try {
    const keys = Object.keys(store);
    if (keys.length > MAX_CACHED_PROJECTS) {
      keys
        .sort((a, b) => (store[a]?.checkedAt || 0) - (store[b]?.checkedAt || 0))
        .slice(0, keys.length - MAX_CACHED_PROJECTS)
        .forEach((k) => {
          delete store[k];
        });
    }
    localStorage.setItem(DETECTED_CACHE_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage restrictions
  }
}

export function getCachedDetectedProjectIcon(
  projectId: string,
  root?: string
): DetectedProjectIconRecord | null {
  const key = buildProjectDetectCacheKey(projectId, root);
  const mem = memoryDetectedCache.get(key);
  if (mem) return mem;

  const stored = readDetectedStorage()[key];
  if (stored) {
    memoryDetectedCache.set(key, stored);
    return stored;
  }
  return null;
}

export function clearDetectedProjectIconCache(projectId?: string, root?: string) {
  if (!projectId) {
    memoryDetectedCache.clear();
    try {
      localStorage.removeItem(DETECTED_CACHE_STORAGE_KEY);
    } catch {
      // Ignore
    }
    notifyCacheListeners();
    return;
  }
  const key = buildProjectDetectCacheKey(projectId, root);
  memoryDetectedCache.delete(key);
  const store = readDetectedStorage();
  if (key in store) {
    delete store[key];
    writeDetectedStorage(store);
  }
  notifyCacheListeners();
}

function saveDetectedRecord(key: string, record: DetectedProjectIconRecord) {
  memoryDetectedCache.set(key, record);
  if (
    record.status === 'none' ||
    (record.dataUrl && record.dataUrl.length <= MAX_CACHE_DATA_URL_LEN)
  ) {
    const store = readDetectedStorage();
    store[key] = record;
    writeDetectedStorage(store);
  }
  notifyCacheListeners();
}

/**
 * Inspects a gateway project's root and standard asset folders (only those that exist)
 * to auto-detect a default favicon/icon/logo file without spamming 404 requests.
 */
export async function detectProjectDefaultIcon(
  config: GatewayConfig,
  projectId: string,
  root?: string,
  options?: { force?: boolean }
): Promise<DetectedProjectIconRecord> {
  const key = buildProjectDetectCacheKey(projectId, root);
  if (!options?.force) {
    const cached = getCachedDetectedProjectIcon(projectId, root);
    if (cached) return cached;
  }

  const inflight = inflightDetections.get(key);
  if (inflight && !options?.force) return inflight;

  const task = (async (): Promise<DetectedProjectIconRecord> => {
    try {
      const rootRes = await getProjectFiles(config, projectId, '');
      const rootEntries = rootRes.entries || [];

      let candidatePath = pickBestIconCandidate(rootEntries, '');

      // If no icon at root, scan only existing standard asset directories (max 3)
      if (!candidatePath) {
        const rootDirNames = new Set(
          rootEntries.filter((e) => e.dir).map((e) => e.name)
        );
        const dirsToCheck = CANDIDATE_ASSET_DIRS.filter((d) => rootDirNames.has(d)).slice(0, 3);

        for (const dir of dirsToCheck) {
          try {
            const dirRes = await getProjectFiles(config, projectId, dir);
            const entries = dirRes.entries || [];
            candidatePath = pickBestIconCandidate(entries, dir);
            if (candidatePath) break;

            // Check one nested `src/assets` if inside `src`
            if (dir === 'src' && entries.some((e) => e.dir && e.name === 'assets')) {
              const assetsRes = await getProjectFiles(config, projectId, 'src/assets');
              candidatePath = pickBestIconCandidate(assetsRes.entries || [], 'src/assets');
              if (candidatePath) break;
            }
          } catch {
            // Skip unreadable subdirectory
          }
        }
      }

      if (!candidatePath) {
        const noneRecord: DetectedProjectIconRecord = {
          status: 'none',
          checkedAt: Date.now(),
        };
        saveDetectedRecord(key, noneRecord);
        return noneRecord;
      }

      const isSvg = candidatePath.toLowerCase().endsWith('.svg');
      let dataUrl: string | undefined;

      if (isSvg) {
        try {
          const svgRes = await getProjectFiles(config, projectId, candidatePath);
          if (svgRes.content && svgRes.content.includes('<svg')) {
            dataUrl = svgToDataUrl(svgRes.content);
          }
        } catch {
          // Fall back to binary endpoint below
        }
      }

      if (!dataUrl) {
        const bin = await fetchProjectBinaryDataUrl(
          config,
          projectId,
          candidatePath,
          mimeForIconPath(candidatePath)
        );
        if (bin.dataUrl && isSafeImageDataUrl(bin.dataUrl)) {
          dataUrl = bin.dataUrl;
        }
      }

      if (!dataUrl) {
        const noneRecord: DetectedProjectIconRecord = {
          status: 'none',
          checkedAt: Date.now(),
        };
        saveDetectedRecord(key, noneRecord);
        return noneRecord;
      }

      const foundRecord: DetectedProjectIconRecord = {
        status: 'found',
        dataUrl,
        sourcePath: candidatePath,
        checkedAt: Date.now(),
      };
      saveDetectedRecord(key, foundRecord);
      return foundRecord;
    } catch {
      const noneRecord: DetectedProjectIconRecord = {
        status: 'none',
        checkedAt: Date.now(),
      };
      saveDetectedRecord(key, noneRecord);
      return noneRecord;
    } finally {
      inflightDetections.delete(key);
    }
  })();

  inflightDetections.set(key, task);
  return task;
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsText(file);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

function downscaleRasterDataUrl(rawDataUrl: string, maxDim = 96): Promise<string> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      resolve(rawDataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        if (!img.width || !img.height || (img.width <= maxDim && img.height <= maxDim)) {
          resolve(rawDataUrl);
          return;
        }
        const scale = Math.min(maxDim / img.width, maxDim / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

/**
 * Validates, sanitizes (for SVG), and compactly encodes an uploaded icon file
 * so it stores cleanly inside project metadata.
 */
export async function processUploadedProjectIcon(
  file: File
): Promise<{ dataUrl: string; fileName: string }> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const isAllowedMime = file.type.startsWith('image/');
  const isAllowedExt = ALLOWED_IMAGE_EXTS.has(ext);
  if (!isAllowedMime && !isAllowedExt) {
    throw new Error('Unsupported file format. Please upload a PNG, SVG, JPG, WebP, or ICO image.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Icon file is too large (max 2 MB).');
  }

  const isSvg = file.type === 'image/svg+xml' || ext === 'svg';
  if (isSvg) {
    const text = await readFileAsText(file);
    if (!text.includes('<svg')) {
      throw new Error('Invalid SVG file.');
    }
    const dataUrl = svgToDataUrl(text);
    if (dataUrl.length > MAX_CACHE_DATA_URL_LEN) {
      throw new Error('SVG icon is too large after encoding (keep under 60 KB).');
    }
    return { dataUrl, fileName: file.name };
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  if (!isSafeImageDataUrl(rawDataUrl)) {
    throw new Error('Unsupported image encoding.');
  }

  const isIcoOrGif = ext === 'ico' || ext === 'gif' || file.type === 'image/gif';
  const finalDataUrl = isIcoOrGif ? rawDataUrl : await downscaleRasterDataUrl(rawDataUrl, 96);
  return { dataUrl: finalDataUrl, fileName: file.name };
}
