// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ensureLocalCore, isTauriDesktop, type LocalCore } from '../../lib/tauri';
import { loadGatewayConfig, saveGatewayConfig } from '../../lib/workspace/workspaceStore';
import { mockGateway } from '../../test/render';
import { GatewayProvider, useGateway } from './useGatewayConnection';

vi.mock('../../lib/tauri', async (original) => ({
  ...(await original<typeof import('../../lib/tauri')>()),
  isTauriDesktop: vi.fn(() => true),
  ensureLocalCore: vi.fn(),
  getLocalEnvAdminToken: vi.fn(async () => null),
}));

const MISSING: LocalCore = {
  state: 'install',
  url: 'http://127.0.0.1:20129',
  running_version: null,
  installed_version: null,
  error: null,
  old_data_dir: null,
};

function Probe() {
  const gw = useGateway();
  return <output>{`${gw.config.baseUrl} ${gw.localCore?.state ?? 'none'}`}</output>;
}

async function start(baseUrl: string, extra?: React.ReactNode) {
  saveGatewayConfig({ ...loadGatewayConfig(), baseUrl });
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <GatewayProvider>
          <Probe />
          {extra}
        </GatewayProvider>
      </QueryClientProvider>
    );
  });
}

beforeEach(() => {
  localStorage.clear();
  vi.mocked(isTauriDesktop).mockReturnValue(true);
  vi.mocked(ensureLocalCore).mockReset().mockResolvedValue(MISSING);
  mockGateway({});
});
afterEach(cleanup);

it('looks for the local core at start and reports a missing one', async () => {
  await start('http://127.0.0.1:20129');
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain(' install'));
});

it('never needs a local core for a remote gateway', async () => {
  await start('https://gateway.example.com');
  expect(ensureLocalCore).not.toHaveBeenCalled();
  expect(screen.getByRole('status').textContent).toBe('https://gateway.example.com none');
});

it('moves a saved fallback port of an older version back to the shared core', async () => {
  await start('http://127.0.0.1:20133');
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('http://127.0.0.1:20129 '));
  expect(loadGatewayConfig().baseUrl).toBe('http://127.0.0.1:20129');
});

it('shares a check that is still running instead of queueing another', async () => {
  let finish = (_: LocalCore) => {};
  vi.mocked(ensureLocalCore).mockImplementation(() => new Promise((resolve) => (finish = resolve)));
  let check: () => Promise<LocalCore | null> = async () => null;
  function Grab() {
    check = useGateway().checkLocalCore;
    return null;
  }
  await start('http://127.0.0.1:20129', <Grab />);
  const both = Promise.all([check(), check()]);
  expect(ensureLocalCore).toHaveBeenCalledTimes(1);
  await act(async () => finish(MISSING));
  expect(await both).toEqual([MISSING, MISSING]);
  void check();
  expect(ensureLocalCore).toHaveBeenCalledTimes(2);
  await act(async () => finish(MISSING));
});
