/** Tailwind classes for an event phase badge in ActivityView. */
export function phaseBadgeClass(phase: string): string {
  switch (phase) {
    case 'completed':
    case 'approved':
      return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
    case 'failed':
    case 'denied':
      return 'bg-red-500/15 text-red-400 border-red-500/30';
    case 'failover':
    case 'awaiting_approval':
    case 'awaiting_answer':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'calling_tool':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    default:
      return 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]';
  }
}
