// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { FilePreviewDock } from './FilePreviewDock';
import { OpenEditorFile } from '../../lib/files/fileIcons';

afterEach(cleanup);

const file = (content: string, over: Partial<OpenEditorFile> = {}): OpenEditorFile => ({
  path: 'src/app.ts',
  baselineContent: content,
  diskContent: content,
  draftContent: content,
  ...over,
});

function Dock({ f, onOpenEditor = () => {} }: { f: OpenEditorFile; onOpenEditor?: () => void }) {
  const [expanded, setExpanded] = useState(true);
  return <FilePreviewDock activePreviewFile={f} expanded={expanded} onExpandedChange={setExpanded} onOpenEditor={onOpenEditor} />;
}

describe('FilePreviewDock', () => {
  it('shows the file content', () => {
    render(<Dock f={file('const answer = 42;')} />);
    expect(screen.getByText('answer', { exact: false })).toBeTruthy();
  });

  it('caps the preview at 100 lines and offers the full editor', async () => {
    const onOpenEditor = vi.fn();
    const long = Array.from({ length: 150 }, (_, i) => `line ${i + 1}`).join('\n');
    render(<Dock f={file(long)} onOpenEditor={onOpenEditor} />);
    expect(screen.queryByText('line 101', { exact: false })).toBeNull();
    await userEvent.click(screen.getByText(/Showing 100 of 150 lines/));
    expect(onOpenEditor).toHaveBeenCalled();
  });

  it('collapses and expands from the header', async () => {
    render(<Dock f={file('hello world')} />);
    const toggle = screen.getByRole('button', { expanded: true });
    await userEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('hello world', { exact: false })).toBeNull();
  });

  it('shows loading and error states instead of content', () => {
    const { rerender } = render(<Dock f={file('x', { loading: true })} />);
    expect(screen.getByText('Loading preview...')).toBeTruthy();
    rerender(<Dock f={file('x', { error: 'permission denied' })} />);
    expect(screen.getByText('permission denied')).toBeTruthy();
  });
});
