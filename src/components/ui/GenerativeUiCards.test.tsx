// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import {
  InlineMediaCard,
  isMediaBlockLang,
  resolveMediaAssetUrl,
} from './GenerativeUiCards';

afterEach(() => cleanup());

describe('eay_media inline cards', () => {
  it('detects eay-media fence languages', () => {
    expect(isMediaBlockLang('eay-media')).toBe(true);
    expect(isMediaBlockLang('eay_media')).toBe(true);
    expect(isMediaBlockLang('json')).toBe(false);
  });

  it('resolves relative gateway asset URLs cleanly', () => {
    expect(resolveMediaAssetUrl('/gateway/generated/a.png', 'http://127.0.0.1:20128/v1')).toBe(
      'http://127.0.0.1:20128/gateway/generated/a.png'
    );
    expect(resolveMediaAssetUrl('https://cdn.example.com/x.png', 'http://127.0.0.1:20128')).toBe(
      'https://cdn.example.com/x.png'
    );
  });

  it('renders an inline image card with download and Canvas action', () => {
    const onOpenArtifact = vi.fn();
    render(
      <InlineMediaCard
        gatewayUrl="http://127.0.0.1:20128"
        onOpenArtifact={onOpenArtifact}
        code={JSON.stringify({
          kind: 'image',
          title: 'Cyberpunk cat',
          filename: 'cat-1234abcd.png',
          url: '/gateway/generated/cat-1234abcd.png',
          mime_type: 'image/png',
          size_bytes: 20480,
          model: 'gpt-image-1',
        })}
      />
    );
    const img = screen.getByRole('img', { name: 'Cyberpunk cat' });
    expect(img.getAttribute('src')).toBe('http://127.0.0.1:20128/gateway/generated/cat-1234abcd.png');
    fireEvent.click(screen.getByRole('button', { name: /Canvas/i }));
    expect(onOpenArtifact).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'cat-1234abcd.png',
        kind: 'image',
        dataUrl: 'http://127.0.0.1:20128/gateway/generated/cat-1234abcd.png',
      })
    );
  });

  it('renders an inline document card with 1-click PDF download', () => {
    render(
      <InlineMediaCard
        gatewayUrl="http://127.0.0.1:20128"
        code={JSON.stringify({
          kind: 'document',
          format: 'pdf',
          title: 'Q4 Revenue Report',
          filename: 'q4-report-9999aaaa.pdf',
          url: '/gateway/generated/q4-report-9999aaaa.pdf',
          size_bytes: 4096,
        })}
      />
    );
    expect(screen.getByText('Q4 Revenue Report')).toBeTruthy();
    const link = screen.getByRole('link', { name: /Download PDF/i });
    expect(link.getAttribute('href')).toBe(
      'http://127.0.0.1:20128/gateway/generated/q4-report-9999aaaa.pdf?download=1'
    );
  });

  it('renders an inline audio card with download link', () => {
    render(
      <InlineMediaCard
        gatewayUrl="http://127.0.0.1:20128"
        code={JSON.stringify({
          kind: 'audio',
          title: 'Welcome narration',
          filename: 'welcome-1234.mp3',
          url: '/gateway/generated/welcome-1234.mp3',
          voice: 'nova',
          size_bytes: 8192,
        })}
      />
    );
    expect(screen.getByText('Welcome narration')).toBeTruthy();
    expect(screen.getByText('nova')).toBeTruthy();
    const link = screen.getByRole('link', { name: /Download/i });
    expect(link.getAttribute('href')).toBe(
      'http://127.0.0.1:20128/gateway/generated/welcome-1234.mp3?download=1'
    );
  });
});
