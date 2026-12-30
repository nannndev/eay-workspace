/** Badge of a connected API-key provider. */
export function providerStatus(p: {
  enabled: boolean;
  cooling: boolean;
  blocked_reason?: string | null;
}): { label: string; className: string } {
  if (!p.enabled) {
    return { label: 'Paused', className: 'bg-[var(--bg-canvas)] text-[var(--text-muted)]' };
  }
  if (p.blocked_reason) return { label: 'Blocked', className: 'bg-red-500/15 text-red-400' };
  if (p.cooling) return { label: 'Cooling', className: 'bg-amber-500/15 text-amber-400' };
  return { label: 'Connected', className: 'bg-emerald-500/15 text-emerald-400' };
}
