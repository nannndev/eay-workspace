import React, { useMemo, useState } from 'react';
import {
  Code2,
  Download,
  Image as ImageIcon,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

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

/**
 * Detects supported image file types (PNG, JPEG, SVG, GIF, WebP, ICO, AVIF, BMP)
 * from a file path/name and optional MIME type.
 */
export function detectImageFileType(
  path: string,
  mimeType?: string
): ImageTypeInfo | null {
  const cleanPath = (path || '').trim().toLowerCase().split('?')[0].split('#')[0];
  const base = cleanPath.split('/').pop() || cleanPath;
  const dotIdx = base.lastIndexOf('.');
  if (dotIdx > 0) {
    const ext = base.slice(dotIdx + 1);
    if (IMAGE_TYPE_BY_EXT[ext]) return IMAGE_TYPE_BY_EXT[ext];
  }
  if (mimeType) {
    const cleanMime = mimeType.trim().toLowerCase().split(';')[0];
    if (IMAGE_TYPE_BY_MIME[cleanMime]) return IMAGE_TYPE_BY_MIME[cleanMime];
  }
  return null;
}

export function isSupportedImageFile(path: string, mimeType?: string): boolean {
  return detectImageFileType(path, mimeType) !== null;
}

export function buildSvgDataUrl(svgSource: string): string | null {
  const trimmed = svgSource.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:image/svg+xml')) return trimmed;
  let normalized = trimmed;
  if (/<svg\b/i.test(normalized) && !/\bxmlns\s*=/i.test(normalized)) {
    normalized = normalized.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(normalized)}`;
}

export function buildImagePreviewSrc(options: {
  path: string;
  content?: string;
  dataUrl?: string;
  mimeType?: string;
}): string | null {
  const { path, content = '', dataUrl, mimeType } = options;
  const info = detectImageFileType(path, mimeType);

  if (info?.type === 'svg') {
    if (dataUrl && dataUrl.startsWith('data:image/svg+xml')) return dataUrl;
    const svgUrl = buildSvgDataUrl(content);
    if (svgUrl) return svgUrl;
    return dataUrl || null;
  }

  if (dataUrl && dataUrl.trim().length > 0) {
    return dataUrl.trim();
  }

  const trimmed = content.trim();
  if (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }

  return null;
}

function extractSvgViewBox(svgSource: string): string | null {
  const vb = svgSource.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  if (vb) return vb[1].trim();
  const w = svgSource.match(/\bwidth\s*=\s*["']([^"']+)["']/i);
  const h = svgSource.match(/\bheight\s*=\s*["']([^"']+)["']/i);
  if (w && h) return `${w[1]} × ${h[1]}`;
  return null;
}

function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function triggerDownload(filename: string, href: string, isTextContent = false, mime = 'image/png') {
  const a = document.createElement('a');
  let objectUrl: string | null = null;
  if (isTextContent) {
    const blob = new Blob([href], { type: mime });
    objectUrl = URL.createObjectURL(blob);
    a.href = objectUrl;
  } else {
    a.href = href;
  }
  a.download = filename.split('/').pop() || 'image';
  a.click();
  if (objectUrl) {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}

type BackdropMode = 'checker' | 'dark' | 'light';
type ZoomMode = 'fit' | number;

const CHECKER_STYLE: React.CSSProperties = {
  backgroundColor: 'var(--bg-elevated)',
  backgroundImage:
    'linear-gradient(45deg, rgba(128,128,128,0.14) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,0.14) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.14) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.14) 75%)',
  backgroundSize: '18px 18px',
  backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0',
};

export interface ImagePreviewProps {
  path: string;
  content?: string;
  dataUrl?: string;
  mimeType?: string;
  size?: number;
  error?: string;
  compact?: boolean;
  onOpenCode?: () => void;
}

/**
 * Specialized image viewer component for PNG, JPEG, SVG, GIF (and modern web image formats).
 * Detects the image type automatically and renders a centered <img> with backdrop & zoom controls.
 */
export const ImagePreview: React.FC<ImagePreviewProps> = ({
  path,
  content = '',
  dataUrl,
  mimeType,
  size,
  error,
  compact = false,
  onOpenCode,
}) => {
  const [backdrop, setBackdrop] = useState<BackdropMode>('checker');
  const [zoom, setZoom] = useState<ZoomMode>('fit');
  const [naturalDims, setNaturalDims] = useState<{ w: number; h: number } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const imageType = useMemo(() => detectImageFileType(path, mimeType), [path, mimeType]);
  const isSvg = imageType?.type === 'svg';

  const resolvedSrc = useMemo(
    () => buildImagePreviewSrc({ path, content, dataUrl, mimeType }),
    [path, content, dataUrl, mimeType]
  );

  const svgViewBox = useMemo(
    () => (isSvg && content ? extractSvgViewBox(content) : null),
    [isSvg, content]
  );

  const stageStyle: React.CSSProperties =
    backdrop === 'checker'
      ? CHECKER_STYLE
      : backdrop === 'dark'
      ? { backgroundColor: '#0E1117' }
      : { backgroundColor: '#F8FAFC' };

  const numericZoom = zoom === 'fit' ? 100 : zoom;
  const stepZoom = (delta: number) => {
    const next = Math.min(400, Math.max(25, numericZoom + delta));
    setZoom(next);
  };

  const fileName = path.split('/').pop() || 'Image preview';
  const resolvedSize = size ?? (isSvg && content ? content.length : undefined);

  if (!imageType || !resolvedSrc || loadFailed) {
    return (
      <div
        data-testid="image-preview-fallback"
        className="h-full flex flex-col items-center justify-center p-6 text-center gap-3 bg-[var(--bg-app)]"
      >
        <div className="w-11 h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--text-muted)]">
          <ImageIcon className="w-5 h-5" />
        </div>
        <div className="max-w-md space-y-1">
          <div className="text-[13px] font-medium text-[var(--text-primary)]">
            {!imageType
              ? 'Unsupported image file type'
              : isSvg
              ? 'Unable to render SVG preview'
              : `Preview unavailable for ${imageType.label} image`}
          </div>
          <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed">
            {error ||
              (isSvg
                ? 'The SVG markup appears empty or malformed. Switch to Code view to inspect the XML source.'
                : 'Binary image payload was not provided by the remote gateway. Use Open Local Folder in Files to inspect local images directly.')}
          </p>
        </div>
        {isSvg && onOpenCode && (
          <button
            type="button"
            onClick={onOpenCode}
            className="h-7 px-3 rounded-lg text-[11.5px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] inline-flex items-center gap-1.5"
          >
            <Code2 className="w-3.5 h-3.5" />
            Inspect SVG source
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="image-preview"
      data-image-type={imageType.type}
      className="h-full flex flex-col min-h-0 bg-[var(--bg-app)]"
    >
      {!compact && (
        <div className="shrink-0 h-9 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] font-mono tabular-nums whitespace-nowrap">
            {naturalDims ? (
              <span className="text-[var(--text-secondary)]">
                {naturalDims.w} × {naturalDims.h} px
              </span>
            ) : svgViewBox ? (
              <span className="text-[var(--text-secondary)]">viewBox {svgViewBox}</span>
            ) : null}
            {(naturalDims || svgViewBox) && resolvedSize !== undefined && <span>·</span>}
            {resolvedSize !== undefined && <span>{formatBytes(resolvedSize)}</span>}
            {(naturalDims || svgViewBox || resolvedSize !== undefined) && <span>·</span>}
            <span className="text-[var(--text-secondary)]">
              {isSvg ? 'SVG Vector' : imageType.label}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] p-0.5 text-[10.5px]">
              {(['checker', 'dark', 'light'] as BackdropMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setBackdrop(mode)}
                  className={`h-5 px-2 rounded capitalize transition-colors whitespace-nowrap ${
                    backdrop === mode
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] p-0.5 text-[10.5px]">
              <button
                type="button"
                onClick={() => stepZoom(-25)}
                title="Zoom out"
                aria-label="Zoom out"
                className="h-5 w-5 flex items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <ZoomOut className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setZoom('fit')}
                className={`h-5 px-1.5 rounded font-mono tabular-nums whitespace-nowrap ${
                  zoom === 'fit'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {zoom === 'fit' ? 'Fit' : `${zoom}%`}
              </button>
              <button
                type="button"
                onClick={() => stepZoom(25)}
                title="Zoom in"
                aria-label="Zoom in"
                className="h-5 w-5 flex items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <ZoomIn className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(100)}
                title="Actual size (100%)"
                className={`h-5 px-1.5 rounded font-mono tabular-nums ${
                  zoom === 100
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                1:1
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                isSvg && content
                  ? triggerDownload(path, content, true, imageType.mimeType)
                  : triggerDownload(path, resolvedSrc, false, imageType.mimeType)
              }
              title="Download image"
              className="h-6 px-2 rounded-md border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Download className="w-3 h-3" />
              Download
            </button>
          </div>
        </div>
      )}

      <div
        className={`flex-1 min-h-0 overflow-auto flex items-center justify-center ${
          compact ? 'p-3' : 'p-6'
        }`}
        style={stageStyle}
      >
        <img
          src={resolvedSrc}
          alt={fileName}
          onLoad={(e) => {
            setLoadFailed(false);
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setNaturalDims({ w: img.naturalWidth, h: img.naturalHeight });
            }
          }}
          onError={() => setLoadFailed(true)}
          className={
            zoom === 'fit'
              ? 'max-w-full max-h-full object-contain rounded shadow-sm select-none mx-auto'
              : 'object-contain rounded shadow-sm select-none mx-auto transition-transform duration-150'
          }
          style={
            zoom === 'fit'
              ? isSvg
                ? { minWidth: compact ? '64px' : '180px', minHeight: compact ? '64px' : '180px' }
                : undefined
              : {
                  width: naturalDims ? `${Math.round((naturalDims.w * zoom) / 100)}px` : `${zoom}%`,
                  maxWidth: 'none',
                }
          }
        />
      </div>
    </div>
  );
};
