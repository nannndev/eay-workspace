import React from 'react';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { GatewayConfig } from '../types/gateway';
import { GatewayContext, GatewayConnection } from '../hooks/gateway/useGatewayConnection';

export const TEST_CONFIG: GatewayConfig = { baseUrl: 'http://gw.test', adminToken: '', virtualKey: '' };

type Route = { status?: number; body: unknown };
export type FetchCall = { method: string; path: string; body: unknown };

/**
 * Replace global fetch with a table of `"METHOD /path"` → response. Unknown routes return 404,
 * so a test fails loudly when a component calls something unexpected. Returns the call log.
 */
export function mockGateway(routes: Record<string, Route | ((body: unknown) => Route)>) {
  const calls: FetchCall[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method || 'GET').toUpperCase();
    const body = typeof init?.body === 'string' && init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, path: url.pathname, body });
    const entry = routes[`${method} ${url.pathname}${url.search}`] ?? routes[`${method} ${url.pathname}`];
    const res = typeof entry === 'function' ? entry(body) : entry;
    return new Response(JSON.stringify(res ? res.body : { error: { message: 'not mocked' } }), {
      status: res ? res.status ?? 200 : 404,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return calls;
}

/** Render with a fresh query cache, an online gateway context and a memory router. */
export function renderWithGateway(
  ui: React.ReactElement,
  { route = '/', connection = {} }: { route?: string; connection?: Partial<GatewayConnection> } = {}
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const value: GatewayConnection = {
    config: TEST_CONFIG,
    saveConfig: () => {},
    health: { status: 'ok' },
    isConnected: true,
    latencyHistory: [],
    lastHeartbeatTs: 0,
    liveEvents: [],
    ping: async () => {},
    refresh: () => queryClient.invalidateQueries({ queryKey: ['gw'] }),
    localCore: null,
    checkLocalCore: async () => null,
    localCoreSetupOpen: true,
    setLocalCoreSetupOpen: () => {},
    ...connection,
  };
  return render(
    <QueryClientProvider client={queryClient}>
      <GatewayContext.Provider value={value}>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </GatewayContext.Provider>
    </QueryClientProvider>
  );
}
