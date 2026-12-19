import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RefreshCw,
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
import {
  computeQuotaRemaining,
  ProviderFooterItem,
  ringColorFor,
} from '../../../lib/layout/providerQuotaFooterBarQuota';
import { QuotaCircle } from './ProviderQuotaFooterBarCircle';
import { ProviderQuotaFooterBarCompact } from './ProviderQuotaFooterBarCompact';
import { ProviderQuotaFooterBarDetailModal } from './ProviderQuotaFooterBarDetailModal';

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
        <ProviderQuotaFooterBarCompact
          items={items}
          isConnected={isConnected}
          tightestItem={tightestItem}
          compactRingColor={compactRingColor}
          compactSummaryLabel={compactSummaryLabel}
          popoverOpen={popoverOpen}
          setPopoverOpen={setPopoverOpen}
          compactBtnRef={compactBtnRef}
          setSelectedId={setSelectedId}
          refetchUsage={refetchUsage}
          isRefreshingUsage={isRefreshingUsage}
          onOpenGatewayProviders={onOpenGatewayProviders}
        />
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

      <ProviderQuotaFooterBarDetailModal
        selectedItem={selectedItem}
        setSelectedId={setSelectedId}
        refetchUsage={refetchUsage}
        isRefreshingUsage={isRefreshingUsage}
        onOpenGatewayProviders={onOpenGatewayProviders}
      />
    </>
  );
};
