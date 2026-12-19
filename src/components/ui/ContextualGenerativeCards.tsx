import React, { useMemo } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  ExternalLink,
  Globe,
  GitBranch,
  Minus,
  PanelRightOpen,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { CanvasArtifact } from '../../types/gateway';
import { formatUrlHost } from '../../lib/workspace/text/markdownEntities';
import { safeParseJson } from '../../lib/ui/contextualGenerativeCardsParse';
import type { StructuredGenUiKind } from '../../lib/ui/contextualGenerativeCardsParse';
import { ComparisonMatrixCard } from './ContextualGenerativeCardsComparison';
import { MetricChartCard } from './ContextualGenerativeCardsMetricChart';

export type { StructuredGenUiKind } from '../../lib/ui/contextualGenerativeCardsParse';
export { detectStructuredGenUiKind } from '../../lib/ui/contextualGenerativeCardsParse';
export { ComparisonMatrixCard } from './ContextualGenerativeCardsComparison';
export { MetricChartCard } from './ContextualGenerativeCardsMetricChart';

// ── 3. Timeline / Roadmap Card ───────────────────────────────────────────────

interface TimelinePayload {
  title?: string;
  subtitle?: string;
  steps: Array<{
    phase?: string;
    title: string;
    timeframe?: string;
    status?: 'done' | 'active' | 'planned' | string;
    description?: string;
    deliverables?: string[];
  }>;
}

