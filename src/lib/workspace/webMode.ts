import { GatewayProvider, WorkspaceSession } from '../../types/gateway';

export type WebMode = 'off' | 'web' | 'deep';

/** Search providers the gateway can use with a key (keep in sync with SEARCH_PROVIDERS in eay-core search.rs). */
const KEYED_SEARCH_PROVIDERS = ['tavily', 'exa', 'brave-search', 'serper', 'searxng', 'ollama-search'];

/** Research mode turns web on by default; an explicit toggle wins. */
export function getWebMode(s: Pick<WorkspaceSession, 'webSearch' | 'deepResearch' | 'mode'>): WebMode {
  if (s.deepResearch) return 'deep';
  return (s.webSearch ?? s.mode === 'research') ? 'web' : 'off';
}

export function nextWebMode(mode: WebMode): WebMode {
  return mode === 'off' ? 'web' : mode === 'web' ? 'deep' : 'off';
}

export function webModePatch(mode: WebMode): Pick<WorkspaceSession, 'webSearch' | 'deepResearch'> {
  return { webSearch: mode !== 'off', deepResearch: mode === 'deep' };
}

/** Value for the `x-eay-web-search` header, or undefined to omit it. */
export function webSearchHeader(mode: WebMode): string | undefined {
  return mode === 'deep' ? 'deep' : mode === 'web' ? 'true' : undefined;
}

export function hasKeyedSearchProvider(providers: GatewayProvider[]): boolean {
  return providers.some((p) => p.connected && p.enabled && KEYED_SEARCH_PROVIDERS.includes(p.id));
}
