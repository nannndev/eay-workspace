import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GatewayProvider } from './hooks/gateway/useGatewayConnection';
import App from './App.tsx';
import './index.css';
import { loadGatewayConfig } from './lib/workspace/workspaceStore';
import { hydrateWorkspacePrefs } from './lib/workspace/prefSync';
import { installTauriExternalLinkBridge } from './lib/tauri';

installTauriExternalLinkBridge();

// The gateway is local; refetch on focus keeps lists fresh without polling, retry once for blips.
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: 1 } },
});

// Pull user prefs (project order, templates, themes…) from the gateway DB before first render so
// every load*() initializer sees them; give up quickly when the gateway is offline.
const BOOT_SYNC_TIMEOUT_MS = 1200;
await Promise.race([
  hydrateWorkspacePrefs(loadGatewayConfig()).catch(() => []),
  new Promise((resolve) => setTimeout(resolve, BOOT_SYNC_TIMEOUT_MS)),
]);

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <GatewayProvider>
      {/* HashRouter: the bundle is served statically with no index.html fallback. Use
          BrowserRouter only if the host rewrites unknown paths. */}
      <HashRouter useTransitions={false}>
        <App />
      </HashRouter>
    </GatewayProvider>
  </QueryClientProvider>
);
