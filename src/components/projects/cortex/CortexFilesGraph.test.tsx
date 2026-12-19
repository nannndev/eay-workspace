// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { CortexFilesGraph, MAX_FILE_GRAPH_NODES } from './CortexFilesGraph';
import { computeSmartLabels } from '../../../lib/projects/cortexFilesLayout';
import { mockGateway, renderWithGateway } from '../../../test/render';

const P = '/gateway/projects/prj_1/cortex';

const makeStatus = (over: Record<string, unknown> = {}) => ({
  enabled: true,
  settings: {
    enabled: true,
    core_budget_tokens: 3000,
    min_files: 10,
    summaries_enabled: false,
    summaries_daily_token_cap: 200000,
    summaries_model: 'auto',
  },
  map: { files: 150, symbols: 900, built_at: 1 },
  knowledge: 2,
  stale_knowledge: 0,
  proposals: 0,
  core_tokens: 1200,
  summaries: {
    files: 150,
    pending: 150,
    summarized: 0,
    estimated_input_tokens: 0,
    estimated_output_tokens: 0,
    daily_cap: 200000,
    used_today: 0,
  },
  ...over,
});

afterEach(() => {
  cleanup();
});

describe('CortexFilesGraph', () => {
  it('renders folder graph for a 150-file repo, expands a folder into files, and opens the file side panel', async () => {
    const folderGraph = {
      level: 'folder',
      truncated: false,
      total_nodes: 3,
      nodes: [
        { path: 'src/auth', lang: 'typescript', symbol_count: 120, in_degree: 14, file_count: 50 },
        { path: 'src/api', lang: 'typescript', symbol_count: 200, in_degree: 4, file_count: 60 },
        { path: 'src/db', lang: 'rust', symbol_count: 80, in_degree: 22, file_count: 40 },
      ],
      edges: [
        { from: 'src/api', to: 'src/auth', weight: 14 },
        { from: 'src/auth', to: 'src/db', weight: 10 },
      ],
    };

    const fileGraph = {
      level: 'file',
      focus: 'src/auth',
      truncated: false,
      total_nodes: 3,
      nodes: [
        { path: 'src/auth/token.ts', lang: 'typescript', symbol_count: 2, in_degree: 2 },
        { path: 'src/api/login.ts', lang: 'typescript', symbol_count: 1, in_degree: 0 },
        { path: 'src/db/pool.rs', lang: 'rust', symbol_count: 1, in_degree: 1 },
      ],
      edges: [
        { from: 'src/api/login.ts', to: 'src/auth/token.ts', weight: 1 },
        { from: 'src/auth/token.ts', to: 'src/db/pool.rs', weight: 1 },
      ],
    };

    const searchHits = {
      hits: [
        { kind: 'symbol', path: 'src/auth/token.ts', symbol: 'verifyToken', line: 12, excerpt: 'fn verifyToken', stale: false },
        { kind: 'symbol', path: 'src/auth/token.ts', symbol: 'issueToken', line: 34, excerpt: 'fn issueToken', stale: false },
        { kind: 'file', path: 'src/auth/token.ts', excerpt: '1024 bytes', stale: false },
      ],
    };

    mockGateway({
      [`GET ${P}`]: { body: makeStatus() },
      [`GET ${P}/graph?level=folder`]: { body: folderGraph },
      [`GET ${P}/graph?level=file&focus=src%2Fauth`]: { body: fileGraph },
      [`GET ${P}/graph?level=file&focus=src%2Fauth%2Ftoken.ts`]: { body: { ...fileGraph, focus: 'src/auth/token.ts' } },
      [`GET ${P}/search`]: { body: searchHits },
    });

    renderWithGateway(<CortexFilesGraph projectId="prj_1" hasRoot />);

    // Opens at folder level
    const authFolder = await screen.findByRole('button', { name: /Folder src\/auth/i });
    expect(authFolder).toBeTruthy();

    // Clicking a folder expands it into files (pointerDown + pointerUp or keyboard Enter)
    fireEvent.keyDown(authFolder, { key: 'Enter' });
    const tokenNode = await screen.findByRole('button', { name: /File src\/auth\/token\.ts/i });
    expect(tokenNode).toBeTruthy();

    // Clicking a file opens the side panel with symbols, imports, and imported by
    fireEvent.keyDown(tokenNode, { key: 'Enter' });
    const panel = await screen.findByLabelText('File dependency details');
    expect(await within(panel).findByText('verifyToken')).toBeTruthy();
    expect(within(panel).getByText('issueToken')).toBeTruthy();
    expect(within(panel).getByText('src/db/pool.rs')).toBeTruthy();
    expect(within(panel).getByText('src/api/login.ts')).toBeTruthy();
  });

  it('caps file-level graph rendering at 300 nodes', async () => {
    const oversizedNodes = Array.from({ length: 340 }, (_, i) => ({
      path: `src/mod_${i}.ts`,
      lang: 'typescript',
      symbol_count: 1,
      in_degree: i % 5,
    }));

    mockGateway({
      [`GET ${P}`]: { body: makeStatus({ map: { files: 340, symbols: 340, built_at: 1 } }) },
      [`GET ${P}/graph?level=folder`]: {
        body: {
          level: 'folder',
          truncated: false,
          total_nodes: 1,
          nodes: [{ path: 'src', lang: 'typescript', symbol_count: 340, in_degree: 0, file_count: 340 }],
          edges: [],
        },
      },
      [`GET ${P}/graph?level=file&focus=src`]: {
        body: {
          level: 'file',
          focus: 'src',
          truncated: true,
          total_nodes: 340,
          nodes: oversizedNodes,
          edges: [],
        },
      },
    });

    renderWithGateway(<CortexFilesGraph projectId="prj_1" hasRoot />);
    fireEvent.keyDown(await screen.findByRole('button', { name: /Folder src/i }), { key: 'Enter' });

    await waitFor(() => {
      const rendered = document.querySelectorAll('g[data-node]');
      expect(rendered.length).toBe(MAX_FILE_GRAPH_NODES);
    });
  });

  it('focuses a file via the search box', async () => {
    mockGateway({
      [`GET ${P}`]: { body: makeStatus() },
      [`GET ${P}/graph?level=folder`]: {
        body: {
          level: 'folder',
          truncated: false,
          total_nodes: 1,
          nodes: [{ path: 'src', lang: 'typescript', symbol_count: 5, in_degree: 0, file_count: 12 }],
          edges: [],
        },
      },
      [`GET ${P}/graph?level=file&focus=src%2Findex.ts`]: {
        body: {
          level: 'file',
          focus: 'src/index.ts',
          truncated: false,
          total_nodes: 1,
          nodes: [{ path: 'src/index.ts', lang: 'typescript', symbol_count: 1, in_degree: 0 }],
          edges: [],
        },
      },
      [`GET ${P}/search`]: {
        body: {
          hits: [{ kind: 'file', path: 'src/index.ts', excerpt: '120 bytes', stale: false }],
        },
      },
    });

    renderWithGateway(<CortexFilesGraph projectId="prj_1" hasRoot />);
    await screen.findByRole('button', { name: /Folder src/i });

    const input = screen.getByLabelText('Focus a file');
    fireEvent.change(input, { target: { value: 'src/index.ts' } });
    const option = await screen.findByRole('option', { name: 'src/index.ts' });
    fireEvent.click(option);

    expect(await screen.findByLabelText('File dependency details')).toBeTruthy();
  });

  it('shows empty state when Cortex is disabled', async () => {
    const calls = mockGateway({
      [`GET ${P}`]: { body: makeStatus({ enabled: false, settings: { ...makeStatus().settings, enabled: false } }) },
    });

    renderWithGateway(<CortexFilesGraph projectId="prj_1" hasRoot />);
    expect(await screen.findByText(/Project Cortex is disabled/i)).toBeTruthy();
    expect(calls.some((c) => c.path.endsWith('/graph'))).toBe(false);
  });

  it('shows empty state when the project is below min_files', async () => {
    const calls = mockGateway({
      [`GET ${P}`]: {
        body: makeStatus({
          settings: { ...makeStatus().settings, min_files: 50 },
          map: { files: 12, symbols: 30, built_at: 1 },
        }),
      },
    });

    renderWithGateway(<CortexFilesGraph projectId="prj_1" hasRoot />);
    expect(await screen.findByText(/below the minimum file threshold/i)).toBeTruthy();
    expect(calls.some((c) => c.path.endsWith('/graph'))).toBe(false);
  });

  it('disambiguates duplicate folder names, switches layouts, filters languages/orphans, and triggers file actions', async () => {
    const labels = computeSmartLabels([
      '.',
      'crates/eay-codemap/src',
      'crates/eay-gateway/src',
      'crates/eay-gateway/routes',
    ]);
    expect(labels.get('.')).toBe('(root)');
    expect(labels.get('crates/eay-codemap/src')).toBe('eay-codemap/src');
    expect(labels.get('crates/eay-gateway/src')).toBe('eay-gateway/src');
    expect(labels.get('crates/eay-gateway/routes')).toBe('routes');

    const onOpenProjectFile = vi.fn();
    const onAskAgentPrompt = vi.fn();

    mockGateway({
      [`GET ${P}`]: { body: makeStatus() },
      [`GET ${P}/graph?level=folder`]: {
        body: {
          level: 'folder',
          truncated: false,
          total_nodes: 3,
          nodes: [
            { path: 'crates/core/src', lang: 'rust', symbol_count: 30, in_degree: 5, file_count: 10 },
            { path: 'crates/api/src', lang: 'rust', symbol_count: 20, in_degree: 0, file_count: 8 },
            { path: 'docs', lang: 'markdown', symbol_count: 4, in_degree: 0, file_count: 2 },
          ],
          edges: [{ from: 'crates/api/src', to: 'crates/core/src', weight: 5 }],
        },
      },
      [`GET ${P}/graph?level=file&focus=crates%2Fcore%2Fsrc`]: {
        body: {
          level: 'file',
          focus: 'crates/core/src',
          truncated: false,
          total_nodes: 1,
          nodes: [{ path: 'crates/core/src/lib.rs', lang: 'rust', symbol_count: 1, in_degree: 3 }],
          edges: [],
        },
      },
      [`GET ${P}/search`]: {
        body: {
          hits: [{ kind: 'symbol', path: 'crates/core/src/lib.rs', symbol: 'boot', line: 2, excerpt: 'fn boot', stale: false }],
        },
      },
      '/gateway/projects/prj_1/files': {
        body: { content: '// core\npub fn boot() {}\n' },
      },
      'GET /gateway/projects/prj_1/files': {
        body: { content: '// core\npub fn boot() {}\n' },
      },
    });

    renderWithGateway(
      <CortexFilesGraph
        projectId="prj_1"
        hasRoot
        onOpenProjectFile={onOpenProjectFile}
        onAskAgentPrompt={onAskAgentPrompt}
      />
    );

    expect(await screen.findByText('core/src')).toBeTruthy();
    expect(screen.getByText('api/src')).toBeTruthy();

    // Switch layout mode to Layered & Hubs
    fireEvent.click(screen.getByRole('button', { name: /Layered/i }));
    expect(screen.getByText('ENTRYPOINTS & CONSUMERS')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Hubs/i }));
    expect(screen.getByText('CORE HUBS')).toBeTruthy();

    // Connected-only hides isolated `docs` folder
    fireEvent.click(screen.getByRole('button', { name: /Connected/i }));
    await waitFor(() => {
      expect(document.querySelectorAll('g[data-node]').length).toBe(2);
    });

    // Expand `crates/core/src` -> inspect `lib.rs` -> Open File, Ask Impact & Source Peek
    const coreFolder = screen.getByRole('button', { name: /Folder crates\/core\/src/i });
    fireEvent.keyDown(coreFolder, { key: 'Enter' });

    const libNode = await screen.findByRole('button', { name: /File crates\/core\/src\/lib\.rs/i });
    fireEvent.keyDown(libNode, { key: 'Enter' });

    const panel = await screen.findByLabelText('File dependency details');
    fireEvent.click(within(panel).getByRole('button', { name: /Open File/i }));
    expect(onOpenProjectFile).toHaveBeenCalledWith('crates/core/src/lib.rs');

    fireEvent.click(within(panel).getByRole('button', { name: /Ask Impact/i }));
    expect(onAskAgentPrompt).toHaveBeenCalledTimes(1);

    // Clicking symbol jumps into Source Peek
    fireEvent.click(await within(panel).findByText('boot'));
    expect(await within(panel).findByText(/pub fn boot/)).toBeTruthy();
  });
});
