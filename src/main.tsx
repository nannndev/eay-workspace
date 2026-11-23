import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GatewayProvider } from './hooks/gateway/useGatewayConnection';
import App from './App.tsx';
import './index.css';

// The gateway is local; refetch on focus keeps lists fresh without polling, retry once for blips.
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: 1 } },
});

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <GatewayProvider>
      {/* HashRouter: the bundle is served statically with no index.html fallback. Use
          BrowserRouter only if the host rewrites unknown paths. */}
      <HashRouter>
        <App />
      </HashRouter>
    </GatewayProvider>
  </QueryClientProvider>
);
