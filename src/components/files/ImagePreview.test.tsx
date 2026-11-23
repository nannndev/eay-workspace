// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import {
  ImagePreview,
  buildImagePreviewSrc,
  detectImageFileType,
  isSupportedImageFile,
} from './ImagePreview';
import { FileEditorView } from './FileEditorView';
import { OpenEditorFile } from '../../lib/files/fileIcons';

afterEach(cleanup);

const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('ImagePreview detection helpers', () => {
  it('detects PNG, JPEG, SVG, and GIF file types by extension and MIME type', () => {
    expect(detectImageFileType('assets/hero.png')).toMatchObject({
      type: 'png',
      label: 'PNG',
      mimeType: 'image/png',
    });
    expect(detectImageFileType('photos/banner.jpg')).toMatchObject({
      type: 'jpeg',
      label: 'JPEG',
      mimeType: 'image/jpeg',
    });
    expect(detectImageFileType('photos/banner.JPEG')).toMatchObject({
      type: 'jpeg',
      label: 'JPEG',
    });
    expect(detectImageFileType('icons/logo.svg')).toMatchObject({
      type: 'svg',
      label: 'SVG',
      mimeType: 'image/svg+xml',
    });
    expect(detectImageFileType('anim/loader.gif')).toMatchObject({
      type: 'gif',
      label: 'GIF',
      mimeType: 'image/gif',
    });
    expect(detectImageFileType('unnamed', 'image/gif')).toMatchObject({
      type: 'gif',
      label: 'GIF',
    });

    expect(isSupportedImageFile('src/App.tsx')).toBe(false);
    expect(isSupportedImageFile('data/metrics.csv')).toBe(false);
  });

  it('builds safe SVG data URLs with xmlns injected when missing', () => {
    const src = buildImagePreviewSrc({
      path: 'icons/mark.svg',
      content: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>',
    });
    expect(src).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
    expect(decodeURIComponent(src!)).toContain('xmlns="http://www.w3.org/2000/svg"');
  });
});

describe('ImagePreview component', () => {
  it('renders a centered <img> tag for PNG/JPEG/GIF images', () => {
    render(
      <ImagePreview
        path="public/assets/hero.png"
        dataUrl={SAMPLE_PNG_DATA_URL}
        size={2048}
      />
    );

    const container = screen.getByTestId('image-preview');
    expect(container.getAttribute('data-image-type')).toBe('png');

    const img = screen.getByRole('img', { name: 'hero.png' });
    expect(img.getAttribute('src')).toBe(SAMPLE_PNG_DATA_URL);
    expect(img.parentElement?.className).toContain('items-center');
    expect(img.parentElement?.className).toContain('justify-center');
    expect(screen.getByText('PNG')).toBeTruthy();
  });

  it('renders SVG source markup inside a centered <img> tag', () => {
    render(
      <ImagePreview
        path="assets/diagram.svg"
        content='<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="blue"/></svg>'
      />
    );

    const container = screen.getByTestId('image-preview');
    expect(container.getAttribute('data-image-type')).toBe('svg');

    const img = screen.getByRole('img', { name: 'diagram.svg' });
    expect(img.getAttribute('src')).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
    expect(screen.getByText('SVG Vector')).toBeTruthy();
  });

  it('integrates directly inside FileEditorView when an image file tab is active', () => {
    const imageFile: OpenEditorFile = {
      path: 'assets/preview.gif',
      baselineContent: '',
      diskContent: '',
      draftContent: '',
      dataUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=',
      mimeType: 'image/gif',
      isBinary: true,
      size: 512,
    };

    render(
      <FileEditorView
        activeFile={imageFile}
        viewMode="preview"
        onViewModeChange={vi.fn()}
        changes={[]}
        onSelectFile={vi.fn()}
        onReloadFile={vi.fn()}
        onUpdateDraft={vi.fn()}
        onRevertDraft={vi.fn()}
      />
    );

    expect(screen.getByTestId('image-preview').getAttribute('data-image-type')).toBe('gif');
    const img = screen.getByRole('img', { name: 'preview.gif' });
    expect(img.getAttribute('src')).toBe(imageFile.dataUrl);
  });
});
