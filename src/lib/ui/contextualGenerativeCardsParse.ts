// ── Language classifiers for native structured Generative UI blocks ──────────

export type StructuredGenUiKind =
  | 'comparison'
  | 'metrics'
  | 'timeline'
  | 'decision'
  | 'sources'
  | 'followups';

export function detectStructuredGenUiKind(lang: string): StructuredGenUiKind | null {
  const n = lang.trim().toLowerCase();
  if (n === 'comparison' || n === 'matrix' || n === 'compare') return 'comparison';
  if (n === 'metrics' || n === 'kpi' || n === 'benchmark' || n === 'stats') return 'metrics';
  if (n === 'timeline' || n === 'roadmap' || n === 'milestones') return 'timeline';
  if (n === 'decision' || n === 'tradeoffs' || n === 'tradeoff' || n === 'pros-cons') return 'decision';
  if (n === 'sources' || n === 'citations' || n === 'references') return 'sources';
  if (n === 'next-steps' || n === 'followups' || n === 'actions' || n === 'suggestions') return 'followups';
  return null;
}

export function safeParseJson<T>(code: string): T | null {
  try {
    return JSON.parse(code.trim()) as T;
  } catch {
    return null;
  }
}

export function parseNumericVal(val: number | string, explicit?: number): number | null {
  if (typeof explicit === 'number' && Number.isFinite(explicit)) return explicit;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const match = String(val).replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
}
