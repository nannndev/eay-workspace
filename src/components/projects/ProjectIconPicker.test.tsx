// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { GatewayConfig, GatewayProject } from '../../types/gateway';
import { clearDetectedProjectIconCache, ProjectIconConfig } from '../../lib/projects/projectIcon';
import { ProjectIcon } from './ProjectIcon';
import { ProjectIconPicker } from './ProjectIconPicker';

const mockGetProjectFiles = vi.fn();
const mockFetchProjectBinaryDataUrl = vi.fn();

vi.mock('../../lib/gateway', () => ({
  getProjectFiles: (...args: unknown[]) => mockGetProjectFiles(...args),
  fetchProjectBinaryDataUrl: (...args: unknown[]) => mockFetchProjectBinaryDataUrl(...args),
}));

const TEST_CONFIG: GatewayConfig = {
  baseUrl: 'http://localhost:8787',
  adminToken: 'tok',
  virtualKey: '',
};

const SAMPLE_PROJECT: GatewayProject = {
  id: 'proj_alpha',
  name: 'Alpha App',
  root: '/Users/dev/alpha',
  metadata: {},
};

describe('ProjectIcon and ProjectIconPicker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    clearDetectedProjectIconCache();
  });

  afterEach(() => {
    cleanup();
  });

  it('allows selecting a preset icon, applying a tint, and toggling system default', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <ProjectIconPicker
        project={SAMPLE_PROJECT}
        config={TEST_CONFIG}
        value={null}
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByRole('radio', { name: 'Icon Launch' }));
    expect(onChange).toHaveBeenLastCalledWith({
      kind: 'preset',
      presetId: 'rocket',
      color: undefined,
    });

    const presetValue: ProjectIconConfig = { kind: 'preset', presetId: 'rocket' };
    rerender(
      <ProjectIconPicker
        project={SAMPLE_PROJECT}
        config={TEST_CONFIG}
        value={presetValue}
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tint Emerald' }));
    expect(onChange).toHaveBeenLastCalledWith({
      kind: 'preset',
      presetId: 'rocket',
      color: '#10b981',
    });

    fireEvent.click(screen.getByRole('button', { name: /System/i }));
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'system' });
  });

  it('auto-detects project favicon and falls back cleanly when none is found', async () => {
    mockGetProjectFiles.mockImplementation(async (_cfg: unknown, _pid: string, path: string) => {
      if (path === '') {
        return { path: '', entries: [{ name: 'favicon.svg', dir: false, size: 80 }] };
      }
      if (path === 'favicon.svg') {
        return {
          path: 'favicon.svg',
          content: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="7"/></svg>',
        };
      }
      return { path, entries: [] };
    });

    const onChange = vi.fn();
    render(
      <ProjectIconPicker
        project={SAMPLE_PROJECT}
        config={TEST_CONFIG}
        value={null}
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Auto-detect/i }));

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'detected',
          sourcePath: 'favicon.svg',
        })
      );
    });
    expect(screen.getByText(/Detected favicon\.svg/i)).toBeTruthy();

    // Now test when no icon exists in root
    mockGetProjectFiles.mockResolvedValue({ path: '', entries: [{ name: 'index.ts', dir: false, size: 40 }] });
    fireEvent.click(screen.getByRole('button', { name: /Auto-detect/i }));

    await waitFor(() => {
      expect(screen.getByText(/No favicon or logo found/i)).toBeTruthy();
    });
  });

  it('uploads a custom SVG icon file through the hidden file input', async () => {
    const onChange = vi.fn();
    render(
      <ProjectIconPicker
        project={SAMPLE_PROJECT}
        config={TEST_CONFIG}
        value={null}
        onChange={onChange}
      />
    );

    const fileInput = screen.getByLabelText('Upload custom project icon') as HTMLInputElement;
    const svgFile = new File(['<svg><rect width="12" height="12"/></svg>'], 'custom.svg', {
      type: 'image/svg+xml',
    });

    fireEvent.change(fileInput, { target: { files: [svgFile] } });

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'upload',
          fileName: 'custom.svg',
        })
      );
    });
    expect(screen.getByText(/Uploaded custom\.svg/i)).toBeTruthy();
  });

  it('renders uploaded image, preset SVG, and monogram fallback cleanly in ProjectIcon', () => {
    const { container, rerender } = render(
      <ProjectIcon
        project={{
          ...SAMPLE_PROJECT,
          metadata: {
            icon: {
              kind: 'upload',
              dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
              fileName: 'logo.png',
            },
          },
        }}
        disableAutoDetect
      />
    );

    const img = container.querySelector('img');
    expect(img).toBeTruthy();
    expect(img?.getAttribute('src')).toBe('data:image/png;base64,iVBORw0KGgo=');

    rerender(
      <ProjectIcon
        project={{
          ...SAMPLE_PROJECT,
          metadata: { icon: { kind: 'system' } },
        }}
        fallback="monogram"
        monogram="AA"
        disableAutoDetect
      />
    );
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('AA')).toBeTruthy();
  });
});
