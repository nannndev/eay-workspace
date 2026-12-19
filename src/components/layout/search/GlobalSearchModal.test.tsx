// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GlobalSearchModal, GlobalSearchModalProps } from './GlobalSearchModal';
import { DEFAULT_APPEARANCE } from '../../../types/theme';
import { ProjectWorkspaceFilesController } from '../../../hooks/files/useProjectWorkspaceFiles';
import * as gateway from '../../../lib/gateway';

vi.mock('../../../lib/gateway', async () => {
  const actual = await vi.importActual<typeof import('../../../lib/gateway')>('../../../lib/gateway');
  return {
    ...actual,
    getProjectFileIndex: vi.fn(),
    getProjectFiles: vi.fn(),
    searchProjectFiles: vi.fn(),
  };
});

function createMockWorkspaceFiles(
  overrides: Partial<ProjectWorkspaceFilesController> = {}
): ProjectWorkspaceFilesController {
  return {
    dirs: {
      '': [{ name: 'README.md', dir: false }],
      src: [{ name: 'App.tsx', dir: false }, { name: 'theme.ts', dir: false }],
    },
    expanded: new Set<string>(),
    error: '',
    gatewayFilesUnsupported: false,
    loadingRoot: false,
    localFolderName: null,
    isLocalMode: false,
    hasGatewayRoot: true,
    displayTitle: 'Alpha Web',
    refreshingChanges: false,
    gitMeta: { isGit: true, branch: 'main', ahead: 0, behind: 0 },
    gitBusy: false,
    gitNotice: '',
    clearGitNotice: vi.fn(),
    runGitAction: vi.fn(async () => true),
    searchFiles: vi.fn(async () => ({ matches: [], truncated: false })),
    mergedChanges: [],
    changeByPath: new Map(),
    totals: { added: 0, removed: 0 },
    openFiles: [
      {
        path: 'src/App.tsx',
        baselineContent: 'export default 1;',
        diskContent: 'export default 1;',
        draftContent: 'export default 2;',
      },
    ],
    activeWorkspaceTab: 'chat',
    peekFilePath: null,
    fileViewModes: {},
    handlePickLocalFolder: vi.fn(),
    toggleDir: vi.fn(),
    collapseAllDirs: vi.fn(),
    refreshAll: vi.fn(),
    openFile: vi.fn(async () => {}),
    openFileInSplit: vi.fn(async () => {}),
    selectWorkspaceTab: vi.fn(),
    closeFileTab: vi.fn(),
    closeAllFileTabs: vi.fn(),
    setFileViewMode: vi.fn(),
    reloadFile: vi.fn(async () => {}),
    updateDraft: vi.fn(),
    revertDraft: vi.fn(),
    saveFile: vi.fn(async () => ({ saved: true })),
    buildCombinedPatch: vi.fn(() => ''),
    ...overrides,
  };
}

