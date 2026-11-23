// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MarkdownPreview, isSupportedMarkdownFile } from './MarkdownPreview';
import { FileEditorView } from './FileEditorView';
import { OpenEditorFile } from '../../lib/files/fileIcons';

afterEach(cleanup);

const SAMPLE_GFM = `# Architecture Guide

## Overview

Supports ~~deprecated~~ **GitHub-Flavored Markdown** with tables and checklists:

- [x] Workspace file tabs
- [ ] Cloud sync

| Module | Status |
| --- | --- |
| Gateway | Active |
| Canvas | Ready |

\`\`\`ts
// Syntax highlighted TypeScript block
export function greet(name: string): string {
  return "hello " + name;
}
\`\`\`
`;

describe('MarkdownPreview helpers', () => {
  it('detects Markdown extensions and MIME types', () => {
    expect(isSupportedMarkdownFile('README.md')).toBe(true);
    expect(isSupportedMarkdownFile('docs/guide.markdown')).toBe(true);
    expect(isSupportedMarkdownFile('blog/post.mdx')).toBe(true);
    expect(isSupportedMarkdownFile('note', 'text/markdown; charset=utf-8')).toBe(true);
    expect(isSupportedMarkdownFile('src/App.tsx')).toBe(false);
    expect(isSupportedMarkdownFile('data.csv')).toBe(false);
  });
});

describe('MarkdownPreview component', () => {
  it('renders GitHub-flavored markdown headings, strikethrough, tables, and task lists', () => {
    render(<MarkdownPreview path="docs/README.md" content={SAMPLE_GFM} />);

    expect(screen.getByTestId('markdown-preview')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Architecture Guide' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Overview' })).toBeTruthy();

    // Strikethrough
    const delEl = screen.getByText('deprecated');
    expect(delEl.tagName.toLowerCase()).toBe('del');

    // GFM Table
    const table = screen.getByRole('table');
    expect(within(table).getByText('Module')).toBeTruthy();
    expect(within(table).getByText('Gateway')).toBeTruthy();
    expect(within(table).getByText('Ready')).toBeTruthy();

    // GFM Task list checkboxes
    const checkboxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(checkboxes).toHaveLength(2);
    expect(checkboxes[0].checked).toBe(true);
    expect(checkboxes[1].checked).toBe(false);
  });

  it('renders syntax-highlighted fenced code blocks with language badge and tokens', () => {
    render(<MarkdownPreview path="docs/README.md" content={SAMPLE_GFM} />);

    const codeBlock = screen.getByTestId('md-code-block');
    expect(codeBlock.getAttribute('data-language')).toBe('typescript');
    expect(within(codeBlock).getByText('TypeScript')).toBeTruthy();

    // Verify syntax token styling spans are rendered for keywords/strings/comments
    const html = codeBlock.innerHTML;
    expect(html).toContain('--syn-keyword');
    expect(html).toContain('--syn-string');
    expect(html).toContain('--syn-comment');
  });

  it('toggles the document outline panel when headings exist', () => {
    render(<MarkdownPreview path="docs/README.md" content={SAMPLE_GFM} />);

    const outlineBtn = screen.getByRole('button', { name: /Outline \(2\)/i });
    fireEvent.click(outlineBtn);

    const nav = screen.getByRole('navigation', { name: 'Document outline' });
    expect(within(nav).getByRole('link', { name: 'Architecture Guide' })).toBeTruthy();
    expect(within(nav).getByRole('link', { name: 'Overview' })).toBeTruthy();
  });

  it('integrates directly inside FileEditorView when a .md workspace tab is selected', () => {
    const mdFile: OpenEditorFile = {
      path: 'docs/notes.md',
      baselineContent: '# Release Notes\n\n- [x] Shipped MarkdownPreview',
      diskContent: '# Release Notes\n\n- [x] Shipped MarkdownPreview',
      draftContent: '# Release Notes\n\n- [x] Shipped MarkdownPreview',
      mimeType: 'text/markdown',
      isBinary: false,
      size: 46,
    };

    render(
      <FileEditorView
        activeFile={mdFile}
        viewMode="preview"
        onViewModeChange={vi.fn()}
        changes={[]}
        onSelectFile={vi.fn()}
        onReloadFile={vi.fn()}
        onUpdateDraft={vi.fn()}
        onRevertDraft={vi.fn()}
      />
    );

    expect(screen.getByTestId('markdown-preview')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Release Notes' })).toBeTruthy();
  });
});
