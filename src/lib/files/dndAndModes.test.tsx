// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  getParentDirPath,
  reorderByPath,
  resolveTreeDropDestination,
} from './dndTypes';
import { ProjectFilesTree } from '../../components/files/ProjectFilesTree';
import { WorkspaceTabBar } from '../../components/workspace/WorkspaceTabBar';
import { ComposerToolsPopover } from '../../components/workspace/ComposerToolsPopover';
import { getNextExecutionMode } from '../workspace/executionModes';
import type { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import type { OpenEditorFile } from './fileIcons';

afterEach(() => {
  cleanup();
});

function makeController(
  overrides: Partial<ProjectWorkspaceFilesController> = {}
): ProjectWorkspaceFilesController {
  return {
    dirs: {
      '': [
        { name: 'src', dir: true },
        { name: 'README.md', dir: false },
      ],
      src: [
        { name: 'components', dir: true },
        { name: 'App.tsx', dir: false },
      ],
      'src/components': [],
    },
    expanded: new Set(['src']),
    error: '',
    gatewayFilesUnsupported: false,
    loadingRoot: false,
    localFolderName: null,
    isLocalMode: false,
    hasGatewayRoot: true,
    displayTitle: 'demo',
    refreshingChanges: false,
    gitMeta: { isGit: true, branch: 'main', ahead: 0, behind: 0 },
    gitBusy: false,
    gitNotice: '',
    clearGitNotice: vi.fn(),
    runGitAction: vi.fn().mockResolvedValue(true),
    renameEntry: vi.fn().mockResolvedValue(true),
    mergedChanges: [],
    changeByPath: new Map(),
    totals: { added: 0, removed: 0 },
    openFiles: [],
    activeWorkspaceTab: 'chat',
    splitFilePath: null,
    peekFilePath: null,
    fileViewModes: {},
    handlePickLocalFolder: vi.fn(),
    toggleDir: vi.fn(),
    expandDir: vi.fn(),
    collapseAllDirs: vi.fn(),
    refreshAll: vi.fn(),
    openFile: vi.fn().mockResolvedValue(undefined),
    selectWorkspaceTab: vi.fn(),
    closeFileTab: vi.fn(),
    closeAllFileTabs: vi.fn(),
    reorderFileTabs: vi.fn(),
    setFileViewMode: vi.fn(),
    reloadFile: vi.fn().mockResolvedValue(undefined),
    updateDraft: vi.fn(),
    revertDraft: vi.fn(),
    saveFile: vi.fn().mockResolvedValue({ saved: true }),
    buildCombinedPatch: () => '',
    ...overrides,
  };
}

describe('dndTypes pure helpers', () => {
  it('resolves valid tree moves and rejects self/descendant/no-op moves', () => {
    expect(getParentDirPath('src/App.tsx')).toBe('src');
    expect(getParentDirPath('README.md')).toBe('');

    expect(resolveTreeDropDestination('src/App.tsx', false, 'src/components')).toBe(
      'src/components/App.tsx'
    );
    expect(resolveTreeDropDestination('src/App.tsx', false, '')).toBe('App.tsx');
    // Already in `src`
    expect(resolveTreeDropDestination('src/App.tsx', false, 'src')).toBeNull();
    // Moving folder into itself or its own descendant is forbidden
    expect(resolveTreeDropDestination('src', true, 'src')).toBeNull();
    expect(resolveTreeDropDestination('src', true, 'src/components')).toBeNull();
  });

  it('reorders tabs cleanly before or after target path', () => {
    const tabs = [{ path: 'a.ts' }, { path: 'b.ts' }, { path: 'c.ts' }];
    expect(reorderByPath(tabs, 'c.ts', 'a.ts', 'before').map((t) => t.path)).toEqual([
      'c.ts',
      'a.ts',
      'b.ts',
    ]);
    expect(reorderByPath(tabs, 'a.ts', 'b.ts', 'after').map((t) => t.path)).toEqual([
      'b.ts',
      'a.ts',
      'c.ts',
    ]);
    expect(reorderByPath(tabs, 'b.ts', 'b.ts', 'before')).toBe(tabs);
  });
});

describe('ProjectFilesTree react-dnd drag and drop', () => {
  it('moves a file into a target folder via drag and drop', () => {
    const renameEntry = vi.fn().mockResolvedValue(true);
    const controller = makeController({ renameEntry });

    const { container } = render(<ProjectFilesTree controller={controller} />);

    const sourceRow = container.querySelector('[data-tree-path="src/App.tsx"]')!;
    const targetFolder = container.querySelector('[data-tree-path="src/components"]')!;
    expect(sourceRow).toBeTruthy();
    expect(targetFolder).toBeTruthy();

    fireEvent.dragStart(sourceRow);
    fireEvent.dragEnter(targetFolder);
    fireEvent.dragOver(targetFolder);
    fireEvent.drop(targetFolder);
    fireEvent.dragEnd(sourceRow);

    expect(renameEntry).toHaveBeenCalledWith('src/App.tsx', 'src/components/App.tsx');
  });
});

describe('WorkspaceTabBar direct tab drag-drop reorder', () => {
  it('calls reorderFileTabs when dragging one tab onto another', () => {
    const reorderFileTabs = vi.fn();
    const files: OpenEditorFile[] = [
      { path: 'a.ts', baselineContent: '', diskContent: '', draftContent: '', isBinary: false },
      { path: 'b.ts', baselineContent: '', diskContent: '', draftContent: '', isBinary: false },
      { path: 'c.ts', baselineContent: '', diskContent: '', draftContent: '', isBinary: false },
    ];
    const controller = makeController({
      openFiles: files,
      activeWorkspaceTab: 'a.ts',
      reorderFileTabs,
    });

    const { container } = render(
      <WorkspaceTabBar
        sessionTitle="Chat"
        isStreaming={false}
        workspaceFiles={controller}
        activeFileTab={files[0]}
      />
    );

    const tabC = container.querySelector('[data-tab-path="c.ts"]')!;
    const tabA = container.querySelector('[data-tab-path="a.ts"]')!;
    expect(tabC).toBeTruthy();
    expect(tabA).toBeTruthy();

    fireEvent.dragStart(tabC);
    fireEvent.dragEnter(tabA);
    fireEvent.dragOver(tabA);
    fireEvent.drop(tabA);
    fireEvent.dragEnd(tabC);

    expect(reorderFileTabs).toHaveBeenCalledWith('c.ts', 'a.ts', expect.stringMatching(/before|after/));
  });
});

describe('Mode selection icons & cycling', () => {
  it('renders execution modes with icons and cycles cleanly with Shift+Tab helper', () => {
    expect(getNextExecutionMode('manual')).toBe('ask_writes');
    expect(getNextExecutionMode('ask_writes')).toBe('read_only');
    expect(getNextExecutionMode('read_only')).toBe('full_auto');
    expect(getNextExecutionMode('full_auto')).toBe('manual');

    const onChangeExecutionMode = vi.fn();
    const { container } = render(
      <ComposerToolsPopover
        isOpen={true}
        barMode="clean"
        reasoningEffort="medium"
        executionMode="full_auto"
        battleHref="http://localhost:3001"
        onToggle={vi.fn()}
        onClose={vi.fn()}
        onChangeBarMode={vi.fn()}
        onChangeReasoning={vi.fn()}
        onChangeExecutionMode={onChangeExecutionMode}
        onOpenPromptLibrary={vi.fn()}
        onOpenMedia={vi.fn()}
        onOpenInspector={vi.fn()}
      />
    );

    expect(screen.getByText('Modes')).toBeTruthy();
    expect(screen.getByText('Manual')).toBeTruthy();
    expect(screen.getByText('Ask on Writes')).toBeTruthy();
    expect(screen.getByText('Read-Only')).toBeTruthy();
    expect(screen.getByText('Full Auto')).toBeTruthy();
    expect(screen.getByText('Chat Only')).toBeTruthy();
    // Each mode button renders a Lucide SVG icon
    expect(container.querySelectorAll('button svg').length).toBeGreaterThanOrEqual(5);

    fireEvent.click(screen.getByText('Read-Only'));
    expect(onChangeExecutionMode).toHaveBeenCalledWith('read_only');
  });
});