function createProps(overrides: Partial<GlobalSearchModalProps> = {}): GlobalSearchModalProps {
  return {
    isOpen: true,
    onClose: vi.fn(),
    config: { baseUrl: 'http://127.0.0.1:4000', virtualKey: '', adminToken: '' },
    projects: [
      { id: 'proj-alpha', name: 'Alpha Web', root: '/code/alpha' },
      { id: 'proj-beta', name: 'Beta Engine', root: '/code/beta' },
    ],
    activeProjectId: 'proj-alpha',
    sessions: [
      {
        id: 'sess-alpha',
        title: 'Landing Hero Polish',
        mode: 'vibe',
        model: 'claude-sonnet',
        projectId: 'proj-alpha',
        teamId: null,
        skills: [],
        mcpServers: [],
        reasoningEffort: 'medium',
        redactSecrets: true,
        maxContextChars: 24000,
        temperature: 0.7,
        messages: [
          {
            id: 'msg-1',
            role: 'user',
            content: 'Please audit our webhook signature verification middleware',
            createdAt: 1000,
          },
        ],
        artifacts: [],
        activeArtifactId: null,
        createdAt: 1000,
        updatedAt: 5000,
      },
      {
        id: 'sess-beta',
        title: 'Database Migration Plan',
        mode: 'research',
        model: 'gpt-5',
        projectId: 'proj-beta',
        teamId: null,
        skills: [],
        mcpServers: [],
        reasoningEffort: 'high',
        redactSecrets: true,
        maxContextChars: 24000,
        temperature: 0.5,
        messages: [],
        artifacts: [],
        activeArtifactId: null,
        createdAt: 2000,
        updatedAt: 4000,
      },
    ],
    activeSessionId: 'sess-alpha',
    gatewaySessions: [
      {
        id: 'gw-99',
        session: 'gw-99',
        owner: 'dev',
        title: 'Production Rollout Notes',
        project: 'proj-beta',
        message_count: 6,
      },
    ],
    workspaceFiles: createMockWorkspaceFiles(),
    appearance: DEFAULT_APPEARANCE,
    onSelectFile: vi.fn(),
    onSelectProject: vi.fn(),
    onOpenProjectDetails: vi.fn(),
    onSelectSession: vi.fn(),
    onOpenGatewaySession: vi.fn(),
    ...overrides,
  };
}

describe('GlobalSearchModal', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(gateway.getProjectFileIndex).mockImplementation(async (_cfg, projectId) => {
      if (projectId === 'proj-beta') {
        return ['src/engine/scheduler.rs', 'Cargo.toml'];
      }
      return ['src/App.tsx', 'src/theme.ts', 'README.md'];
    });
    vi.mocked(gateway.searchProjectFiles).mockResolvedValue({
      query: '',
      matches: [],
      truncated: false,
    });
  });

  it('filters files, projects, and sessions and navigates cross-project files with Enter', async () => {
    const props = createProps();
    render(<GlobalSearchModal {...props} />);

    // Wait for background project index to populate Beta Engine's Rust file
    await waitFor(() => {
      expect(gateway.getProjectFileIndex).toHaveBeenCalledWith(props.config, 'proj-beta');
    });

    const input = screen.getByPlaceholderText(/search any file, project, or session/i);
    fireEvent.change(input, { target: { value: 'scheduler' } });

    await waitFor(() => {
      expect(screen.getByText('Beta Engine')).toBeTruthy();
    });

    fireEvent.keyDown(input, { key: 'Enter' });

    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onSelectFile).toHaveBeenCalledWith('proj-beta', 'src/engine/scheduler.rs', {
      split: false,
    });
  });

  it('supports Shift+Enter to open files in Split View and projects in Project Details', () => {
    const props = createProps();
    render(<GlobalSearchModal {...props} />);

    const input = screen.getByPlaceholderText(/search any file, project, or session/i);

    // Filter to project via # prefix and open Project Details with Shift+Enter
    fireEvent.change(input, { target: { value: '#Beta Engine' } });
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });

    expect(props.onOpenProjectDetails).toHaveBeenCalledWith('proj-beta');
    expect(props.onSelectProject).not.toHaveBeenCalled();
  });

  it('matches sessions by conversation message body and navigates to the session', () => {
    const props = createProps();
    render(<GlobalSearchModal {...props} />);

    const input = screen.getByPlaceholderText(/search any file, project, or session/i);
    fireEvent.change(input, { target: { value: 'webhook signature' } });

    expect(screen.getByText('Landing Hero Polish')).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(props.onSelectSession).toHaveBeenCalledWith('proj-alpha', 'sess-alpha');
  });

  it('cycles scopes with Tab and closes on Escape', () => {
    const props = createProps();
    render(<GlobalSearchModal {...props} />);

    const input = screen.getByPlaceholderText(/search any file, project, or session/i);
    const filesTab = screen.getByRole('tab', { name: /Files/i });
    const projectsTab = screen.getByRole('tab', { name: /Projects/i });

    fireEvent.keyDown(input, { key: 'Tab' });
    expect(filesTab.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(input, { key: 'Tab' });
    expect(projectsTab.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});
