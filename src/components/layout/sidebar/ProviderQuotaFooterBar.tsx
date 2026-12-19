import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  KeyRound,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  useAccounts,
  useAccountUsage,
  useProviders,
} from '../../../hooks/gateway/gatewayQueries';
import { useGateway } from '../../../hooks/gateway/useGatewayConnection';
import {
  GatewayAccount,
  GatewayAccountQuota,
  GatewayAccountUsage,
  GatewayProvider,
} from '../../../types/gateway';
import { ProviderIcon } from '../../gateway/ProviderIcon';
import { AnchoredPopover } from '../../ui/AnchoredPopover';

interface ProviderFooterItem {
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

function computeQuotaRemaining(q: GatewayAccountQuota): number | null {
  if (q.unlimited) return null;
  if (typeof q.remaining_percentage === 'number' && Number.isFinite(q.remaining_percentage)) {
    return Math.max(0, Math.min(100, Math.round(q.remaining_percentage)));
  }
  if (typeof q.used === 'number' && typeof q.total === 'number' && q.total > 0) {
    return Math.max(0, Math.min(100, Math.round(((q.total - q.used) / q.total) * 100)));
  }
  return null;
}

function formatResetCountdown(resetAt?: number): string | null {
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

function ringColorFor(item: Pick<ProviderFooterItem, 'remainingPct' | 'cooling' | 'hasError'>): string {
  if (item.hasError) return 'var(--status-err)';
  if (item.cooling) return 'var(--status-warn)';
  if (item.remainingPct === null) return 'var(--status-ok)';
  if (item.remainingPct >= 50) return 'var(--status-ok)';
  if (item.remainingPct >= 20) return 'var(--status-warn)';
  return 'var(--status-err)';
}

interface QuotaCircleProps {
  pct: number | null;
  color: string;
  size?: number;
  strokeWidth?: number;
  dashed?: boolean;
}

const QuotaCircle: React.FC<QuotaCircleProps> = ({
  pct,
  color,
  size = 18,
  strokeWidth = 2.2,
  dashed = false,
}) => {
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const fillRatio = pct === null ? 1 : Math.max(0.04, Math.min(1, pct / 100));
  const dashOffset = c * (1 - fillRatio);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="-rotate-90 shrink-0"
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--border-strong)"
        strokeWidth={strokeWidth}
        opacity={0.45}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={dashed ? '2.5 2.5' : c}
        strokeDashoffset={dashed ? 0 : dashOffset}
        style={{ transition: 'stroke-dashoffset 0.35s ease, stroke 0.25s ease' }}
      />
    </svg>
  );
};

interface ProviderQuotaFooterBarProps {
  onOpenGatewayProviders?: () => void;
  variant?: 'bar' | 'compact';
}

