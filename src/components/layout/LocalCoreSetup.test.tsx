// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithGateway } from '../../test/render';
import type { LocalCore } from '../../lib/tauri';
import { installLocalCore, restartLocalCore, updateLocalCore } from '../../lib/tauri';
import { GatewayContext } from '../../hooks/gateway/useGatewayConnection';
import { emitToast } from '../../hooks/ui/useToast';
import { LocalCoreSetup } from './LocalCoreSetup';

vi.mock('../../lib/tauri', async (original) => ({
  ...(await original<typeof import('../../lib/tauri')>()),
  installLocalCore: vi.fn(),
  updateLocalCore: vi.fn(),
  restartLocalCore: vi.fn(),
}));
vi.mock('../../hooks/ui/useToast', async (original) => ({
  ...(await original<typeof import('../../hooks/ui/useToast')>()),
  emitToast: vi.fn(),
}));

const core = (patch: Partial<LocalCore>): LocalCore => ({
  state: 'install',
  url: 'http://127.0.0.1:20129',
  running_version: null,
  installed_version: null,
  error: null,
  old_data_dir: null,
  ...patch,
});

function show(localCore: LocalCore | null, open = true) {
  const checkLocalCore = vi.fn(async () => localCore);
  const setLocalCoreSetupOpen = vi.fn();
  const onUseRemote = vi.fn();
  renderWithGateway(<LocalCoreSetup onUseRemote={onUseRemote} />, {
    connection: { localCore, checkLocalCore, localCoreSetupOpen: open, setLocalCoreSetupOpen },
  });
  return { checkLocalCore, setLocalCoreSetupOpen, onUseRemote };
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});
afterEach(cleanup);

describe('LocalCoreSetup', () => {
  it('stays away for a running core, a remote gateway, and after it was put aside', () => {
    show(core({ state: 'running' }));
    show(null);
    show(core({}), false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('installs only after a click, without start at login unless it is ticked', async () => {
    vi.mocked(installLocalCore).mockResolvedValue(core({ state: 'running' }));
    const { checkLocalCore } = show(core({}));
    expect(screen.getByText(/installs it as a background service/)).toBeTruthy();
    expect(installLocalCore).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Install eay-core' }));
    expect(vi.mocked(installLocalCore).mock.calls[0][0]).toBe(false);
    expect(checkLocalCore).toHaveBeenCalled();
  });

  it('passes the start at login choice on', async () => {
    vi.mocked(installLocalCore).mockResolvedValue(core({ state: 'running' }));
    show(core({}));
    await userEvent.click(screen.getByRole('checkbox', { name: /when I log in/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Install eay-core' }));
    expect(vi.mocked(installLocalCore).mock.calls[0][0]).toBe(true);
  });

  it('shows the download progress, then the reason of a failure, and retries', async () => {
    let fail = (_: string) => {};
    vi.mocked(installLocalCore).mockImplementation((_login, onProgress) => {
      onProgress(42);
      return new Promise((_, reject) => (fail = reject));
    });
    show(core({}));
    await userEvent.click(screen.getByRole('button', { name: 'Install eay-core' }));
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('42');
    fail('Could not reach GitHub.');
    expect((await screen.findByRole('alert')).textContent).toBe('Could not reach GitHub.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(installLocalCore).toHaveBeenCalledTimes(2);
  });

  it('does not show an old failure for a later problem', async () => {
    vi.mocked(restartLocalCore).mockRejectedValue('Could not find the eay-core on port 20129.');
    const ui = (localCore: LocalCore) => (
      <GatewayContext.Provider value={{ checkLocalCore: async () => localCore, localCore, localCoreSetupOpen: true } as never}>
        <LocalCoreSetup onUseRemote={() => {}} />
      </GatewayContext.Provider>
    );
    const { rerender } = render(ui(core({ state: 'switch', installed_version: '0.20.0' })));
    await userEvent.click(screen.getByRole('button', { name: 'Stop the old one and switch' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Could not find');
    rerender(ui(core({ state: 'running' })));
    rerender(ui(core({ state: 'failed', error: 'eay-core stopped right away.' })));
    expect(screen.getByRole('alert').textContent).toBe('eay-core stopped right away.');
  });

  it('names the brew command instead of updating a Homebrew install', async () => {
    show(core({ state: 'brew', installed_version: '0.18.1' }));
    expect(screen.getByText('brew upgrade nannndev/tap/eay-gateway')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(updateLocalCore).not.toHaveBeenCalled();
  });

  it('warns before it stops a core that another app may use, and takes no for an answer', async () => {
    const { setLocalCoreSetupOpen, onUseRemote } = show(
      core({ state: 'switch', installed_version: '0.20.0', running_version: '0.10.0' })
    );
    expect(screen.getByText(/Another app may be using it/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(setLocalCoreSetupOpen).toHaveBeenCalledWith(false);
    expect(onUseRemote).not.toHaveBeenCalled();
    expect(restartLocalCore).not.toHaveBeenCalled();
  });

  it('leads to the gateway settings for a remote gateway', async () => {
    const { onUseRemote } = show(core({}));
    await userEvent.click(screen.getByRole('button', { name: 'Use a remote gateway' }));
    expect(onUseRemote).toHaveBeenCalled();
  });

  it('mentions older separate data once', () => {
    show(core({ state: 'running', old_data_dir: '/home/u/.eay-gateway-workspace' }));
    cleanup();
    show(core({ state: 'running', old_data_dir: '/home/u/.eay-gateway-workspace' }));
    expect(emitToast).toHaveBeenCalledTimes(1);
    expect(vi.mocked(emitToast).mock.calls[0][0]).toContain('.eay-gateway-workspace');
  });
});
