import React from 'react';

export const MARKETPLACE_TOPICS = [
  { label: 'React', query: 'react' },
  { label: 'TypeScript', query: 'typescript' },
  { label: 'Next.js', query: 'nextjs' },
  { label: 'Tailwind', query: 'tailwind' },
  { label: 'AI / Agents', query: 'agent' },
  { label: 'Design / UI', query: 'design' },
  { label: 'Rust', query: 'rust' },
  { label: 'Python', query: 'python' },
  { label: 'Three.js', query: 'threejs' },
  { label: 'Supabase', query: 'supabase' },
  { label: 'Cloudflare', query: 'cloudflare' },
  { label: 'Mobile', query: 'mobile' },
  { label: 'Testing', query: 'testing' },
  { label: 'Security', query: 'security' },
  { label: 'DevOps', query: 'docker' },
];

export const WeeklySparkline: React.FC<{ values?: number[] }> = ({ values }) => {
  if (!values || values.length < 2) {
    return <span className="text-[10px] font-mono text-[var(--text-muted)]/50">—</span>;
  }
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = Math.max(1, max - min);
  const w = 68;
  const h = 18;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 2 - ((v - min) / range) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const rising = values[values.length - 1] >= values[0];
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="shrink-0 overflow-visible"
      aria-label="8-week install activity"
    >
      <polyline
        fill="none"
        stroke={rising ? 'var(--accent)' : 'var(--text-muted)'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
};

export const GitHubMark: React.FC<{ className?: string }> = ({ className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
  </svg>
);

export function parseSkillMarkdown(raw: string): {
  name?: string;
  description?: string;
  body: string;
} {
  const trimmed = raw.replace(/^\uFEFF/, '');
  const match = trimmed.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { body: trimmed.trim() };
  }
  const fm = match[1];
  const body = match[2].trim();
  let name: string | undefined;
  let description: string | undefined;
  for (const line of fm.split(/\r?\n/)) {
    const trimmedLine = line.trim();
    if (trimmedLine.startsWith('name:')) {
      name = trimmedLine.slice(5).trim().replace(/^["']|["']$/g, '');
    } else if (trimmedLine.startsWith('description:')) {
      description = trimmedLine.slice(12).trim().replace(/^["']|["']$/g, '');
    }
  }
  return { name, description, body: body || trimmed.trim() };
}

export function formatCompact(n?: number): string {
  if (!n || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function formatRelativeDate(iso?: string | null): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 3600) return `${Math.max(1, Math.floor(diffSec / 60))}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.round(text.length / 4));
}
