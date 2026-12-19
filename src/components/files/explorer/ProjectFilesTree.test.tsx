// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ProjectFilesTree } from './ProjectFilesTree';
import type { ProjectWorkspaceFilesController } from '../../../hooks/files/useProjectWorkspaceFiles';

function createMockController(
  overrides: Partial<ProjectWorkspaceFilesController> = {}
): ProjectWorkspaceFilesController {
  const changeRecord = {
    path: 'src/components/App.tsx',
    status: 'M' as const,
    added: 4,
    removed: 1,
    source: 'git' as const,
  };

  return {
    dirs: {
      '': [
        { name: 'src', dir: true },
        { name: 'README.md', dir: false },
      ],
      src: [{ name: 'components', dir: true }],
      'src/components': [{ name: 'App.tsx', dir: false }],
    },
    expanded: new Set(['src', 'src/components']),
    error: '',
    gatewayFilesUnsupported: false,
    loadingRoot: false,
    localFolderName: 'demo-workspace',
    isLocalMode: true,
    hasGatewayRoot: false,
    displayTitle: 'demo-workspace',
    refreshingChanges: false,
    mergedChanges: [changeRecord],
    changeByPath: new Map([[changeRecord.path, changeRecord]]),
    totals: { added: 4, removed: 1 },
    gitMeta: { isGit: true, branch: 'main', ahead: 0, behind: 0 },
    gitBusy: false,
    gitNotice: '',
    clearGitNotice: vi.fn(),
    runGitAction: vi.fn().mockResolvedValue({ ok: true }),
    openFiles: [],
    activeWorkspaceTab: 'chat',
    peekFilePath: null,
    fileViewModes: {},
    handlePickLocalFolder: vi.fn(),
    toggleDir: vi.fn(),
    collapseAllDirs: vi.fn(),
    refreshAll: vi.fn(),
    openFile: vi.fn().mockResolvedValue(undefined),
    selectWorkspaceTab: vi.fn(),
    closeFileTab: vi.fn(),
    closeAllFileTabs: vi.fn(),
    setFileViewMode: vi.fn(),
    reloadFile: vi.fn().mockResolvedValue(undefined),
    updateDraft: vi.fn(),
    revertDraft: vi.fn(),
    saveFile: vi.fn().mockResolvedValue({ saved: true }),
    buildCombinedPatch: vi.fn().mockReturnValue(''),
    ...overrides,
  };
}

