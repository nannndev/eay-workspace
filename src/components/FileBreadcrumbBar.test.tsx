// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FileBreadcrumbBar } from './FileBreadcrumbBar';
import type { ProjectFileEntry } from '../lib/gatewayClient';

const SAMPLE_DIRS: Record<string, ProjectFileEntry[]> = {
  '': [
    { name: 'src', dir: true },
    { name: 'package.json', dir: false },
  ],
  src: [
    { name: 'components', dir: true },
    { name: 'hooks', dir: true },
    { name: 'App.tsx', dir: false },
  ],
  'src/components': [
    { name: 'FileEditorView.tsx', dir: false },
    { name: 'ProjectFilesTree.tsx', dir: false },
  ],
  'src/hooks': [{ name: 'useProjectWorkspaceFiles.ts', dir: false }],
};

describe('FileBreadcrumbBar', () => {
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

  it('renders project root, directory segments, and current file with aria-current', () => {
    render(
      <FileBreadcrumbBar
        filePath="src/components/FileEditorView.tsx"
        projectName="eay-workspace"
        dirs={SAMPLE_DIRS}
        isDirty
      />
    );

    const nav = screen.getByRole('navigation', { name: 'File path breadcrumb' });
    expect(nav).toBeTruthy();

    expect(screen.getByRole('button', { name: 'eay-workspace' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'src' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'components' })).toBeTruthy();

    const currentFileBtn = screen.getByRole('button', { name: /FileEditorView\.tsx/ });
    expect(currentFileBtn.getAttribute('aria-current')).toBe('page');
    expect(screen.getByText(/Unsaved/)).toBeTruthy();
  });

  it('opens a directory dropdown, drills into subfolders, and selects files', () => {
    const onSelectFile = vi.fn();
    const onEnsureDirLoaded = vi.fn();

    render(
      <FileBreadcrumbBar
        filePath="src/components/FileEditorView.tsx"
        projectName="eay-workspace"
        dirs={SAMPLE_DIRS}
        onSelectFile={onSelectFile}
        onEnsureDirLoaded={onEnsureDirLoaded}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'src' }));

    expect(onEnsureDirLoaded).toHaveBeenCalledWith('src');
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'components' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'hooks' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'App.tsx' })).toBeTruthy();

    // Drill into src/hooks
    fireEvent.click(screen.getByRole('menuitem', { name: 'hooks' }));
    expect(onEnsureDirLoaded).toHaveBeenCalledWith('src/hooks');
    const hookFile = screen.getByRole('menuitem', { name: 'useProjectWorkspaceFiles.ts' });
    fireEvent.click(hookFile);

    expect(onSelectFile).toHaveBeenCalledWith('src/hooks/useProjectWorkspaceFiles.ts', false);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('allows switching between sibling files when clicking the current file segment', () => {
    const onSelectFile = vi.fn();

    render(
      <FileBreadcrumbBar
        filePath="src/components/FileEditorView.tsx"
        projectName="eay-workspace"
        dirs={SAMPLE_DIRS}
        onSelectFile={onSelectFile}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /FileEditorView\.tsx/ }));
    expect(screen.getByRole('menu')).toBeTruthy();

    fireEvent.click(screen.getByRole('menuitem', { name: 'ProjectFilesTree.tsx' }));
    expect(onSelectFile).toHaveBeenCalledWith('src/components/ProjectFilesTree.tsx', false);
  });

  it('copies the relative file path and dismisses open dropdowns on Escape', () => {
    render(
      <FileBreadcrumbBar
        filePath="src/components/FileEditorView.tsx"
        projectName="eay-workspace"
        dirs={SAMPLE_DIRS}
        onSelectFile={vi.fn()}
      />
    );

    const copyBtn = screen.getByLabelText('Copy relative file path');
    fireEvent.click(copyBtn);
    expect(writeTextMock).toHaveBeenCalledWith('src/components/FileEditorView.tsx');
    expect(screen.getByText('Copied')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'components' }));
    expect(screen.getByRole('menu')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
