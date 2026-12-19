import { describe, expect, it } from 'vitest';
import { getFileExtensionAccent, getFileIconMeta, getFileMimeType, isBinaryPreviewFile } from './fileIconsMeta';

describe('fileIconsMeta', () => {
  it('resolves exact filenames before extensions', () => {
    expect(getFileIconMeta('app/package.json').id).toBe('npm');
    expect(getFileIconMeta('src/App.test.tsx').id).toBe('test');
    expect(getFileIconMeta('src/App.tsx').id).toBe('react-ts');
    expect(getFileIconMeta('notes.unknown').id).toBe('file');
  });

  it('maps MIME types, binary previews and accents', () => {
    expect(getFileMimeType('a/b.PNG')).toBe('image/png');
    expect(getFileMimeType('a/b.xyz')).toBe('application/octet-stream');
    expect(isBinaryPreviewFile('doc.pdf')).toBe(true);
    expect(isBinaryPreviewFile('doc.md')).toBe(false);
    expect(getFileExtensionAccent('main.rs').tone).toBe('orange');
    expect(getFileExtensionAccent('README').tone).toBe('sky');
  });
});