describe('ProjectFilesTree copy relative path actions', () => {
  const writeTextMock = vi.fn();

  beforeEach(() => {
    writeTextMock.mockReset();
    writeTextMock.mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('copies relative file path via the hover quick-action button', () => {
    const controller = createMockController();
    render(<ProjectFilesTree controller={controller} />);

    const copyBtn = screen.getByLabelText('Copy relative path for App.tsx');
    fireEvent.click(copyBtn);

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    expect(writeTextMock).toHaveBeenCalledWith('src/components/App.tsx');
    expect(copyBtn.getAttribute('title')).toBe('Copied relative path!');
    expect(controller.openFile).not.toHaveBeenCalled();
  });

  it('opens a context menu on right-click and copies the relative path', () => {
    const controller = createMockController();
    render(<ProjectFilesTree controller={controller} />);

    const fileRow = screen.getByTitle('src/components/App.tsx');
    fireEvent.contextMenu(fileRow, { clientX: 120, clientY: 160 });

    const menu = screen.getByRole('menu');
    expect(menu).toBeTruthy();

    const copyPathItem = screen.getByRole('menuitem', { name: 'Copy Relative Path' });
    fireEvent.click(copyPathItem);

    expect(writeTextMock).toHaveBeenCalledWith('src/components/App.tsx');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('supports right-click on folders and dismisses context menu on Escape', () => {
    const controller = createMockController();
    render(<ProjectFilesTree controller={controller} />);

    const folderRow = screen.getByTitle('src/components');
    fireEvent.contextMenu(folderRow, { clientX: 100, clientY: 120 });

    expect(screen.getByRole('menu')).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Copy Relative Path' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Open in Workspace Tab' })).toBeNull();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('copies relative file path from the Changes tab quick action', () => {
    const controller = createMockController();
    render(<ProjectFilesTree controller={controller} />);

    fireEvent.click(screen.getByRole('button', { name: /Changes/i }));

    const copyBtn = screen.getByLabelText('Copy relative path for App.tsx');
    fireEvent.click(copyBtn);

    expect(writeTextMock).toHaveBeenCalledWith('src/components/App.tsx');
    expect(controller.openFile).not.toHaveBeenCalled();
  });
});

describe('ProjectFilesTree quick-find search bar', () => {
  afterEach(() => {
    cleanup();
  });

  it('filters files by name in real-time and auto-expands collapsed parent folders', () => {
    const controller = createMockController({
      dirs: {
        '': [
          { name: 'src', dir: true },
          { name: 'README.md', dir: false },
        ],
        src: [{ name: 'components', dir: true }],
        'src/components': [
          { name: 'App.tsx', dir: false },
          { name: 'Sidebar.tsx', dir: false },
        ],
      },
      // Start with all folders collapsed
      expanded: new Set<string>(),
    });

    render(<ProjectFilesTree controller={controller} />);

    // Before searching, nested App.tsx is hidden inside collapsed folders
    expect(screen.queryByTitle('src/components/App.tsx')).toBeNull();
    expect(screen.getByTitle('README.md')).toBeTruthy();

    const searchBox = screen.getByRole('searchbox', { name: 'Quick-find files and folders' });
    fireEvent.change(searchBox, { target: { value: 'app' } });

    // Ancestor folders auto-expand to reveal matching file; unrelated items are hidden
    expect(screen.getByTitle('src')).toBeTruthy();
    expect(screen.getByTitle('src/components')).toBeTruthy();
    expect(screen.getByTitle('src/components/App.tsx')).toBeTruthy();
    expect(screen.queryByTitle('src/components/Sidebar.tsx')).toBeNull();
    expect(screen.queryByTitle('README.md')).toBeNull();
    expect(screen.getByTitle('1 matching items')).toBeTruthy();
  });

  it('opens the first matched file on Enter and clears query on Escape', () => {
    const controller = createMockController();
    render(<ProjectFilesTree controller={controller} />);

    const searchBox = screen.getByRole('searchbox', { name: 'Quick-find files and folders' });
    fireEvent.change(searchBox, { target: { value: 'app' } });
    fireEvent.keyDown(searchBox, { key: 'Enter' });

    expect(controller.openFile).toHaveBeenCalledWith('src/components/App.tsx', {
      preferDiff: false,
      activateTab: true,
    });

    fireEvent.keyDown(searchBox, { key: 'Escape' });
    expect((searchBox as HTMLInputElement).value).toBe('');
    expect(screen.getByTitle('README.md')).toBeTruthy();
  });

  it('renders an empty state with Clear button when no files or folders match', () => {
    const controller = createMockController();
    render(<ProjectFilesTree controller={controller} />);

    const searchBox = screen.getByRole('searchbox', { name: 'Quick-find files and folders' });
    fireEvent.change(searchBox, { target: { value: 'does-not-exist' } });

    expect(screen.getByText('No matching files or folders')).toBeTruthy();
    expect(screen.getByTitle('0 matching items')).toBeTruthy();

    fireEvent.click(screen.getByText('Clear quick-find'));
    expect(screen.getByTitle('README.md')).toBeTruthy();
  });
});

describe('ProjectFilesTree git status indicators', () => {
  afterEach(() => {
    cleanup();
  });

  it('displays color-coded indicators for added, modified, deleted, renamed, and untracked files', () => {
    const changes = [
      { path: 'src/added.ts', status: 'A' as const, added: 18, removed: 0, source: 'git' as const },
      { path: 'src/modified.ts', status: 'M' as const, added: 4, removed: 2, source: 'git' as const },
      { path: 'src/deleted.ts', status: 'D' as const, added: 0, removed: 12, source: 'git' as const },
      { path: 'src/renamed.ts', status: 'R' as const, source: 'git' as const },
      { path: 'src/untracked.ts', status: 'U' as const, source: 'git' as const },
    ];

    const controller = createMockController({
      dirs: {
        '': [{ name: 'src', dir: true }],
        // Note: deleted.ts is intentionally absent from disk listing to verify git injection
        src: [
          { name: 'added.ts', dir: false },
          { name: 'modified.ts', dir: false },
          { name: 'renamed.ts', dir: false },
          { name: 'untracked.ts', dir: false },
        ],
      },
      expanded: new Set(['src']),
      mergedChanges: changes,
      changeByPath: new Map(changes.map((c) => [c.path, c])),
    });

    render(<ProjectFilesTree controller={controller} />);

    const addedBadge = screen.getByLabelText('Git status: Added');
    expect(addedBadge.getAttribute('data-git-status')).toBe('A');
    expect(addedBadge.className).toContain('text-emerald-');

    const modifiedBadge = screen.getByLabelText('Git status: Modified');
    expect(modifiedBadge.getAttribute('data-git-status')).toBe('M');
    expect(modifiedBadge.className).toContain('text-amber-');

    const deletedBadge = screen.getByLabelText('Git status: Deleted');
    expect(deletedBadge.getAttribute('data-git-status')).toBe('D');
    expect(deletedBadge.className).toContain('text-red-');

    const renamedBadge = screen.getByLabelText('Git status: Renamed');
    expect(renamedBadge.getAttribute('data-git-status')).toBe('R');
    expect(renamedBadge.className).toContain('text-sky-');

    const untrackedBadge = screen.getByLabelText('Git status: Untracked');
    expect(untrackedBadge.getAttribute('data-git-status')).toBe('U');
    expect(untrackedBadge.className).toContain('text-emerald-');

    // Clicking a deleted file opens it in diff view
    const deletedName = screen.getByText('deleted.ts');
    expect(deletedName.className).toContain('line-through');
    fireEvent.click(deletedName);
    expect(controller.openFile).toHaveBeenCalledWith('src/deleted.ts', {
      preferDiff: true,
      activateTab: true,
    });
  });

  it('propagates git status dots up to parent folders', () => {
    const changes = [
      { path: 'src/components/App.tsx', status: 'M' as const, added: 3, removed: 1, source: 'git' as const },
      { path: 'src/components/NewButton.tsx', status: 'A' as const, added: 20, removed: 0, source: 'git' as const },
    ];

    const controller = createMockController({
      dirs: {
        '': [{ name: 'src', dir: true }],
        src: [{ name: 'components', dir: true }],
        'src/components': [
          { name: 'App.tsx', dir: false },
          { name: 'NewButton.tsx', dir: false },
        ],
      },
      expanded: new Set<string>(),
      mergedChanges: changes,
      changeByPath: new Map(changes.map((c) => [c.path, c])),
    });

    render(<ProjectFilesTree controller={controller} />);

    // Collapsed root folder 'src' shows propagated folder git status dot (Modified takes priority over Added)
    const folderDot = screen.getByLabelText('Folder contains 2 changes (Modified)');
    expect(folderDot.getAttribute('data-git-folder-status')).toBe('M');
    expect(folderDot.className).toContain('bg-amber-');
  });
});

describe('ProjectFilesTree zero-redundancy preview & split actions', () => {
  afterEach(() => {
    cleanup();
  });

  it('auto-hides FilePreviewDock when the peeked file is already active in a workspace tab or split pane', () => {
    const sampleFile = {
      path: 'src/components/App.tsx',
      baselineContent: 'export const App = () => null;',
      diskContent: 'export const App = () => null;',
      draftContent: 'export const App = () => null;',
    };

    const dismissPeek = vi.fn();

    // Case 1: Active in main workspace tab -> mini preview stays hidden
    const { rerender } = render(
      <ProjectFilesTree
        controller={createMockController({
          openFiles: [sampleFile],
          activeWorkspaceTab: 'src/components/App.tsx',
          peekFilePath: 'src/components/App.tsx',
          dismissPeek,
        })}
      />
    );
    expect(screen.queryByLabelText('Open in full editor')).toBeNull();

    // Case 2: Docked in split pane beside Chat -> mini preview stays hidden
    rerender(
      <ProjectFilesTree
        controller={createMockController({
          openFiles: [sampleFile],
          activeWorkspaceTab: 'chat',
          splitFilePath: 'src/components/App.tsx',
          peekFilePath: 'src/components/App.tsx',
          dismissPeek,
        })}
      />
    );
    expect(screen.queryByLabelText('Open in full editor')).toBeNull();

    // Case 3: Explicitly peeked while viewing Chat -> mini preview renders & can be dismissed
    rerender(
      <ProjectFilesTree
        controller={createMockController({
          openFiles: [sampleFile],
          activeWorkspaceTab: 'chat',
          splitFilePath: null,
          peekFilePath: 'src/components/App.tsx',
          dismissPeek,
        })}
      />
    );
    expect(screen.getByLabelText('Open in full editor')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close quick peek'));
    expect(dismissPeek).toHaveBeenCalledTimes(1);
  });

  it('offers Open Beside Chat in the file context menu when split handler is provided', () => {
    const openFileInSplit = vi.fn().mockResolvedValue(undefined);
    const controller = createMockController({ openFileInSplit });
    render(<ProjectFilesTree controller={controller} />);

    const fileRow = screen.getByTitle('src/components/App.tsx');
    fireEvent.contextMenu(fileRow, { clientX: 120, clientY: 160 });

    const splitItem = screen.getByRole('menuitem', { name: 'Open Beside Chat' });
    fireEvent.click(splitItem);

    expect(openFileInSplit).toHaveBeenCalledWith('src/components/App.tsx');
  });
});

describe('ProjectFilesTree hover quick-look preview', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it('shows a floating preview after hovering a file for a short duration without opening a tab', async () => {
    const readFilePreview = vi.fn().mockResolvedValue({
      path: 'src/components/App.tsx',
      content: 'export function App() {\n  return <div>Hello Quick Look</div>;\n}',
      size: 62,
    });
    const controller = createMockController({ readFilePreview });
    render(<ProjectFilesTree controller={controller} />);

    const fileRow = screen.getByTitle('src/components/App.tsx');
    fireEvent.mouseEnter(fileRow);

    // Should not open immediately before the hover dwell completes
    expect(readFilePreview).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'Quick look preview for App.tsx' })).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(readFilePreview).toHaveBeenCalledWith('src/components/App.tsx');
    expect(controller.openFile).not.toHaveBeenCalled();

    const dialog = screen.getByRole('dialog', { name: 'Quick look preview for App.tsx' });
    expect(dialog.getAttribute('data-quick-look-path')).toBe('src/components/App.tsx');
    expect(dialog.textContent).toContain('Hello Quick Look');
  });

  it('cancels Quick-Look if the pointer leaves the file row before the dwell duration', async () => {
    const readFilePreview = vi.fn().mockResolvedValue({
      path: 'README.md',
      content: '# Demo Workspace',
      size: 16,
    });
    const controller = createMockController({ readFilePreview });
    render(<ProjectFilesTree controller={controller} />);

    const fileRow = screen.getByTitle('README.md');
    fireEvent.mouseEnter(fileRow);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    fireEvent.mouseLeave(fileRow);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(readFilePreview).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: /Quick look preview/ })).toBeNull();
  });

  it('never triggers Quick-Look when hovering over folders', async () => {
    const readFilePreview = vi.fn().mockResolvedValue({
      path: 'src',
      content: '',
    });
    const controller = createMockController({ readFilePreview });
    render(<ProjectFilesTree controller={controller} />);

    const folderRow = screen.getByTitle('src/components');
    fireEvent.mouseEnter(folderRow);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
    });

    expect(readFilePreview).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: /Quick look preview/ })).toBeNull();
  });

  it('keeps Quick-Look open when hovering into the popover, opens file on action click, and dismisses on Escape', async () => {
    const readFilePreview = vi.fn().mockResolvedValue({
      path: 'src/components/App.tsx',
      content: 'export const answer = 42;',
      size: 25,
    });
    const controller = createMockController({ readFilePreview });
    render(<ProjectFilesTree controller={controller} />);

    const fileRow = screen.getByTitle('src/components/App.tsx');
    fireEvent.mouseEnter(fileRow);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    const dialog = screen.getByRole('dialog', { name: 'Quick look preview for App.tsx' });

    // Moving pointer from file row into popover should keep it open past close delay
    fireEvent.mouseLeave(fileRow);
    fireEvent.mouseEnter(dialog);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(screen.getByRole('dialog', { name: 'Quick look preview for App.tsx' })).toBeTruthy();

    // Pressing Escape dismisses Quick-Look
    fireEvent.keyDown(window, { key: 'Escape' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(screen.queryByRole('dialog', { name: 'Quick look preview for App.tsx' })).toBeNull();

    // Re-open via hover and click "Open in Workspace Tab"
    fireEvent.mouseEnter(fileRow);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    const openBtn = screen.getByRole('button', { name: 'Open App.tsx in Workspace Tab' });
    fireEvent.click(openBtn);

    expect(controller.openFile).toHaveBeenCalledWith('src/components/App.tsx', {
      preferDiff: false,
      activateTab: true,
    });
  });
});

