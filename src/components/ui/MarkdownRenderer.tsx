import React, { useMemo } from 'react';
import { CanvasArtifact } from '../../types/gateway';
import {
  ExtractedSourceLink,
  extractSourceLinks,
} from '../../lib/workspace/text/markdownEntities';
import {
  extractAuthActions,
  InlineMediaCard,
  InlineWidgetCard,
  isGenerativeWidgetLang,
  isMediaBlockLang,
  McpAuthActionCards,
} from './GenerativeUiCards';
import {
  detectStructuredGenUiKind,
  StructuredGenerativeBlock,
} from './ContextualGenerativeCards';
import {
  extractMarkdownQuestions,
  InteractiveQuestionCard,
  parseQuestionsBlock,
} from './InteractiveQuestionCard';
import {
  areBlocksEqual,
  Block,
  InlineRenderContext,
  parseMarkdownBlocks,
} from '../../lib/ui/markdownRendererBlocks';
import { renderInline } from './MarkdownRendererInline';
import {
  ExtractedSourcesStrip,
  InteractiveMarkdownList,
  InteractiveMarkdownTable,
} from './MarkdownRendererInteractive';
import { CodeBlockView } from './MarkdownRendererCodeBlock';

interface MarkdownRendererProps {
  content: string;
  gatewayUrl?: string;
  compact?: boolean;
  /** True while this message is actively receiving streamed tokens. */
  isStreaming?: boolean;
  onOpenArtifact?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onQuickReply?: (text: string) => void;
  onApplyToFile?: (payload: { pathHint: string; code: string; lang: string }) => void;
  onOpenFile?: (path: string, preferDiff?: boolean) => void;
  onPreviewUrl?: (url: string) => void;
}

interface MarkdownBlockItemProps {
  block: Block;
  compact: boolean;
  gatewayUrl?: string;
  isStreamingBlock: boolean;
  inlineCtx: InlineRenderContext;
  onOpenArtifact?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onQuickReply?: (text: string) => void;
  onApplyToFile?: (payload: { pathHint: string; code: string; lang: string }) => void;
}

