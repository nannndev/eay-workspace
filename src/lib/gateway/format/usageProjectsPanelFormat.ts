/** Human-readable countdown until a quota resets (`resetAt` in epoch seconds). */
export function formatResetCountdown(resetAt?: number): string | null {
  if (!resetAt) return null;
  const diffSec = Math.max(0, Math.round(resetAt - Date.now() / 1000));
  if (diffSec === 0) return 'resetting soon';
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (days > 0) return `resets in ${days}d ${hours}h`;
  if (hours > 0) return `resets in ${hours}h ${mins}m`;
  return `resets in ${mins}m`;
}
