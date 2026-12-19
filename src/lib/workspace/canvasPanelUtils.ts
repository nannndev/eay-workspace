import { CanvasArtifact, CanvasArtifactKind } from '../../types/gateway';
import { FilePreviewKind, detectLanguage } from '../files/codeHighlighter';

export interface ArtifactVersionSnapshot {
  version: number;
  content: string;
  savedAt: number;
  label: string;
}

export type CanvasViewMode = 'code' | 'split' | 'diff' | 'preview';
export type CanvasViewport = 'desktop' | 'tablet' | 'mobile';

export const LIVE_URL_STORAGE_KEY = 'eay_canvas_live_url_v1';
export const QUICK_LOCAL_PORTS = [3000, 5173, 8080, 4321];

export function normalizeLiveUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'http://localhost:5173';
  if (/^:\d+/.test(trimmed)) return `http://localhost${trimmed}`;
  if (/^\d+$/.test(trimmed)) return `http://localhost:${trimmed}`;
  if (!/^https?:\/\//i.test(trimmed)) return `http://${trimmed}`;
  return trimmed;
}

export function resolveCanvasPreviewKind(artifact: CanvasArtifact | null): FilePreviewKind {
  if (!artifact) return 'none';
  if (
    artifact.kind === 'html' ||
    artifact.kind === 'markdown' ||
    artifact.kind === 'svg' ||
    artifact.kind === 'csv' ||
    artifact.kind === 'image' ||
    artifact.kind === 'json' ||
    artifact.kind === 'pdf'
  ) {
    return artifact.kind;
  }
  const byTitle = detectLanguage(artifact.title);
  if (byTitle.previewKind !== 'none') return byTitle.previewKind;
  return detectLanguage(artifact.language || '').previewKind;
}

export function previewKindToCanvasKind(pk: FilePreviewKind): CanvasArtifactKind {
  return pk === 'none' ? 'code' : pk;
}

export function formatShortTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}
