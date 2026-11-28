// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GatewayConfig } from '../../types/gateway';
import {
  clearDetectedProjectIconCache,
  detectProjectDefaultIcon,
  getCachedDetectedProjectIcon,
  mergeProjectIconIntoMetadata,
  pickBestIconCandidate,
  processUploadedProjectIcon,
  readProjectIconFromMetadata,
  sanitizeSvgMarkup,
  scoreIconCandidateName,
} from './projectIcon';

const mockGetProjectFiles = vi.fn();
const mockFetchProjectBinaryDataUrl = vi.fn();

vi.mock('../gateway', () => ({
  getProjectFiles: (...args: unknown[]) => mockGetProjectFiles(...args),
  fetchProjectBinaryDataUrl: (...args: unknown[]) => mockFetchProjectBinaryDataUrl(...args),
}));

const TEST_CONFIG: GatewayConfig = {
  baseUrl: 'http://localhost:8787',
  adminToken: 'tok',
  virtualKey: '',
};

describe('projectIcon helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    clearDetectedProjectIconCache();
  });

  it('round-trips preset, upload, detected, and system configs through metadata', () => {
    const presetMeta = mergeProjectIconIntoMetadata(
      { defaults: { mode: 'vibe' } },
      { kind: 'preset', presetId: 'rocket', color: '#3b82f6' }
    );
    expect(presetMeta.defaults).toEqual({ mode: 'vibe' });
    expect(readProjectIconFromMetadata(presetMeta)).toEqual({
      kind: 'preset',
      presetId: 'rocket',
      color: '#3b82f6',
    });

    const uploadMeta = mergeProjectIconIntoMetadata(presetMeta, {
      kind: 'upload',
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      fileName: 'brand.png',
    });
    expect(readProjectIconFromMetadata(uploadMeta)).toEqual({
      kind: 'upload',
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      fileName: 'brand.png',
    });

    const detectedMeta = mergeProjectIconIntoMetadata(uploadMeta, {
      kind: 'detected',
      dataUrl: 'data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C%2Fsvg%3E',
      sourcePath: 'public/favicon.svg',
    });
    expect(readProjectIconFromMetadata(detectedMeta)).toEqual({
      kind: 'detected',
      dataUrl: 'data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C%2Fsvg%3E',
      sourcePath: 'public/favicon.svg',
    });

    const systemMeta = mergeProjectIconIntoMetadata(detectedMeta, { kind: 'system' });
    expect(readProjectIconFromMetadata(systemMeta)).toEqual({ kind: 'system' });

    const autoMeta = mergeProjectIconIntoMetadata(systemMeta, null);
    expect('icon' in autoMeta).toBe(false);
    expect(readProjectIconFromMetadata(autoMeta)).toBeNull();
  });

  it('rejects malformed presets and unsafe data URLs in metadata', () => {
    expect(
      readProjectIconFromMetadata({
        icon: { kind: 'preset', presetId: 'not-a-real-icon' },
      })
    ).toBeNull();

    expect(
      readProjectIconFromMetadata({
        icon: { kind: 'upload', dataUrl: 'javascript:alert(1)' },
      })
    ).toBeNull();

    expect(
      readProjectIconFromMetadata({
        icon: { kind: 'upload', dataUrl: 'data:text/html,<script>alert(1)</script>' },
      })
    ).toBeNull();
  });

  it('sanitizes dangerous tags, event handlers, and javascript URIs from SVG markup', () => {
    const dirty =
      '<svg onload="alert(1)"><script>evil()</script><foreignObject><div>x</div></foreignObject><a href="javascript:alert(2)"><circle r="5" onclick=\'bad()\' /></a></svg>';
    const clean = sanitizeSvgMarkup(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('<foreignObject');
    expect(clean).not.toContain('onload=');
    expect(clean).not.toContain('onclick=');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('<circle r="5"');
  });

  it('scores and picks the highest-priority icon candidate while skipping directories', () => {
    expect(scoreIconCandidateName('favicon.svg')).toBeGreaterThan(
      scoreIconCandidateName('logo.png')
    );
    expect(scoreIconCandidateName('logo.png')).toBeGreaterThan(
      scoreIconCandidateName('favicon.ico')
    );
    expect(scoreIconCandidateName('README.md')).toBe(0);

    const best = pickBestIconCandidate(
      [
        { name: 'favicon.svg', dir: true },
        { name: 'README.md', dir: false },
        { name: 'favicon.ico', dir: false },
        { name: 'logo.png', dir: false },
        { name: 'icon.svg', dir: false },
      ],
      'public'
    );
    expect(best).toBe('public/icon.svg');
  });

  it('auto-detects an icon inside public/ and caches it in memory and localStorage', async () => {
    mockGetProjectFiles.mockImplementation(async (_cfg: unknown, _pid: string, path: string) => {
      if (path === '') {
        return {
          path: '',
          entries: [
            { name: 'package.json', dir: false, size: 300 },
            { name: 'public', dir: true, size: 0 },
            { name: 'src', dir: true, size: 0 },
          ],
        };
      }
      if (path === 'public') {
        return {
          path: 'public',
          entries: [{ name: 'favicon.svg', dir: false, size: 120 }],
        };
      }
      if (path === 'public/favicon.svg') {
        return {
          path: 'public/favicon.svg',
          content: '<svg viewBox="0 0 16 16"><rect width="16" height="16"/></svg>',
        };
      }
      return { path, entries: [] };
    });

    const detected = await detectProjectDefaultIcon(TEST_CONFIG, 'proj_web', '/repo/web');
    expect(detected.status).toBe('found');
    expect(detected.sourcePath).toBe('public/favicon.svg');
    expect(detected.dataUrl).toContain('data:image/svg+xml');

    // Second call hits cache without extra gateway calls
    const cached = getCachedDetectedProjectIcon('proj_web', '/repo/web');
    expect(cached?.status).toBe('found');
    const second = await detectProjectDefaultIcon(TEST_CONFIG, 'proj_web', '/repo/web');
    expect(second.sourcePath).toBe('public/favicon.svg');
    expect(mockGetProjectFiles).toHaveBeenCalledTimes(3);
  });

  it('records status "none" when no default project icon exists', async () => {
    mockGetProjectFiles.mockResolvedValue({
      path: '',
      entries: [{ name: 'main.go', dir: false, size: 400 }],
    });

    const detected = await detectProjectDefaultIcon(TEST_CONFIG, 'proj_cli', '/repo/cli');
    expect(detected.status).toBe('none');
    expect(detected.dataUrl).toBeUndefined();
  });

  it('validates and sanitizes uploaded SVG icons and rejects invalid or oversized files', async () => {
    const svgFile = new File(
      ['<svg onload="alert(1)"><circle cx="8" cy="8" r="6"/></svg>'],
      'my-logo.svg',
      { type: 'image/svg+xml' }
    );
    const processed = await processUploadedProjectIcon(svgFile);
    expect(processed.fileName).toBe('my-logo.svg');
    expect(processed.dataUrl.startsWith('data:image/svg+xml')).toBe(true);
    expect(decodeURIComponent(processed.dataUrl)).not.toContain('onload=');

    const badFile = new File(['hello world'], 'notes.txt', { type: 'text/plain' });
    await expect(processUploadedProjectIcon(badFile)).rejects.toThrow(/Unsupported file format/i);

    const hugeFile = new File([new Uint8Array(2 * 1024 * 1024 + 10)], 'big.png', {
      type: 'image/png',
    });
    await expect(processUploadedProjectIcon(hugeFile)).rejects.toThrow(/too large/i);
  });
});
