// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ProjectCortexView } from './ProjectCortexView';
import type { GatewayConfig, GatewayProject } from '../../types/gateway';

const mockGetProjectMemory = vi.fn();
const mockSaveProjectMemory = vi.fn();
const mockToast = vi.fn();

vi.mock('../../lib/gateway', () => ({
  getProjectMemory: (...args: unknown[]) => mockGetProjectMemory(...args),
  saveProjectMemory: (...args: unknown[]) => mockSaveProjectMemory(...args),
}));

vi.mock('../../hooks/tasks/useProjectTasks', () => ({
  useProjectTasks: () => ({
    tasks: [
      {
        id: 't1',
        project_id: 'proj_1',
        key: 'PRJ-1',
        title: 'Wire Cortex UI',
        description: 'Build constellation canvas',
        status: 'in_progress',
        priority: 'high',
        labels: ['cortex'],
        blocked_by: [],
        blocks: [],
        is_blocked: false,
        checklist: [],
        created_at: 100,
        updated_at: 200,
      },
    ],
    loading: false,
  }),
}));

vi.mock('../ui/ToastProvider', () => ({
  useToast: () => ({ toast: mockToast }),
}));

const config: GatewayConfig = {
  baseUrl: 'http://localhost:8787',
  adminToken: 'test-token',
  virtualKey: 'vk-test',
};

function makeProject(overrides: Partial<GatewayProject> = {}): GatewayProject {
  return {
    id: 'proj_1',
    name: 'Nova Platform',
    root: '/workspace/nova',
    instructions: 'Follow strict modularity.',
    metadata: {},
    ...overrides,
  };
}

describe('ProjectCortexView', () => {
  beforeEach(() => {
    mockGetProjectMemory.mockResolvedValue({ path: '.eay/memory.md', content: '', exists: false });
    mockSaveProjectMemory.mockResolvedValue({ ok: true });
    mockToast.mockReset();

    // Provide deterministic dimensions for D3 ResizeObserver / getBoundingClientRect
    class MockResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders HUD layout lenses, constellation canvas, and seeds starter memories', async () => {
    const onSaveProjectMetadata = vi.fn().mockResolvedValue(undefined);

    render(
      <ProjectCortexView
        config={config}
        project={makeProject()}
        localSessions={[]}
        onSaveProjectMetadata={onSaveProjectMetadata}
        onFootprintChanged={vi.fn()}
        onOpenLocalSession={vi.fn()}
        onSelectTab={vi.fn()}
      />
    );

    expect(screen.getByRole('tab', { name: /Constellation/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Orbits/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Clusters/i })).toBeTruthy();

    // Switch layout lens
    fireEvent.click(screen.getByRole('tab', { name: /Orbits/i }));
    expect(screen.getByRole('tab', { name: /Orbits/i }).getAttribute('aria-selected')).toBe('true');

    // Seed starter architecture memories when none exist
    const seedBtn = screen.getByRole('button', { name: /Seed starter architecture memories/i });
    fireEvent.click(seedBtn);

    await waitFor(() => {
      expect(onSaveProjectMetadata).toHaveBeenCalledTimes(1);
    });
    const savedMeta = onSaveProjectMetadata.mock.calls[0][0] as {
      cortex: { memories: unknown[] };
    };
    expect(savedMeta.cortex.memories).toHaveLength(4);
  });

  it('opens Add Memory modal, captures a memory, and opens inspector for it', async () => {
    const onSaveProjectMetadata = vi.fn().mockResolvedValue(undefined);

    render(
      <ProjectCortexView
        config={config}
        project={makeProject()}
        localSessions={[]}
        onSaveProjectMetadata={onSaveProjectMetadata}
        onFootprintChanged={vi.fn()}
        onOpenLocalSession={vi.fn()}
        onSelectTab={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Add Memory/i }));
    expect(screen.getByText('Capture Cortex Memory')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(/Memory title/i), {
      target: { value: 'Use Drizzle ORM' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Details, rationale/i), {
      target: { value: 'All SQL queries must go through Drizzle schema.' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tags separated by comma/i), {
      target: { value: 'database, orm' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Save Memory/i }));

    await waitFor(() => {
      expect(onSaveProjectMetadata).toHaveBeenCalledTimes(1);
    });

    // Newly captured memory should immediately open in the Inspector drawer
    expect(screen.getByLabelText('Cortex node inspector')).toBeTruthy();
    expect((screen.getByLabelText('Memory title') as HTMLInputElement).value).toBe(
      'Use Drizzle ORM'
    );
  });

  it('syncs curated Cortex memories to .eay/memory.md when Sync .eay is clicked', async () => {
    const onFootprintChanged = vi.fn();
    const projectWithMem = makeProject({
      metadata: {
        cortex: {
          memories: [
            {
              id: 'mem_1',
              kind: 'decision',
              title: 'Event-Driven Workers',
              content: 'Background indexing runs asynchronously.',
              tags: ['workers'],
              pinned: true,
              strength: 1,
              linkedIds: [],
              updatedAt: Date.now(),
            },
          ],
          pinnedNodeIds: [],
          mutedNodeIds: [],
          customLinks: [],
        },
      },
    });

    render(
      <ProjectCortexView
        config={config}
        project={projectWithMem}
        localSessions={[]}
        onSaveProjectMetadata={vi.fn().mockResolvedValue(undefined)}
        onFootprintChanged={onFootprintChanged}
        onOpenLocalSession={vi.fn()}
        onSelectTab={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(mockGetProjectMemory).toHaveBeenCalledWith(config, 'proj_1');
    });

    fireEvent.click(screen.getByRole('button', { name: /Sync \.eay/i }));

    await waitFor(() => {
      expect(mockSaveProjectMemory).toHaveBeenCalledTimes(1);
    });
    const [, calledProjId, compiledMd] = mockSaveProjectMemory.mock.calls[0];
    expect(calledProjId).toBe('proj_1');
    expect(compiledMd).toContain('## Event-Driven Workers [decision] [pinned]');
    expect(onFootprintChanged).toHaveBeenCalledTimes(1);
  });
});
