import type {
  GatewayAccount,
  GatewayAccountQuota,
  GatewayAccountUsage,
  GatewayProvider,
} from '../../types/gateway';

export interface ProviderFooterItem {
  providerId: string;
  label: string;
  kind: 'oauth' | 'apikey' | 'hybrid';
  /** Remaining quota percentage (0-100), or null when unlimited/API-key */
  remainingPct: number | null;
  unlimited: boolean;
  cooling: boolean;
  hasError: boolean;
  errorText?: string | null;
  accounts: GatewayAccountUsage[];
  rawAccounts: GatewayAccount[];
  providerMeta?: GatewayProvider;
  primaryQuota?: GatewayAccountQuota | null;
  todayTokens: number;
}

export function computeQuotaRemaining(q: GatewayAccountQuota): number | null {
  if (q.unlimited) return null;
  if (typeof q.remaining_percentage === 'number' && Number.isFinite(q.remaining_percentage)) {
    return Math.max(0, Math.min(100, Math.round(q.remaining_percentage)));
  }
  if (typeof q.used === 'number' && typeof q.total === 'number' && q.total > 0) {
    return Math.max(0, Math.min(100, Math.round(((q.total - q.used) / q.total) * 100)));
  }
  return null;
}

export function formatResetCountdown(resetAt?: number): string | null {
  if (!resetAt || !Number.isFinite(resetAt)) return null;
  const targetMs = resetAt > 1e12 ? resetAt : resetAt * 1000;
  const diffSec = Math.max(0, Math.round((targetMs - Date.now()) / 1000));
  if (diffSec === 0) return 'now';
  const days = Math.floor(diffSec / 86400);
  const hrs = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (days > 0) return `${days}d ${hrs}h`;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

export function ringColorFor(item: Pick<ProviderFooterItem, 'remainingPct' | 'cooling' | 'hasError'>): string {
  if (item.hasError) return 'var(--status-err)';
  if (item.cooling) return 'var(--status-warn)';
  if (item.remainingPct === null) return 'var(--status-ok)';
  if (item.remainingPct >= 50) return 'var(--status-ok)';
  if (item.remainingPct >= 20) return 'var(--status-warn)';
  return 'var(--status-err)';
}
