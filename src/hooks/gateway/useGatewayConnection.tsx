import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  GatewayConfig,
  GatewayEvent,
  GatewayHealth,
  GatewayLatencySample,
} from '../../types/gateway';
import { appendLiveEvents, getActivitySnapshot, probeGatewayHealth, subscribeGatewayEvents } from '../../lib/gateway';
import { loadGatewayConfig, saveGatewayConfig } from '../../lib/workspace/workspaceStore';
import { gwKey } from './gatewayQueries';
import { hydrateWorkspacePrefs, pauseWorkspacePrefSync } from '../../lib/workspace/prefSync';
import {
  ensureLocalCoreRunning,
  getDesktopAppInfo,
  getLocalEnvAdminToken,
  isTauriDesktop,
} from '../../lib/tauri';

const LOCAL_DEFAULT_CORE_URL_RE = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\]):201(?:29|3[0-9])(?:\/|$)/i;

/**
 * Connection state that isn't request/response shaped, so it lives in context, not the query
 * cache: the saved config, the health heartbeat with its latency history, and the live SSE feed.
 * Resource lists (agents, providers, keys, …) are TanStack queries in `gatewayQueries.ts`.
 */
export interface GatewayConnection {
  config: GatewayConfig;
  saveConfig: (next: GatewayConfig) => void;
  health: GatewayHealth;
  isConnected: boolean;
  latencyHistory: GatewayLatencySample[];
  lastHeartbeatTs: number;
  liveEvents: GatewayEvent[];
  ping: () => Promise<void>;
  /** Re-probe health and refetch every gateway query. */
  refresh: () => Promise<void>;
}

export const GatewayContext = createContext<GatewayConnection | null>(null);

export function useGateway(): GatewayConnection {
  const ctx = useContext(GatewayContext);
  if (!ctx) throw new Error('useGateway must be used inside <GatewayProvider>');
  return ctx;
}

export function useOptionalGateway(): GatewayConnection | null {
  return useContext(GatewayContext);
}

