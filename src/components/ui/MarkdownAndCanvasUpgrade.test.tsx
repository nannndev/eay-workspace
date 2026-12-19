// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  extractSourceLinks,
  isInlineShellCommand,
  markdownTableToCsv,
  parseFilePathRef,
} from '../../lib/workspace/text/markdownEntities';
import {
  buildEnrichedResearchPrompt,
  buildResearchClarifyPlan,
  classifyResearchIntent,
  shouldPromptResearchClarification,
} from '../../lib/workspace/modeGuidance';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ResearchClarifyCard } from '../workspace/chat/ResearchClarifyCard';
import { CanvasPanel } from '../workspace/canvas/CanvasPanel';
import { ContextMenuProvider } from './ContextMenuProvider';
import type { CanvasArtifact } from '../../types/gateway';

afterEach(() => cleanup());

describe('markdownEntities helpers', () => {
  it('parses workspace file paths with optional line numbers', () => {
    expect(parseFilePathRef('src/App.tsx:42')).toEqual({
      path: 'src/App.tsx',
      line: 42,
      raw: 'src/App.tsx:42',
    });
    expect(parseFilePathRef('package.json')).toEqual({
      path: 'package.json',
      raw: 'package.json',
    });
    expect(parseFilePathRef('https://example.com/a.ts')).toBeNull();
    expect(parseFilePathRef('not a file path')).toBeNull();
  });

  it('detects inline shell commands cleanly', () => {
    expect(isInlineShellCommand('npm run build')).toBe(true);
    expect(isInlineShellCommand('git status -s')).toBe(true);
    expect(isInlineShellCommand('just some text')).toBe(false);
  });

  it('extracts deduplicated web source links from markdown', () => {
    const md =
      'Read [React Docs](https://react.dev/learn) and [Vite Guide](https://vite.dev/guide/) plus https://react.dev/learn again.';
    const links = extractSourceLinks(md);
    expect(links).toHaveLength(2);
    expect(links[0]).toMatchObject({ url: 'https://react.dev/learn', title: 'React Docs' });
    expect(links[1]).toMatchObject({ url: 'https://vite.dev/guide/', title: 'Vite Guide' });
  });

  it('exports markdown tables to properly escaped CSV', () => {
    const csv = markdownTableToCsv(
      ['Framework', 'Note'],
      [
        ['React', 'Fast, flexible'],
        ['Vue', 'Simple "SFC"'],
      ]
    );
    expect(csv).toBe('Framework,Note\nReact,"Fast, flexible"\nVue,"Simple ""SFC"""');
  });
});

describe('MarkdownRenderer smart clickables & native Generative UI', () => {
  it('makes inline file paths clickable and opens URL preview in Canvas', () => {
    const onOpenFile = vi.fn();
    const onPreviewUrl = vi.fn();
    render(
      <MarkdownRenderer
        content={
          'Check `src/App.tsx:42` and inspect [Docs](https://react.dev/learn) or [Vite](https://vite.dev/guide).'
        }
        onOpenFile={onOpenFile}
        onPreviewUrl={onPreviewUrl}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /src\/App\.tsx:42/i }));
    expect(onOpenFile).toHaveBeenCalledWith('src/App.tsx', false);

    // Extracted sources strip should appear for >=2 web links
    expect(screen.getByText('Sources')).toBeTruthy();

    const previewBtns = screen.getAllByRole('button', { name: /Preview .* in Canvas/i });
    expect(previewBtns.length).toBeGreaterThan(0);
    fireEvent.click(previewBtns[0]);
    expect(onPreviewUrl).toHaveBeenCalledWith('https://react.dev/learn');
  });

  it('renders native contextual Generative UI cards for structured fences', () => {
    const onQuickReply = vi.fn();
    const content = [
      '```comparison',
      JSON.stringify({
        title: 'Database Comparison',
        columns: ['Postgres', 'SQLite'],
        rows: [{ criterion: 'Concurrency', values: ['High', 'Medium'] }],
        recommended: 'Postgres',
      }),
      '```',
      '',
      '```metrics',
      JSON.stringify({
        title: 'Latency Benchmark',
        items: [
          { label: 'p50', value: 12, unit: 'ms' },
          { label: 'p99', value: 48, unit: 'ms' },
        ],
      }),
      '```',
      '',
      '```next-steps',
      JSON.stringify({
        title: 'Next Actions',
        items: [{ label: 'Run load test', prompt: 'Design a k6 load test for Postgres' }],
      }),
      '```',
    ].join('\n');

    render(<MarkdownRenderer content={content} onQuickReply={onQuickReply} />);

    expect(screen.getByText('Database Comparison')).toBeTruthy();
    expect(screen.getByText('Latency Benchmark')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Run load test/i }));
    expect(onQuickReply).toHaveBeenCalledWith('Design a k6 load test for Postgres');
  });
});

