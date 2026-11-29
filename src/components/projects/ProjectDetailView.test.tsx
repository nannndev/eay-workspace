// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProjectDetailView } from './ProjectDetailView';
import {
  buildSessionOverridesFromProject,
  extractProjectDefaults,
  mergeProjectDefaultsIntoMetadata,
} from './projectDefaults';
import type {
  GatewayProject,
  GatewayTeam,
  WorkspaceSession,
} from '../../types/gateway';

const mockUpdateProject = vi.fn();
const mockDeleteProject = vi.fn();
const mockLinkTeamToProject = vi.fn();
const mockGetProjectDetail = vi.fn();
const mockGetProjectFootprint = vi.fn();
const mockGetProjectGitStatus = vi.fn();
const mockGetProjectUsage = vi.fn();
const mockGetProjectFiles = vi.fn();
const mockWriteProjectFile = vi.fn();
const mockSyncProjectFootprint = vi.fn();

vi.mock('../../lib/gateway', () => ({
  updateProject: (...args: unknown[]) => mockUpdateProject(...args),
  deleteProject: (...args: unknown[]) => mockDeleteProject(...args),
  linkTeamToProject: (...args: unknown[]) => mockLinkTeamToProject(...args),
  getProjectDetail: (...args: unknown[]) => mockGetProjectDetail(...args),
  getProjectFootprint: (...args: unknown[]) => mockGetProjectFootprint(...args),
  getProjectGitStatus: (...args: unknown[]) => mockGetProjectGitStatus(...args),
  getProjectUsage: (...args: unknown[]) => mockGetProjectUsage(...args),
  getProjectFiles: (...args: unknown[]) => mockGetProjectFiles(...args),
  writeProjectFile: (...args: unknown[]) => mockWriteProjectFile(...args),
  syncProjectFootprint: (...args: unknown[]) => mockSyncProjectFootprint(...args),
  getProjectMemory: vi.fn().mockResolvedValue({ exists: false, path: '', bytes: 0, content: '' }),
  saveProjectMemory: vi.fn().mockResolvedValue({ status: 'ok', bytes: 0, content: '' }),
  listGatewayDirs: vi.fn().mockResolvedValue({ path: '/repo', parent: '/', dirs: [] }),
}));

const SAMPLE_PROJECT: GatewayProject = {
  id: 'proj_1',
  name: 'example-eay',
  root: '/Users/dev/example-eay',
  instructions: 'Always write clean TypeScript.',
  metadata: {
    defaults: {
      mode: 'vibe',
      model: 'cc/auto',
      executionMode: 'ask_writes',
    },
  },
};

const SAMPLE_TEAMS: GatewayTeam[] = [
  { id: 'team_1', name: 'Core Builders', lead: 'app-lead', members: ['app-builder'], project: 'proj_1' },
  { id: 'team_2', name: 'Research Squad', lead: 'researcher', members: ['writer'], project: null },
];

const SAMPLE_SESSIONS: WorkspaceSession[] = [
  {
    id: 'ws_1',
    title: 'Build landing page',
    mode: 'vibe',
    model: 'cc/auto',
    projectId: 'proj_1',
    teamId: null,
    skills: ['*'],
    mcpServers: [],
    reasoningEffort: 'medium',
    redactSecrets: true,
    maxContextChars: 120000,
    temperature: 0.7,
    messages: [],
    artifacts: [],
    activeArtifactId: null,
    createdAt: Date.now() - 60_000,
    updatedAt: Date.now() - 30_000,
  },
];

vi.mock('../../hooks/gateway/useGatewayConnection', () => {
  const conn = {
    config: { baseUrl: 'http://localhost:8787', adminToken: 'tok', virtualKey: '' },
    isConnected: true,
  };
  return {
    useGateway: () => conn,
    useOptionalGateway: () => conn,
  };
});

vi.mock('../../hooks/gateway/gatewayQueries', () => ({
  gwKey: (_cfg: unknown, resource: string) => ['gw', resource],
  useProjects: () => ({ data: [SAMPLE_PROJECT] }),
  useModels: () => ({
    data: [
      { id: 'cc/auto', owned_by: 'claude', enabled: true },
      { id: 'gpt-5', owned_by: 'openai', enabled: true },
    ],
  }),
  useCombos: () => ({
    data: { fast: ['gpt-5', 'cc/auto'] },
  }),
  useAgents: () => ({
    data: [{ name: 'reviewer', description: 'Code reviewer' }],
  }),
  useSkills: () => ({
    data: [
      { name: 'frontend-design', description: 'UI craft', prompt: '...', enabled: true },
      { name: 'code-review', description: 'PR audit', prompt: '...', enabled: true },
    ],
  }),
  useMcpServers: () => ({
    data: [{ name: 'github', transport: 'http', enabled: true }],
  }),
  useTeams: () => ({ data: SAMPLE_TEAMS }),
}));

function renderView(initialPath = '/projects/proj_1', overrides: Partial<React.ComponentProps<typeof ProjectDetailView>> = {}) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const props: React.ComponentProps<typeof ProjectDetailView> = {
    sessions: SAMPLE_SESSIONS,
    onBackToWorkspace: vi.fn(),
    onNewChatInProject: vi.fn(),
    onOpenLocalSession: vi.fn(),
    onOpenGatewaySession: vi.fn(),
    onToggleFiles: vi.fn(),
    onProjectDeleted: vi.fn(),
    ...overrides,
  };
  return {
    props,
    ...render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/projects/:projectId/:tab?" element={<ProjectDetailView {...props} />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    ),
  };
}

