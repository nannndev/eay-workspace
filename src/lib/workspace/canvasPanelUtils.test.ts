import { describe, expect, it } from 'vitest';
import { CanvasArtifact } from '../../types/gateway';
import {
  formatShortTime,
  normalizeLiveUrl,
  previewKindToCanvasKind,
  resolveCanvasPreviewKind,
} from './canvasPanelUtils';

function artifact(overrides: Partial<CanvasArtifact>): CanvasArtifact {
  return { id: 'a', title: 'untitled', language: '', content: '', kind: 'code', updatedAt: 0, ...overrides };
}

describe('normalizeLiveUrl', () => {
  it('defaults an empty value to the Vite dev server', () => {
    expect(normalizeLiveUrl('   ')).toBe('http://localhost:5173');
  });
  it('expands bare ports', () => {
    expect(normalizeLiveUrl('3000')).toBe('http://localhost:3000');
    expect(normalizeLiveUrl(':8080/app')).toBe('http://localhost:8080/app');
  });
  it('adds a scheme when missing and keeps existing ones', () => {
    expect(normalizeLiveUrl(' example.com/x ')).toBe('http://example.com/x');
    expect(normalizeLiveUrl('HTTPS://example.com')).toBe('HTTPS://example.com');
  });
});

describe('resolveCanvasPreviewKind', () => {
  it('returns none without an artifact', () => {
    expect(resolveCanvasPreviewKind(null)).toBe('none');
  });
  it('uses previewable kinds directly', () => {
    expect(resolveCanvasPreviewKind(artifact({ kind: 'svg', title: 'x.ts' }))).toBe('svg');
    expect(resolveCanvasPreviewKind(artifact({ kind: 'pdf' }))).toBe('pdf');
  });
  it('detects code artifacts by title, then by language', () => {
    expect(resolveCanvasPreviewKind(artifact({ title: 'index.html', language: 'ts' }))).toBe('html');
    expect(resolveCanvasPreviewKind(artifact({ title: 'notes', language: 'md' }))).toBe('markdown');
    expect(resolveCanvasPreviewKind(artifact({ title: 'main.ts', language: 'typescript' }))).toBe('none');
  });
});

describe('previewKindToCanvasKind', () => {
  it('maps none to code and passes other kinds through', () => {
    expect(previewKindToCanvasKind('none')).toBe('code');
    expect(previewKindToCanvasKind('html')).toBe('html');
  });
});

describe('formatShortTime', () => {
  it('formats a timestamp as a non-empty time string', () => {
    expect(formatShortTime(Date.UTC(2024, 0, 1, 9, 5))).toMatch(/\d/);
  });
});