describe('Research clarifying flow', () => {
  it('classifies research intent and triggers clarification only for broad first queries', () => {
    expect(classifyResearchIntent('bandingkan Postgres vs Supabase untuk SaaS')).toBe('comparison');
    expect(classifyResearchIntent('architecture design for event-driven queue')).toBe(
      'architecture'
    );
    expect(shouldPromptResearchClarification('bandingkan Postgres vs Supabase', 0)).toBe(true);
    expect(shouldPromptResearchClarification('hi', 0)).toBe(false);
    expect(shouldPromptResearchClarification('bandingkan Postgres vs Supabase', 2)).toBe(false);
  });

  it('builds localized Indonesian clarify plan and emits enriched prompt', () => {
    const plan = buildResearchClarifyPlan('bandingkan Next.js vs Astro untuk blog');
    expect(plan.isIndonesian).toBe(true);
    expect(plan.intent).toBe('comparison');

    const enriched = buildEnrichedResearchPrompt(
      'bandingkan Next.js vs Astro untuk blog',
      'Fokus perbandingan: Performa & biaya',
      plan.intent
    );
    expect(enriched).toContain('Research scope & preferences:');
    expect(enriched).toContain('comparison');

    const onConfirm = vi.fn();
    const onSkip = vi.fn();
    render(
      <ResearchClarifyCard
        prompt="bandingkan Next.js vs Astro untuk blog"
        onConfirm={onConfirm}
        onSkipAndSendRaw={onSkip}
        onCancel={vi.fn()}
      />
    );
    expect(screen.getByTestId('research-clarify-card')).toBeTruthy();
    // Pick the first choice option so submit is enabled
    fireEvent.click(screen.getByRole('button', { name: new RegExp(plan.questions[0].options![0], 'i') }));
    fireEvent.click(screen.getByRole('button', { name: /Mulai Riset/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm.mock.calls[0][0]).toContain('bandingkan Next.js vs Astro');
  });
});

describe('CanvasPanel upgrades', () => {
  const sampleHtmlArtifact: CanvasArtifact = {
    id: 'art_1',
    title: 'demo.html',
    language: 'html',
    kind: 'html',
    content: '<!doctype html><html><body><h1>Hello v1</h1></body></html>',
    updatedAt: 1000,
  };

  it('supports Split view, manual Version History snapshots, and Live URL handoff', () => {
    const onConsumePendingLiveUrl = vi.fn();
    const { container, rerender } = render(
      <ContextMenuProvider>
        <CanvasPanel
          mode="vibe"
          artifacts={[sampleHtmlArtifact]}
          activeArtifactId="art_1"
          onSelectArtifact={vi.fn()}
          onCreateArtifact={vi.fn()}
          onUpdateArtifact={vi.fn()}
          onDeleteArtifact={vi.fn()}
          onSendArtifactToPrompt={vi.fn()}
          onSendPromptToChat={vi.fn()}
          onClose={vi.fn()}
        />
      </ContextMenuProvider>
    );

    // Split View toggle should render both code and live preview iframe simultaneously
    const splitBtn = screen.getByRole('button', { name: /Split/i });
    fireEvent.click(splitBtn);
    expect(container.querySelector('iframe')).toBeTruthy();
    expect(screen.getAllByText(/Hello v1/i).length).toBeGreaterThan(0);

    // Version history popover should show v1 and allow inspecting versions
    const versionBtn = screen.getByRole('button', { name: /v1/i });
    fireEvent.click(versionBtn);
    expect(screen.getByText(/Version History/i)).toBeTruthy();

    // Passing pendingLiveUrl switches Canvas into Live URL mode
    rerender(
      <ContextMenuProvider>
        <CanvasPanel
          mode="vibe"
          artifacts={[sampleHtmlArtifact]}
          activeArtifactId="art_1"
          pendingLiveUrl={{ id: 1, url: 'http://localhost:3000' }}
          onConsumePendingLiveUrl={onConsumePendingLiveUrl}
          onSelectArtifact={vi.fn()}
          onCreateArtifact={vi.fn()}
          onUpdateArtifact={vi.fn()}
          onDeleteArtifact={vi.fn()}
          onSendArtifactToPrompt={vi.fn()}
          onSendPromptToChat={vi.fn()}
          onClose={vi.fn()}
        />
      </ContextMenuProvider>
    );
    expect(onConsumePendingLiveUrl).toHaveBeenCalledTimes(1);
    expect(screen.getByDisplayValue('http://localhost:3000')).toBeTruthy();
  });
});