describe('projectDefaults helpers', () => {
  it('round-trips defaults inside metadata and builds session overrides', () => {
    const merged = mergeProjectDefaultsIntoMetadata(
      { customFlag: true },
      {
        mode: 'research',
        model: 'gpt-5',
        reasoningEffort: 'high',
        executionMode: 'read_only',
        webSearch: true,
        skillsMode: 'custom',
        skills: ['frontend-design'],
        mcpServers: ['github'],
      }
    );
    expect(merged.customFlag).toBe(true);

    const extracted = extractProjectDefaults({
      id: 'p1',
      name: 'Test',
      metadata: merged,
    });
    expect(extracted.mode).toBe('research');
    expect(extracted.model).toBe('gpt-5');
    expect(extracted.skills).toEqual(['frontend-design']);

    const { mode, overrides } = buildSessionOverridesFromProject({
      id: 'p1',
      name: 'Test',
      metadata: merged,
    });
    expect(mode).toBe('research');
    expect(overrides).toMatchObject({
      model: 'gpt-5',
      reasoningEffort: 'high',
      executionMode: 'read_only',
      webSearch: true,
      skills: ['frontend-design'],
      mcpServers: ['github'],
    });
  });
});

describe('ProjectDetailView', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetProjectDetail.mockResolvedValue({
      project: SAMPLE_PROJECT,
      teams: [SAMPLE_TEAMS[0]],
      keys: [],
      sessions: [],
    });
    mockGetProjectFootprint.mockResolvedValue({
      exists: true,
      path: '/Users/dev/example-eay/.eay',
      has_rules: true,
      rules_bytes: 128,
      sessions_count: 2,
      sessions: [],
      gitignore_configured: true,
    });
    mockGetProjectGitStatus.mockResolvedValue({
      isGit: true,
      branch: 'main',
      ahead: 0,
      behind: 0,
      changes: [],
    });
    mockGetProjectUsage.mockResolvedValue({
      totals: { requests: 12, tokens: 45_000, cached_tokens: 10_000, estimated_cost: 0.42 },
      models: [{ model: 'cc/auto', provider: 'claude', requests: 12, tokens: 45_000, cost: 0.42 }],
      agents: [],
      teams: [],
    });
    mockGetProjectFiles.mockResolvedValue({
      path: '.eay/rules.md',
      content: '# Local rules\nUse strict mode.',
    });
    mockUpdateProject.mockResolvedValue(SAMPLE_PROJECT);
    mockDeleteProject.mockResolvedValue(undefined);
    mockLinkTeamToProject.mockResolvedValue(undefined);
  });

  it('renders project overview with header, recent sessions, and triggers New Chat', async () => {
    const { props } = renderView();
    expect(screen.getByRole('heading', { name: 'example-eay' })).toBeTruthy();
    expect(screen.getByText('Build landing page')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: /New Chat/i })[0]);
    expect(props.onNewChatInProject).toHaveBeenCalledWith('proj_1');

    fireEvent.click(screen.getByText('Build landing page'));
    expect(props.onOpenLocalSession).toHaveBeenCalledWith('proj_1', 'ws_1');
  });

  it('edits and saves shared instructions on the Instructions tab', async () => {
    renderView('/projects/proj_1/instructions');

    const editor = screen.getByLabelText('Shared project instructions') as HTMLTextAreaElement;
    expect(editor.value).toBe('Always write clean TypeScript.');

    fireEvent.change(editor, { target: { value: 'Always run Vitest before shipping.' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Instructions/i }));

    await waitFor(() => {
      expect(mockUpdateProject).toHaveBeenCalledWith(
        expect.anything(),
        'proj_1',
        expect.objectContaining({
          instructions: 'Always run Vitest before shipping.',
        })
      );
    });
  });

  it('saves per-project defaults into metadata.defaults via custom model picker and dropdowns', async () => {
    renderView('/projects/proj_1/defaults');

    fireEvent.click(screen.getByRole('button', { name: 'Default model' }));
    fireEvent.click(await screen.findByRole('button', { name: /gpt-5/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Default reasoning effort' }));
    fireEvent.click(await screen.findByRole('option', { name: /High/i }));

    fireEvent.click(screen.getByRole('button', { name: /Save Defaults/i }));

    await waitFor(() => {
      expect(mockUpdateProject).toHaveBeenCalledWith(
        expect.anything(),
        'proj_1',
        expect.objectContaining({
          metadata: expect.objectContaining({
            defaults: expect.objectContaining({
              model: 'gpt-5',
              reasoningEffort: 'high',
              mode: 'vibe',
              executionMode: 'ask_writes',
            }),
          }),
        })
      );
    });
  });

  it('links and unlinks agent teams on the Teams & Access tab', async () => {
    renderView('/projects/proj_1/teams');

    expect(screen.getByText('Core Builders')).toBeTruthy();
    expect(screen.getByText('Research Squad')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Link$/i }));
    await waitFor(() => {
      expect(mockLinkTeamToProject).toHaveBeenCalledWith(expect.anything(), 'team_2', 'proj_1');
    });

    fireEvent.click(screen.getByRole('button', { name: /^Unlink$/i }));
    await waitFor(() => {
      expect(mockLinkTeamToProject).toHaveBeenCalledWith(expect.anything(), 'team_1', null);
    });
  });

  it('requires exact project name confirmation before deleting a project', async () => {
    const { props } = renderView('/projects/proj_1/settings');

    fireEvent.click(screen.getByRole('button', { name: /Delete Project/i }));
    const confirmBtn = screen.getByRole('button', { name: /Confirm Delete/i }) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Confirm project name to delete'), {
      target: { value: 'example-eay' },
    });
    expect(confirmBtn.disabled).toBe(false);

    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(mockDeleteProject).toHaveBeenCalledWith(expect.anything(), 'proj_1');
      expect(props.onProjectDeleted).toHaveBeenCalledWith('proj_1');
    });
  });
});