export function GatewayProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [config, setConfig] = useState<GatewayConfig>(() => loadGatewayConfig());
  const [health, setHealth] = useState<GatewayHealth>({ status: 'offline' });
  const [latencyHistory, setLatencyHistory] = useState<GatewayLatencySample[]>([]);
  const [lastHeartbeatTs, setLastHeartbeatTs] = useState(0);
  const [liveEvents, setLiveEvents] = useState<GatewayEvent[]>([]);
  const isConnected = health.status === 'ok';
  const triedEnvTokenForRef = useRef<string | null>(null);
  const lastEnsureCoreAtRef = useRef<number>(0);
  const bootStartedAtRef = useRef<number>(Date.now());

  // Keep user prefs mirrored to the gateway DB while connected (also covers "offline at boot").
  useEffect(() => {
    if (!isConnected) {
      pauseWorkspacePrefSync();
      return;
    }
    void hydrateWorkspacePrefs(config).catch(() => pauseWorkspacePrefSync());
  }, [isConnected, config]);

  const recordLatencySample = useCallback((sample: GatewayLatencySample) => {
    setLastHeartbeatTs(sample.ts);
    setLatencyHistory((prev) => [...prev, sample].slice(-24));
  }, []);

  const saveConfig = useCallback((next: GatewayConfig) => {
    saveGatewayConfig(next);
    setConfig(next); // query keys include the config, so every list refetches on its own
  }, []);

  // On desktop boot, align local gateway URL with the sidecar's active port (e.g. 20130 fallback
  // when port 20129 is occupied by an older eay-core from another app like OpenNotchi).
  useEffect(() => {
    if (!isTauriDesktop()) return;
    let cancelled = false;
    void getDesktopAppInfo().then((info) => {
      if (cancelled || !info?.core_url) return;
      const target = info.core_url.replace(/\/+$/, '');
      setConfig((prev) => {
        const current = prev.baseUrl.trim().replace(/\/+$/, '');
        if (!LOCAL_DEFAULT_CORE_URL_RE.test(current) || current === target) return prev;
        const next = { ...prev, baseUrl: target };
        saveGatewayConfig(next);
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const ping = useCallback(async () => {
    let result = await probeGatewayHealth(config);
    if (
      (result.status === 'offline' || result.status === 'cors_blocked') &&
      isTauriDesktop() &&
      LOCAL_DEFAULT_CORE_URL_RE.test(config.baseUrl.trim())
    ) {
      const now = Date.now();
      if (now - lastEnsureCoreAtRef.current > 15000) {
        lastEnsureCoreAtRef.current = now;
        const info = await ensureLocalCoreRunning();
        const fallbackUrl = info?.core_url?.replace(/\/+$/, '');
        const currentUrl = config.baseUrl.trim().replace(/\/+$/, '');
        if (fallbackUrl && fallbackUrl !== currentUrl) {
          saveConfig({ ...config, baseUrl: fallbackUrl });
          return;
        }
        if (info?.core_error) {
          result = { ...result, error: info.core_error };
        }
      }
    }
    if (
      result.status === 'unauthorized' &&
      isTauriDesktop() &&
      !config.adminToken.trim() &&
      triedEnvTokenForRef.current !== config.baseUrl &&
      /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?:\/|$)/i.test(config.baseUrl.trim())
    ) {
      triedEnvTokenForRef.current = config.baseUrl;
      const envToken = await getLocalEnvAdminToken();
      if (envToken) {
        saveConfig({ ...config, adminToken: envToken });
        return;
      }
    }
    setHealth(result);
    recordLatencySample({
      ts: Date.now(),
      latencyMs: typeof result.latencyMs === 'number' ? result.latencyMs : null,
      status: result.status,
      source: 'health',
    });
  }, [config, recordLatencySample, saveConfig]);

  const refresh = useCallback(async () => {
    await Promise.all([ping(), queryClient.invalidateQueries({ queryKey: ['gw'] })]);
  }, [ping, queryClient]);

  // Probe right away on config change, then heartbeat: fast boot retry on desktop, slower when idle.
  useEffect(() => {
    ping();
  }, [ping]);
  useEffect(() => {
    const isBootWarmup = !isConnected && isTauriDesktop() && Date.now() - bootStartedAtRef.current < 15000;
    const intervalMs = isConnected ? 6000 : isBootWarmup ? 1500 : 12000;
    const timer = window.setInterval(() => {
      if (!document.hidden) ping();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [ping, isConnected]);

  // Seed the feed from the activity snapshot, then follow /gateway/events while online.
  useEffect(() => {
    if (!isConnected) return;
    let cancelled = false;
    getActivitySnapshot(config)
      .then((snap) => !cancelled && setLiveEvents(snap.events))
      .catch(() => {});
    let pendingEvents: GatewayEvent[] = [];
    let flushTimer: number | null = null;
    const flushEvents = () => {
      flushTimer = null;
      if (pendingEvents.length === 0 || cancelled) return;
      const batch = pendingEvents;
      pendingEvents = [];
      setLiveEvents((prev) => appendLiveEvents(prev, batch));
      setLastHeartbeatTs(Date.now());
    };

    const unsubscribe = subscribeGatewayEvents(config, (evt) => {
      pendingEvents.push(evt);
      if (flushTimer === null) {
        flushTimer = window.setTimeout(flushEvents, 150);
      }
      if (typeof evt.meta?.duration_ms === 'number' && evt.meta.duration_ms > 0) {
        recordLatencySample({
          ts: Date.now(),
          latencyMs: evt.meta.duration_ms,
          status: 'ok',
          source: 'sse',
          agent: evt.agent || undefined,
        });
      }
      if (evt.phase === 'awaiting_approval' || evt.phase === 'approved' || evt.phase === 'denied') {
        queryClient.invalidateQueries({ queryKey: gwKey(config, 'approvals') });
      }
      if (
        evt.phase === 'queued' ||
        evt.phase === 'completed' ||
        evt.phase === 'failed' ||
        evt.phase === 'cancelled' ||
        evt.phase === 'awaiting_approval' ||
        evt.tool === 'eay_delegate' ||
        evt.meta?.tool === 'eay_delegate'
      ) {
        queryClient.invalidateQueries({ queryKey: gwKey(config, 'subagentTree') });
      }
    });
    return () => {
      cancelled = true;
      if (flushTimer !== null) window.clearTimeout(flushTimer);
      unsubscribe();
    };
  }, [isConnected, config, recordLatencySample, queryClient]);

  const value = useMemo(
    () => ({
      config,
      saveConfig,
      health,
      isConnected,
      latencyHistory,
      lastHeartbeatTs,
      liveEvents,
      ping,
      refresh,
    }),
    [config, saveConfig, health, isConnected, latencyHistory, lastHeartbeatTs, liveEvents, ping, refresh]
  );

  return <GatewayContext.Provider value={value}>{children}</GatewayContext.Provider>;
}