export const ProviderQuotaFooterBar: React.FC<ProviderQuotaFooterBarProps> = ({
  onOpenGatewayProviders,
  variant = 'bar',
}) => {
  const { isConnected } = useGateway();
  const { data: providers = [] } = useProviders();
  const { data: accounts = [] } = useAccounts();
  const { data: accountUsage = [], refetch: refetchUsage, isFetching: isRefreshingUsage } =
    useAccountUsage();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const compactBtnRef = useRef<HTMLButtonElement | null>(null);

  const items = useMemo<ProviderFooterItem[]>(() => {
    const nowSec = Date.now() / 1000;
    const providerMap = new Map<string, GatewayProvider>(providers.map((p) => [p.id, p]));
    const usageByProvider = new Map<string, GatewayAccountUsage[]>();
    const rawByProvider = new Map<string, GatewayAccount[]>();

    for (const u of accountUsage) {
      if (u.enabled === false) continue;
      const pid = (u.provider || '').trim();
      if (!pid) continue;
      const list = usageByProvider.get(pid) || [];
      list.push(u);
      usageByProvider.set(pid, list);
    }

    for (const a of accounts) {
      if (!a.enabled) continue;
      const pid = (a.provider || '').trim();
      if (!pid) continue;
      const list = rawByProvider.get(pid) || [];
      list.push(a);
      rawByProvider.set(pid, list);
    }

    const allIds = new Set<string>();
    for (const pid of usageByProvider.keys()) allIds.add(pid);
    for (const pid of rawByProvider.keys()) allIds.add(pid);
    for (const p of providers) {
      if (p.connected && p.enabled) allIds.add(p.id);
    }

    const out: ProviderFooterItem[] = [];
    for (const pid of allIds) {
      const pMeta = providerMap.get(pid);
      const uList = usageByProvider.get(pid) || [];
      const aList = rawByProvider.get(pid) || [];
      const hasOAuth = uList.length > 0 || aList.length > 0;
      const hasApiKey = Boolean(pMeta?.connected && pMeta?.enabled);

      // Compute tightest (lowest) remaining quota across enabled accounts for this provider
      let minRemaining: number | null = null;
      let primaryQuota: GatewayAccountQuota | null = null;
      let anyUnlimited = false;
      let anyCooling = Boolean(pMeta?.cooling);
      let anyError = Boolean(pMeta?.error);
      let errorText: string | null | undefined = pMeta?.error;
      let todayTokens = 0;

      for (const u of uList) {
        todayTokens += u.today_tokens || 0;
        if (u.cooling_until && u.cooling_until > nowSec) anyCooling = true;
        if (u.last_error) {
          anyError = true;
          errorText = errorText || u.last_error;
        }
        for (const q of u.quotas || []) {
          if (q.unlimited) anyUnlimited = true;
          const rem = computeQuotaRemaining(q);
          if (rem !== null && (minRemaining === null || rem < minRemaining)) {
            minRemaining = rem;
            primaryQuota = q;
          }
        }
      }

      for (const a of aList) {
        if (a.cooling_until && a.cooling_until > nowSec) anyCooling = true;
        if (a.last_error) {
          anyError = true;
          errorText = errorText || a.last_error;
        }
      }

      const label = pMeta?.name || pMeta?.alias || pid;
      out.push({
        providerId: pid,
        label,
        kind: hasOAuth && hasApiKey ? 'hybrid' : hasOAuth ? 'oauth' : 'apikey',
        remainingPct: minRemaining,
        unlimited: anyUnlimited && minRemaining === null,
        cooling: anyCooling,
        hasError: anyError,
        errorText,
        accounts: uList,
        rawAccounts: aList,
        providerMeta: pMeta,
        primaryQuota,
        todayTokens,
      });
    }

    // Sort: providers with live quota percentages first (lowest remaining first for visibility), then API-key providers
    return out.sort((a, b) => {
      const aHasPct = a.remainingPct !== null ? 0 : 1;
      const bHasPct = b.remainingPct !== null ? 0 : 1;
      if (aHasPct !== bHasPct) return aHasPct - bHasPct;
      if (a.remainingPct !== null && b.remainingPct !== null && a.remainingPct !== b.remainingPct) {
        return a.remainingPct - b.remainingPct;
      }
      return a.label.localeCompare(b.label);
    });
  }, [providers, accounts, accountUsage]);

  const selectedItem = useMemo(
    () => items.find((i) => i.providerId === selectedId) || null,
    [items, selectedId]
  );

  // Detect horizontal overflow so chevrons & auto-scroll only activate when needed
  useEffect(() => {
    if (variant !== 'bar') return;
    const el = scrollerRef.current;
    if (!el) return;
    const check = () => {
      setHasOverflow(el.scrollWidth > el.clientWidth + 4);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items.length, variant]);

  // Smooth auto-scroll when overflowing (pauses on hover or when detail modal is open)
  useEffect(() => {
    if (variant !== 'bar' || !autoScroll || !hasOverflow || isHovered || selectedItem) return;
    const el = scrollerRef.current;
    if (!el) return;
    let direction = 1;
    let rafId = 0;
    let lastTs = performance.now();
    let virtualPos = el.scrollLeft;

    const step = (nowTs: number) => {
      const dt = Math.min(48, nowTs - lastTs);
      lastTs = nowTs;
      // Pause while hidden or any context menu / dropdown menu is open
      if (!document.hidden && !document.querySelector('[role="menu"]')) {
        const maxScroll = el.scrollWidth - el.clientWidth;
        if (maxScroll > 4) {
          virtualPos += direction * (dt * 0.028);
          if (virtualPos >= maxScroll) {
            virtualPos = maxScroll;
            direction = -1;
          } else if (virtualPos <= 0) {
            virtualPos = 0;
            direction = 1;
          }
          if (Math.abs(el.scrollLeft - virtualPos) >= 1) {
            el.scrollLeft = virtualPos;
          }
        }
      }
      if (!document.hidden) {
        rafId = window.requestAnimationFrame(step);
      } else {
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (!document.hidden && rafId === 0) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(step);
      }
    };
    const onVisChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', onVisChange);
    startLoop();
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
    };
  }, [autoScroll, hasOverflow, isHovered, selectedItem]);

  // Close popup modal on Escape
  useEffect(() => {
    if (!selectedItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedItem]);

  const nudgeScroll = (delta: number) => {
    scrollerRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  if (!isConnected && items.length === 0) return null;

  const tightestItem = items[0] || null;
  const compactRingColor = tightestItem ? ringColorFor(tightestItem) : 'var(--text-muted)';
  const compactSummaryLabel =
    items.length === 0
      ? '0 APIs'
      : tightestItem && tightestItem.remainingPct !== null
        ? `${tightestItem.remainingPct}%`
        : `${items.length} API${items.length === 1 ? '' : 's'}`;

  return (
    <>
      {variant === 'compact' ? (
        <div className="relative shrink-0">
          <button
            ref={compactBtnRef}
            type="button"
            onClick={() => setPopoverOpen((v) => !v)}
            aria-label={`Provider quotas (${items.length} connected)`}
            aria-expanded={popoverOpen}
            aria-haspopup="dialog"
            title={`Connected providers (${items.length}) — click to inspect live quotas`}
            className={`h-6 inline-flex items-center gap-1.5 px-1.5 rounded-[var(--radius-sm)] border text-[10.5px] font-mono transition-colors cursor-pointer ${
              popoverOpen
                ? 'border-transparent bg-[var(--accent-soft)] text-[var(--text-primary)]'
                : 'border-transparent bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <QuotaCircle
              pct={tightestItem ? tightestItem.remainingPct : 0}
              color={compactRingColor}
              size={14}
              strokeWidth={2}
              dashed={Boolean(tightestItem?.cooling)}
            />
            <span className="tabular-nums">{compactSummaryLabel}</span>
          </button>

          <AnchoredPopover
            open={popoverOpen}
            anchorRef={compactBtnRef}
            onClose={() => setPopoverOpen(false)}
            placement="top-start"
            width={276}
            maxHeight={360}
            role="dialog"
            ariaLabel="Connected provider quotas"
            className="bg-[var(--bg-surface)]/95 backdrop-blur-md p-0"
          >
            <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isConnected ? 'bg-[var(--status-ok)]' : 'bg-[var(--status-err)]'
                  }`}
                />
                <span className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                  Provider Quotas
                </span>
                <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                  {items.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void refetchUsage()}
                disabled={isRefreshingUsage}
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-40"
                title="Refresh live provider quotas"
                aria-label="Refresh live provider quotas"
              >
                <RefreshCw className={`w-3 h-3 ${isRefreshingUsage ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="p-1.5 max-h-60 overflow-y-auto space-y-0.5">
              {items.length === 0 ? (
                <div className="px-2.5 py-4 text-center text-[11px] text-[var(--text-muted)]">
                  No connected providers yet.
                </div>
              ) : (
                items.map((item) => {
                  const color = ringColorFor(item);
                  const pctLabel =
                    item.remainingPct !== null
                      ? `${item.remainingPct}%`
                      : item.unlimited
                        ? '∞'
                        : item.cooling
                          ? 'Cool'
                          : 'API';
                  return (
                    <button
                      key={item.providerId}
                      type="button"
                      onClick={() => {
                        setPopoverOpen(false);
                        setSelectedId(item.providerId);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="relative flex items-center justify-center shrink-0">
                          <QuotaCircle
                            pct={item.remainingPct}
                            color={color}
                            size={20}
                            strokeWidth={2}
                            dashed={item.cooling}
                          />
                          <span className="absolute inset-0 flex items-center justify-center scale-[0.58]">
                            <ProviderIcon value={item.providerId} size={14} />
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11.5px] font-medium text-[var(--text-primary)] truncate">
                            {item.label}
                          </div>
                          {item.todayTokens > 0 && (
                            <div className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums truncate">
                              {item.todayTokens.toLocaleString()} tok today
                            </div>
                          )}
                        </div>
                      </div>
                      <span
                        className="font-mono text-[10.5px] tabular-nums font-semibold shrink-0"
                        style={{ color }}
                      >
                        {pctLabel}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {onOpenGatewayProviders && (
              <div className="p-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/40">
                <button
                  type="button"
                  onClick={() => {
                    setPopoverOpen(false);
                    onOpenGatewayProviders();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <span>Manage Providers</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                </button>
              </div>
            )}
          </AnchoredPopover>
        </div>
      ) : (
      <footer
        className="shrink-0 h-8 px-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 flex items-center justify-between gap-2 text-[11px] select-none"
        aria-label="Connected provider quotas"
      >
        {/* Left label + live count */}
        <div className="flex items-center gap-1.5 shrink-0 text-[var(--text-muted)]">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isConnected ? 'bg-[var(--status-ok)]' : 'bg-[var(--status-err)]'
            }`}
          />
          <span className="font-mono text-[10px] uppercase tracking-wider hidden sm:inline">
            Providers
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono text-[10px] text-[var(--text-secondary)] tabular-nums">
            {items.length}
          </span>
        </div>

        {/* Center/Right constrained horizontal slider with auto-scroll */}
        <div
          className="flex items-center gap-1 min-w-0 flex-1 justify-end"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          {hasOverflow && (
            <button
              type="button"
              onClick={() => nudgeScroll(-180)}
              className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0 cursor-pointer"
              title="Scroll providers left"
              aria-label="Scroll providers left"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}

          <div
            ref={scrollerRef}
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-[min(640px,68vw)] py-0.5"
            style={{
              maskImage: hasOverflow
                ? 'linear-gradient(to right, transparent, black 12px, black calc(100% - 12px), transparent)'
                : undefined,
            }}
          >
            {items.length === 0 ? (
              <span className="text-[11px] text-[var(--text-muted)] font-mono px-1">
                No connected providers
              </span>
            ) : (
              items.map((item) => {
                const color = ringColorFor(item);
                const pctLabel =
                  item.remainingPct !== null
                    ? `${item.remainingPct}%`
                    : item.unlimited
                    ? '∞'
                    : item.cooling
                    ? 'Cool'
                    : 'API';
                const isActive = selectedId === item.providerId;
                return (
                  <button
                    key={item.providerId}
                    type="button"
                    onClick={() => setSelectedId(item.providerId)}
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border transition-colors shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[var(--accent-secondary-soft)] border-[var(--accent-secondary)] text-[var(--text-primary)]'
                        : 'bg-[var(--bg-canvas)]/80 border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                    title={`${item.label} — ${
                      item.remainingPct !== null
                        ? `${item.remainingPct}% remaining`
                        : item.unlimited
                        ? 'Unlimited quota'
                        : 'Connected'
                    } (Click for details)`}
                  >
                    <div className="relative flex items-center justify-center">
                      <QuotaCircle
                        pct={item.remainingPct}
                        color={color}
                        size={18}
                        strokeWidth={2}
                        dashed={item.cooling}
                      />
                      <span className="absolute inset-0 flex items-center justify-center scale-[0.58]">
                        <ProviderIcon value={item.providerId} size={14} />
                      </span>
                    </div>
                    <span className="font-medium text-[11px] max-w-[84px] truncate">
                      {item.label}
                    </span>
                    <span
                      className="font-mono text-[10px] tabular-nums font-semibold"
                      style={{ color }}
                    >
                      {pctLabel}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {hasOverflow && (
            <>
              <button
                type="button"
                onClick={() => nudgeScroll(180)}
                className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0 cursor-pointer"
                title="Scroll providers right"
                aria-label="Scroll providers right"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setAutoScroll((v) => !v)}
                className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0 cursor-pointer"
                title={autoScroll ? 'Pause auto-scroll' : 'Resume auto-scroll'}
                aria-label={autoScroll ? 'Pause auto-scroll' : 'Resume auto-scroll'}
              >
                {autoScroll ? (
                  <Pause className="w-3 h-3" />
                ) : (
                  <Play className="w-3 h-3" />
                )}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => void refetchUsage()}
            disabled={isRefreshingUsage}
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0 cursor-pointer disabled:opacity-40"
            title="Refresh live provider quotas"
            aria-label="Refresh live provider quotas"
          >
            <RefreshCw className={`w-3 h-3 ${isRefreshingUsage ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </footer>
      )}

      {/* Animated Provider Quota Detail Modal (portaled to body so sidebar transforms never clip it) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {selectedItem && (
              <motion.div
                key="provider-quota-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setSelectedId(null)}
                className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 backdrop-blur-[3px] p-4"
              >
            <motion.div
              key={selectedItem.providerId}
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative flex items-center justify-center shrink-0">
                    <QuotaCircle
                      pct={selectedItem.remainingPct}
                      color={ringColorFor(selectedItem)}
                      size={42}
                      strokeWidth={3.2}
                      dashed={selectedItem.cooling}
                    />
                    <span className="absolute inset-0 flex items-center justify-center">
                      <ProviderIcon value={selectedItem.providerId} size={18} />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                        {selectedItem.label}
                      </h3>
                      <span
                        className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold"
                        style={{
                          color: ringColorFor(selectedItem),
                          background: 'var(--bg-canvas)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        {selectedItem.remainingPct !== null
                          ? `${selectedItem.remainingPct}% left`
                          : selectedItem.unlimited
                          ? 'Unlimited'
                          : selectedItem.cooling
                          ? 'Cooling'
                          : 'Connected'}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                      {selectedItem.providerId}
                      {selectedItem.providerMeta?.latency_ms
                        ? ` · ${selectedItem.providerMeta.latency_ms}ms`
                        : ''}
                      {selectedItem.todayTokens > 0
                        ? ` · ${selectedItem.todayTokens.toLocaleString()} tok today`
                        : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="p-1.5 rounded-[7px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  aria-label="Close provider details"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="p-4 space-y-4 max-h-[65vh] overflow-y-auto">
                {selectedItem.hasError && selectedItem.errorText && (
                  <div className="flex items-start gap-2 p-2.5 rounded-[9px] bg-[rgba(239,68,68,0.1)] border border-[var(--status-err)]/35 text-[11.5px] text-[var(--status-err)]">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span className="break-words">{selectedItem.errorText}</span>
                  </div>
                )}

                {/* OAuth Subscription Accounts & Quota Windows */}
                {selectedItem.accounts.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Accounts &amp; Quota Windows ({selectedItem.accounts.length})
                      </span>
                    </div>
                    {selectedItem.accounts.map((acc, idx) => (
                      <div
                        key={acc.account_id || acc.id || idx}
                        className="p-3 rounded-[10px] bg-[var(--bg-elevated)]/65 border border-[var(--border-subtle)] space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[12px] font-medium text-[var(--text-primary)] truncate">
                              {acc.label || acc.email || `Account #${idx + 1}`}
                            </p>
                            {acc.plan && (
                              <span className="text-[10.5px] font-mono text-[var(--text-muted)]">
                                Plan: {acc.plan}
                              </span>
                            )}
                          </div>
                          {typeof acc.today_tokens === 'number' && acc.today_tokens > 0 && (
                            <span className="text-[10.5px] font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                              {acc.today_tokens.toLocaleString()} tok
                            </span>
                          )}
                        </div>

                        {acc.quotas && acc.quotas.length > 0 ? (
                          <div className="space-y-2">
                            {acc.quotas.map((q) => {
                              const rem = computeQuotaRemaining(q);
                              const barColor = ringColorFor({
                                remainingPct: rem,
                                cooling: false,
                                hasError: false,
                              });
                              const resetStr = formatResetCountdown(q.reset_at);
                              return (
                                <div key={q.name} className="space-y-1">
                                  <div className="flex items-center justify-between text-[11px]">
                                    <span className="text-[var(--text-secondary)] font-medium">
                                      {q.name}
                                    </span>
                                    <div className="flex items-center gap-2 font-mono tabular-nums text-[10.5px]">
                                      {resetStr && (
                                        <span className="inline-flex items-center gap-0.5 text-[var(--text-muted)]">
                                          <Clock className="w-2.5 h-2.5" />
                                          {resetStr}
                                        </span>
                                      )}
                                      <span className="font-semibold" style={{ color: barColor }}>
                                        {rem !== null
                                          ? `${rem}%`
                                          : q.unlimited
                                          ? '∞'
                                          : '—'}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="h-1.5 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                                    <div
                                      className="h-full rounded-full transition-all duration-300"
                                      style={{
                                        width: `${rem !== null ? rem : 100}%`,
                                        background: barColor,
                                      }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {acc.quota_message || 'Connected — live quota window unavailable.'}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* API Key / Provider Metadata */}
                {selectedItem.providerMeta && (
                  <div className="p-3 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2 text-[11.5px]">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                        <KeyRound className="w-3.5 h-3.5" />
                        API Key
                      </span>
                      <span className="font-mono text-[var(--text-primary)]">
                        {selectedItem.providerMeta.primary_key_hint ||
                          (selectedItem.providerMeta.has_primary_key ? 'Configured' : 'OAuth / Local')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                        <Cpu className="w-3.5 h-3.5" />
                        Models Available
                      </span>
                      <span className="font-mono tabular-nums text-[var(--text-primary)]">
                        {selectedItem.providerMeta.models?.length ||
                          selectedItem.providerMeta.synced_count ||
                          selectedItem.providerMeta.seed_models?.length ||
                          0}
                      </span>
                    </div>
                    {selectedItem.providerMeta.base_url && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)] shrink-0">
                          <Sparkles className="w-3.5 h-3.5" />
                          Endpoint
                        </span>
                        <span className="font-mono text-[10.5px] text-[var(--text-secondary)] truncate">
                          {selectedItem.providerMeta.base_url}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50">
                <button
                  type="button"
                  onClick={() => void refetchUsage()}
                  disabled={isRefreshingUsage}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
                >
                  <RefreshCw className={`w-3 h-3 ${isRefreshingUsage ? 'animate-spin' : ''}`} />
                  Refresh Quota
                </button>
                {onOpenGatewayProviders && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(null);
                      onOpenGatewayProviders();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-[7px] text-[11.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                  >
                    Manage Provider
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};