describe('ProjectFilesTree extension color accents', () => {
  afterEach(() => {
    cleanup();
  });

  it('applies subtle color-coded border accents and icon tinting per file extension', () => {
    const controller = createMockController({
      dirs: {
        '': [
          { name: 'src', dir: true },
          { name: 'index.ts', dir: false },
          { name: 'App.tsx', dir: false },
          { name: 'main.rs', dir: false },
          { name: 'NOTES', dir: false },
        ],
      },
      expanded: new Set(),
    });

    render(<ProjectFilesTree controller={controller} />);

    const folderRow = screen.getByTitle('src');
    const tsRow = screen.getByTitle('index.ts');
    const tsxRow = screen.getByTitle('App.tsx');
    const rsRow = screen.getByTitle('main.rs');
    const unknownRow = screen.getByTitle('NOTES');

    expect(folderRow.getAttribute('data-ext-accent')).toBeNull();
    expect(tsRow.getAttribute('data-ext-accent')).toBe('green');
    expect(tsRow.className).toContain('border-l-emerald-500');
    expect(tsxRow.getAttribute('data-ext-accent')).toBe('blue');
    expect(tsxRow.className).toContain('border-l-blue-500');
    expect(rsRow.getAttribute('data-ext-accent')).toBe('orange');
    expect(rsRow.className).toContain('border-l-orange-500');
    expect(unknownRow.getAttribute('data-ext-accent')).toBe('neutral');
    expect(unknownRow.className).toContain('border-l-transparent');
  });
});