const MarkdownBlockItem = React.memo<MarkdownBlockItemProps>(
  function MarkdownBlockItem({
    block,
    compact,
    gatewayUrl,
    isStreamingBlock,
    inlineCtx,
    onOpenArtifact,
    onQuickReply,
    onApplyToFile,
  }) {
    switch (block.type) {
      case 'code': {
        const lowerLang = (block.lang || '').toLowerCase();
        if (lowerLang === 'questions' || lowerLang === 'followup') {
          const parsedQs = parseQuestionsBlock(block.code);
          if (parsedQs && onQuickReply) {
            return (
              <InteractiveQuestionCard
                title="Follow-up Questions"
                badge="Quick Answer"
                questions={parsedQs}
                submitLabel="Submit Answers"
                onSubmit={(_answers, formatted) => onQuickReply(formatted)}
              />
            );
          }
        }
        if (isMediaBlockLang(block.lang)) {
          return (
            <InlineMediaCard
              code={block.code}
              gatewayUrl={gatewayUrl}
              onOpenArtifact={onOpenArtifact}
            />
          );
        }
        const structuredKind = !isStreamingBlock ? detectStructuredGenUiKind(block.lang) : null;
        if (structuredKind) {
          const rendered = (
            <StructuredGenerativeBlock
              kind={structuredKind}
              code={block.code}
              hint={block.hint}
              onOpenArtifact={onOpenArtifact}
              onQuickReply={onQuickReply}
              onPreviewUrl={inlineCtx.onPreviewUrl}
            />
          );
          // Validate JSON so malformed blocks gracefully fall back to code view
          try {
            JSON.parse(block.code.trim());
            return rendered;
          } catch {
            // Fall through to CodeBlockView
          }
        }
        if (isGenerativeWidgetLang(block.lang)) {
          return (
            <InlineWidgetCard
              hint={block.hint}
              code={block.code}
              onOpenArtifact={onOpenArtifact}
            />
          );
        }
        return (
          <CodeBlockView
            lang={block.lang}
            hint={block.hint}
            code={block.code}
            isStreamingBlock={isStreamingBlock}
            onOpenArtifact={onOpenArtifact}
            onApplyToFile={onApplyToFile}
          />
        );
      }
      case 'heading': {
        const cls = compact
          ? block.level === 1
            ? 'text-base font-semibold tracking-tight pt-1.5'
            : block.level === 2
              ? 'text-[14.5px] font-semibold tracking-tight pt-1'
              : 'text-[13.5px] font-semibold pt-0.5'
          : block.level === 1
            ? 'text-xl font-semibold tracking-tight pt-2'
            : block.level === 2
              ? 'text-lg font-semibold tracking-tight pt-1.5'
              : 'text-base font-semibold pt-1';
        return <div className={cls}>{renderInline(block.text, inlineCtx)}</div>;
      }
      case 'hr':
        return <hr className="border-0 border-t border-[var(--border-subtle)] my-4" />;
      case 'blockquote':
        return (
          <blockquote className="px-4 py-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] text-sm">
            {block.lines.map((line, li) => (
              <p key={li} className="m-0">
                {renderInline(line, inlineCtx)}
              </p>
            ))}
          </blockquote>
        );
      case 'list':
        return (
          <InteractiveMarkdownList
            ordered={block.ordered}
            items={block.items}
            ctx={inlineCtx}
          />
        );
      case 'table':
        return (
          <InteractiveMarkdownTable
            headers={block.headers}
            rows={block.rows}
            compact={compact}
            ctx={inlineCtx}
            onOpenArtifact={onOpenArtifact}
          />
        );
      case 'paragraph':
      default:
        return <p className="m-0 whitespace-pre-wrap">{renderInline(block.text, inlineCtx)}</p>;
    }
  },
  (prev, next) =>
    prev.compact === next.compact &&
    prev.gatewayUrl === next.gatewayUrl &&
    prev.isStreamingBlock === next.isStreamingBlock &&
    prev.inlineCtx.sourcesMap.size === next.inlineCtx.sourcesMap.size &&
    Boolean(prev.inlineCtx.onOpenFile) === Boolean(next.inlineCtx.onOpenFile) &&
    Boolean(prev.inlineCtx.onPreviewUrl) === Boolean(next.inlineCtx.onPreviewUrl) &&
    Boolean(prev.onOpenArtifact) === Boolean(next.onOpenArtifact) &&
    Boolean(prev.onQuickReply) === Boolean(next.onQuickReply) &&
    Boolean(prev.onApplyToFile) === Boolean(next.onApplyToFile) &&
    areBlocksEqual(prev.block, next.block)
);

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = React.memo(
  ({
    content,
    gatewayUrl,
    compact = false,
    isStreaming = false,
    onOpenArtifact,
    onQuickReply,
    onApplyToFile,
    onOpenFile,
    onPreviewUrl,
  }) => {
    const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);
    const authActions = useMemo(
      () => (isStreaming ? [] : extractAuthActions(content)),
      [content, isStreaming]
    );
    const autoQuestions = useMemo(
      () => (!isStreaming && onQuickReply ? extractMarkdownQuestions(content) : []),
      [content, isStreaming, onQuickReply]
    );
    const extractedSources = useMemo(
      () => (isStreaming ? [] : extractSourceLinks(content)),
      [content, isStreaming]
    );
    const hasExplicitSourcesBlock = useMemo(
      () =>
        blocks.some(
          (b) => b.type === 'code' && detectStructuredGenUiKind(b.lang) === 'sources'
        ),
      [blocks]
    );

    const inlineCtx = useMemo<InlineRenderContext>(() => {
      const map = new Map<number, ExtractedSourceLink>();
      for (const s of extractedSources) {
        map.set(s.index, s);
      }
      return {
        onOpenFile,
        onPreviewUrl,
        sourcesMap: map,
      };
    }, [extractedSources, onOpenFile, onPreviewUrl]);

    return (
      <div
        className={`min-w-0 text-[var(--text-primary)] break-words ${
          compact
            ? 'space-y-2.5 text-[13.5px] leading-[1.6]'
            : 'space-y-3 text-[15px] leading-[1.65]'
        }`}
      >
        {blocks.map((block, idx) => (
          <MarkdownBlockItem
            key={idx}
            block={block}
            compact={compact}
            gatewayUrl={gatewayUrl}
            isStreamingBlock={isStreaming && idx === blocks.length - 1}
            inlineCtx={inlineCtx}
            onOpenArtifact={onOpenArtifact}
            onQuickReply={onQuickReply}
            onApplyToFile={onApplyToFile}
          />
        ))}
        {!hasExplicitSourcesBlock && extractedSources.length >= 2 && (
          <ExtractedSourcesStrip sources={extractedSources} onPreviewUrl={onPreviewUrl} />
        )}
        {authActions.length > 0 && (
          <McpAuthActionCards actions={authActions} onQuickReply={onQuickReply} />
        )}
        {autoQuestions.length > 0 && onQuickReply && (
          <InteractiveQuestionCard
            title="Quick Answer Form"
            subtitle="Answer inline without copy-pasting into chat"
            badge="Auto-detected"
            questions={autoQuestions}
            submitLabel="Submit Answers"
            onSubmit={(_answers, formatted) => onQuickReply(formatted)}
          />
        )}
      </div>
    );
  }
);