export const TimelineCard: React.FC<{
  code: string;
  hint?: string;
  onQuickReply?: (text: string) => void;
}> = ({ code, hint, onQuickReply }) => {
  const data = useMemo(() => safeParseJson<TimelinePayload>(code), [code]);
  if (!data || !Array.isArray(data.steps) || data.steps.length === 0) return null;

  return (
    <div
      data-testid="genui-timeline-card"
      className="my-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
    >
      <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <Clock className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span className="truncate">{data.title || hint || 'Execution Roadmap'}</span>
            <span className="text-[11px] font-normal text-[var(--text-muted)]">
              · {data.steps.length} phases
            </span>
          </div>
          {data.subtitle && (
            <p className="text-[11.5px] text-[var(--text-muted)] m-0 mt-0.5">{data.subtitle}</p>
          )}
        </div>
      </div>

      <div className="divide-y divide-[var(--border-subtle)]/70">
        {data.steps.map((step, idx) => {
          const status = (step.status || '').toLowerCase();
          return (
            <div
              key={idx}
              className="px-4 py-3 flex items-start justify-between gap-3 hover:bg-[var(--bg-hover)]/30 transition-colors"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <span className="mt-0.5 w-5 h-5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[10.5px] font-mono tabular-nums text-[var(--text-secondary)] flex items-center justify-center shrink-0">
                  {status === 'done' ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    idx + 1
                  )}
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                      {step.phase ? `${step.phase}: ${step.title}` : step.title}
                    </span>
                    {step.timeframe && (
                      <span className="text-[11px] font-mono text-[var(--text-muted)]">
                        {step.timeframe}
                      </span>
                    )}
                    {status && (
                      <span
                        className={`text-[11px] font-mono ${
                          status === 'done'
                            ? 'text-emerald-400'
                            : status === 'active'
                              ? 'text-[var(--accent)]'
                              : 'text-[var(--text-muted)]'
                        }`}
                      >
                        · {status}
                      </span>
                    )}
                  </div>
                  {step.description && (
                    <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
                      {step.description}
                    </p>
                  )}
                  {Array.isArray(step.deliverables) && step.deliverables.length > 0 && (
                    <ul className="m-0 pt-0.5 pl-4 list-disc space-y-0.5 text-[11.5px] text-[var(--text-muted)]">
                      {step.deliverables.map((d, di) => (
                        <li key={di}>{d}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              {onQuickReply && (
                <button
                  type="button"
                  onClick={() =>
                    onQuickReply(
                      `Break down "${step.title}" into concrete implementation tasks and risks.`
                    )
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Expand</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ── 4. Decision & Trade-offs Card ────────────────────────────────────────────

interface DecisionPayload {
  title?: string;
  context?: string;
  options: Array<{
    name: string;
    summary?: string;
    pros?: string[];
    cons?: string[];
    effort?: string;
    recommended?: boolean;
  }>;
}

export const DecisionTradeoffCard: React.FC<{
  code: string;
  hint?: string;
  onQuickReply?: (text: string) => void;
}> = ({ code, hint, onQuickReply }) => {
  const data = useMemo(() => safeParseJson<DecisionPayload>(code), [code]);
  if (!data || !Array.isArray(data.options) || data.options.length === 0) return null;

  return (
    <div
      data-testid="genui-decision-card"
      className="my-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
    >
      <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
          <GitBranch className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          <span className="truncate">{data.title || hint || 'Decision & Trade-offs'}</span>
        </div>
        {data.context && (
          <p className="text-[11.5px] text-[var(--text-muted)] m-0 mt-0.5">{data.context}</p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
        {data.options.map((opt, idx) => (
          <div key={idx} className="p-3.5 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                  {opt.name}
                </span>
                <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                  {opt.recommended ? 'Recommended' : opt.effort || ''}
                </span>
              </div>
              {opt.summary && (
                <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
                  {opt.summary}
                </p>
              )}
              {Array.isArray(opt.pros) && opt.pros.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                    <ThumbsUp className="w-3 h-3" />
                    <span>Strengths</span>
                  </div>
                  <ul className="m-0 pl-4 list-disc space-y-0.5 text-xs text-[var(--text-secondary)]">
                    {opt.pros.map((p, pi) => (
                      <li key={pi}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}
              {Array.isArray(opt.cons) && opt.cons.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1 text-[11px] font-medium text-amber-400">
                    <ThumbsDown className="w-3 h-3" />
                    <span>Trade-offs</span>
                  </div>
                  <ul className="m-0 pl-4 list-disc space-y-0.5 text-xs text-[var(--text-secondary)]">
                    {opt.cons.map((c, ci) => (
                      <li key={ci}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {onQuickReply && (
              <button
                type="button"
                onClick={() =>
                  onQuickReply(
                    `Let's go with "${opt.name}". Outline the concrete implementation plan and first steps.`
                  )
                }
                className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                  opt.recommended
                    ? 'bg-[var(--accent)] text-[var(--accent-fg,#fff)] hover:opacity-90'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span>Choose {opt.name}</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

// ── 5. Structured Research Sources Card ──────────────────────────────────────

interface SourcesPayload {
  title?: string;
  items: Array<{
    title: string;
    url: string;
    snippet?: string;
    date?: string;
  }>;
}

export const StructuredSourcesCard: React.FC<{
  code: string;
  hint?: string;
  onPreviewUrl?: (url: string) => void;
}> = ({ code, hint, onPreviewUrl }) => {
  const data = useMemo(() => safeParseJson<SourcesPayload>(code), [code]);
  const list = data?.items || (Array.isArray(data) ? (data as SourcesPayload['items']) : []);
  if (!Array.isArray(list) || list.length === 0) return null;

  return (
    <div
      data-testid="genui-sources-card"
      className="my-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
    >
      <div className="px-3.5 py-2 border-b border-[var(--border-subtle)] flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
        <Globe className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
        <span>{data?.title || hint || 'Sources & References'}</span>
        <span className="text-[11px] font-normal text-[var(--text-muted)] tabular-nums">
          · {list.length}
        </span>
      </div>
      <div className="divide-y divide-[var(--border-subtle)]/70">
        {list.map((src, idx) => {
          const host = formatUrlHost(src.url);
          return (
            <div
              key={`${src.url}-${idx}`}
              className="px-3.5 py-2.5 flex items-start justify-between gap-3 hover:bg-[var(--bg-hover)]/35 transition-colors"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <a
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors inline-flex items-center gap-1.5 no-underline"
                >
                  <span className="font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
                    [{idx + 1}]
                  </span>
                  <span className="truncate">{src.title || host}</span>
                  <ExternalLink className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                </a>
                <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                  {host}
                  {src.date ? ` · ${src.date}` : ''}
                </div>
                {src.snippet && (
                  <p className="text-[11.5px] text-[var(--text-secondary)] m-0 line-clamp-2">
                    {src.snippet}
                  </p>
                )}
              </div>
              {onPreviewUrl && (
                <button
                  type="button"
                  onClick={() => onPreviewUrl(src.url)}
                  title="Preview URL in Canvas"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <PanelRightOpen className="w-3 h-3" />
                  <span>Preview</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ── 6. Contextual Next-Steps / Follow-ups Bar ────────────────────────────────

export const FollowupChipsCard: React.FC<{
  code: string;
  onQuickReply?: (text: string) => void;
}> = ({ code, onQuickReply }) => {
  const items = useMemo(() => {
    const parsed = safeParseJson<unknown>(code);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => {
          if (typeof item === 'string') return { label: item, prompt: item };
          if (item && typeof item === 'object') {
            const obj = item as { label?: string; title?: string; prompt?: string };
            const label = obj.label || obj.title || obj.prompt || '';
            const prompt = obj.prompt || obj.label || obj.title || '';
            return label ? { label, prompt } : null;
          }
          return null;
        })
        .filter((x): x is { label: string; prompt: string } => Boolean(x))
        .slice(0, 6);
    }
    if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown[] }).items)) {
      return ((parsed as { items: unknown[] }).items)
        .map((item) => {
          if (typeof item === 'string') return { label: item, prompt: item };
          if (item && typeof item === 'object') {
            const obj = item as { label?: string; title?: string; prompt?: string };
            const label = obj.label || obj.title || obj.prompt || '';
            const prompt = obj.prompt || obj.label || obj.title || '';
            return label ? { label, prompt } : null;
          }
          return null;
        })
        .filter((x): x is { label: string; prompt: string } => Boolean(x))
        .slice(0, 6);
    }
    return [];
  }, [code]);

  if (!onQuickReply || items.length === 0) return null;

  return (
    <div data-testid="genui-followups-card" className="my-2.5 pt-1 space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
        <Sparkles className="w-3 h-3 text-[var(--accent)]" />
        <span>Suggested follow-ups</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((item, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onQuickReply(item.prompt)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer text-left"
          >
            <span>{item.label}</span>
            <ArrowRight className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );
};

// ── Dispatcher for structured native Generative UI blocks ────────────────────

export const StructuredGenerativeBlock: React.FC<{
  kind: StructuredGenUiKind;
  code: string;
  hint?: string;
  onOpenArtifact?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onQuickReply?: (text: string) => void;
  onPreviewUrl?: (url: string) => void;
}> = ({ kind, code, hint, onOpenArtifact, onQuickReply, onPreviewUrl }) => {
  switch (kind) {
    case 'comparison':
      return (
        <ComparisonMatrixCard
          code={code}
          hint={hint}
          onOpenArtifact={onOpenArtifact}
          onQuickReply={onQuickReply}
        />
      );
    case 'metrics':
      return <MetricChartCard code={code} hint={hint} />;
    case 'timeline':
      return <TimelineCard code={code} hint={hint} onQuickReply={onQuickReply} />;
    case 'decision':
      return <DecisionTradeoffCard code={code} hint={hint} onQuickReply={onQuickReply} />;
    case 'sources':
      return <StructuredSourcesCard code={code} hint={hint} onPreviewUrl={onPreviewUrl} />;
    case 'followups':
      return <FollowupChipsCard code={code} onQuickReply={onQuickReply} />;
    default:
      return null;
  }
};

// ── Quiet inline divider icon export guard ───────────────────────────────────
export { Minus };
