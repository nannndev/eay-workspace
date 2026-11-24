// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FileCodeViewer } from './FileCodeViewer';
import { FileEditorView } from './FileEditorView';
import { OpenEditorFile } from '../../lib/files/fileIcons';

afterEach(cleanup);

const ControlledCodeEditor: React.FC<{ initial: string; langId?: string }> = ({
  initial,
  langId = 'typescript',
}) => {
  const [content, setContent] = useState(initial);
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  return (
    <FileCodeViewer
      draftContent={content}
      lines={lines}
      langId={langId}
      wrap={false}
      lineChangeMap={new Map()}
      onUpdateDraft={setContent}
    />
  );
};

describe('FileCodeViewer & FileEditorView live editing', () => {
  it('allows immediate typing in FileEditorView without clicking an Edit button and keeps live syntax highlighting', async () => {
    const user = userEvent.setup();
    const initialFile: OpenEditorFile = {
      path: 'src/demo.ts',
      diskContent: 'const count = 1;',
      baselineContent: 'const count = 1;',
      draftContent: 'const count = 1;',
    };

    const Wrapper: React.FC = () => {
      const [file, setFile] = useState<OpenEditorFile>(initialFile);
      return (
        <FileEditorView
          activeFile={file}
          viewMode="code"
          onViewModeChange={() => {}}
          changes={[]}
          onSelectFile={() => {}}
          onReloadFile={() => {}}
          onUpdateDraft={(_path, next) => setFile((prev) => ({ ...prev, draftContent: next }))}
          onRevertDraft={() =>
            setFile((prev) => ({ ...prev, draftContent: prev.diskContent }))
          }
        />
      );
    };

    const { container } = render(<Wrapper />);

    // No clunky Edit mode button required
    expect(screen.queryByRole('button', { name: /^Edit$/i })).toBeNull();

    // Textarea is immediately present and editable
    const editor = screen.getByRole('textbox', { name: /Edit demo\.ts/i });
    await user.click(editor);
    await user.type(editor, '\nreturn "ok";');

    expect((editor as HTMLTextAreaElement).value).toBe('const count = 1;\nreturn "ok";');

    // Live syntax highlight spans are rendered simultaneously for both original & newly typed code
    const keywordSpans = Array.from(container.querySelectorAll('span')).filter((el) =>
      el.className.includes('--syn-keyword')
    );
    expect(keywordSpans.some((el) => el.textContent === 'const')).toBe(true);
    expect(keywordSpans.some((el) => el.textContent === 'return')).toBe(true);

    const stringSpans = Array.from(container.querySelectorAll('span')).filter((el) =>
      el.className.includes('--syn-string')
    );
    expect(stringSpans.some((el) => el.textContent === '"ok"')).toBe(true);
  });

  it('supports Tab indentation and Enter auto-indent inside FileCodeViewer', async () => {
    const user = userEvent.setup();
    render(<ControlledCodeEditor initial="function run() {" />);

    const editor = screen.getByRole('textbox', { name: /Code editor/i }) as HTMLTextAreaElement;
    await user.click(editor);
    editor.setSelectionRange(editor.value.length, editor.value.length);

    await user.keyboard('{Enter}const ok = true;');
    expect(editor.value).toBe('function run() {\n  const ok = true;');

    await user.keyboard('{Enter}{Tab}return ok;');
    expect(editor.value).toBe('function run() {\n  const ok = true;\n    return ok;');
  });
});
