import { WorkspaceMode } from '../../types/gateway';

export const MODE_STARTERS: Record<
  WorkspaceMode,
  Array<{ title: string; prompt: string; meta: string }>
> = {
  vibe: [
    {
      title: 'Build an interactive HTML prototype',
      prompt:
        'Create a single-file HTML/CSS/JS interactive Pomodoro focus timer with a deep dark minimal aesthetic, keyboard shortcuts, and session counter.',
      meta: 'HTML · Live Preview',
    },
    {
      title: 'Design a Rust / Axum endpoint',
      prompt:
        'Write a clean Axum handler with typed error mapping, request validation, and streaming SSE output.',
      meta: 'Rust · Backend',
    },
    {
      title: 'Refactor React state & hooks',
      prompt:
        'Review this state architecture and propose a simpler, zero-waterfall React hook design with strict TypeScript types.',
      meta: 'TypeScript · Frontend',
    },
  ],
  research: [
    {
      title: 'Compare system architectures',
      prompt:
        'Compare SQLite WAL mode vs embedded DuckDB vs PostgreSQL for a local-first AI developer gateway. Include a structured decision table and trade-offs.',
      meta: 'Comparison · Table',
    },
    {
      title: 'Synthesize technical literature',
      prompt:
        'Outline the core mechanisms, failure modes, and benchmark trade-offs of speculative decoding vs KV-cache quantization in 2026 inference engines.',
      meta: 'Deep Synthesis · High Reasoning',
    },
    {
      title: 'Audit an engineering RFC',
      prompt:
        'Critically evaluate a proposed multi-agent delegation architecture for latency bottlenecks, permission escalation risks, and cancellation semantics.',
      meta: 'Risk Matrix · Review',
    },
  ],
  writing: [
    {
      title: 'Draft a crisp engineering RFC',
      prompt:
        'Draft a concise RFC for adding workspace-scoped memory and project instructions to a developer tool. Keep it direct, scannable, and concrete.',
      meta: 'RFC · Markdown',
    },
    {
      title: 'Write release notes from changes',
      prompt:
        'Turn a rough list of technical commits into clear, user-facing release notes grouped by highlights, breaking changes, and migration steps.',
      meta: 'Changelog · Editorial',
    },
    {
      title: 'Condense a long brief',
      prompt:
        'Rewrite my notes into an executive one-pager with Context, Decision, Trade-offs, and Next Steps.',
      meta: 'Executive Brief',
    },
  ],
  general: [
    {
      title: 'Break down a complex goal',
      prompt:
        'Help me break a 2-week product launch into a realistic milestone plan with clear dependencies and daily focus blocks.',
      meta: 'Planning',
    },
    {
      title: 'Think through a tough decision',
      prompt:
        'Walk me through a structured pros/cons and second-order effects analysis before committing to a major technical pivot.',
      meta: 'Strategy',
    },
    {
      title: 'Explain a concept from first principles',
      prompt:
        'Explain how AES-256-GCM authenticated encryption works from first principles, with a concise mental model and practical pitfalls.',
      meta: 'Learning',
    },
  ],
};
