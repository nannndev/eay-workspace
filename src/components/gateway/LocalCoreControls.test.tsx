// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithGateway } from '../../test/render';
import { emitToast } from '../../hooks/ui/useToast';
import { checkLocalCoreUpdate, localCoreStartAtLogin, updateLocalCore } from '../../lib/tauri';
import { LocalCoreControls } from './LocalCoreControls';

vi.mock('../../lib/tauri', async (original) => ({
  ...(await original<typeof import('../../lib/tauri')>()),
  localCoreStartAtLogin: vi.fn(),
  checkLocalCoreUpdate: vi.fn(async () => null),
  updateLocalCore: vi.fn(),
}));
vi.mock('../../hooks/ui/useToast', async (original) => ({
  ...(await original<typeof import('../../hooks/ui/useToast')>()),
  emitToast: vi.fn(),
}));

async function show(startsAtLogin: boolean, checkLocalCore = vi.fn(async () => null)) {
  vi.mocked(localCoreStartAtLogin).mockImplementation(async (enable) => enable ?? startsAtLogin);
  renderWithGateway(<LocalCoreControls />, {
    connection: {
      checkLocalCore,
      localCore: {
        state: 'running',
        url: 'http://127.0.0.1:20129',
        running_version: '0.20.0',
        installed_version: '0.20.0',
        error: null,
        old_data_dir: null,
      },
    },
  });
  return screen.findByRole<HTMLInputElement>('checkbox', { name: /when I log in/ });
}

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

it('asks before turning off start at login, because that can stop running agents', async () => {
  const box = await show(true);
  await userEvent.click(box);
  expect(screen.getByRole('alertdialog').textContent).toContain('Agents that are running are cut off');
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(localCoreStartAtLogin).not.toHaveBeenCalledWith(false);
  expect(box.checked).toBe(true);

  await userEvent.click(box);
  await userEvent.click(screen.getByRole('button', { name: 'Turn off anyway' }));
  expect(localCoreStartAtLogin).toHaveBeenCalledWith(false);
  expect(box.checked).toBe(false);
});

it('turns start at login on without asking', async () => {
  const box = await show(false);
  await userEvent.click(box);
  expect(localCoreStartAtLogin).toHaveBeenCalledWith(true);
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

it('says nothing about updates when eay-core is up to date', async () => {
  await show(false);
  expect(checkLocalCoreUpdate).toHaveBeenCalled();
  expect(screen.queryByText(/is available/)).toBeNull();
});

it('offers a newer eay-core and installs it only after a click', async () => {
  vi.mocked(checkLocalCoreUpdate).mockResolvedValueOnce({ version: '0.20.1', homebrew: false });
  const checkLocalCore = vi.fn(async () => null);
  await show(false, checkLocalCore);
  expect((await screen.findByText(/is available/)).textContent).toBe(
    'eay-core 0.20.1 is available (installed: 0.20.0).'
  );
  expect(updateLocalCore).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Update eay-core' }));
  expect(updateLocalCore).toHaveBeenCalledTimes(1);
  expect(checkLocalCore).toHaveBeenCalled();
  expect(emitToast).toHaveBeenCalledWith(expect.stringContaining('0.20.1 is installed'), 'success');
});

it('shows why an update failed', async () => {
  vi.mocked(checkLocalCoreUpdate).mockResolvedValueOnce({ version: '0.20.1', homebrew: false });
  vi.mocked(updateLocalCore).mockRejectedValueOnce('could not reach GitHub');
  await show(false);
  await userEvent.click(await screen.findByRole('button', { name: 'Update eay-core' }));
  expect(emitToast).toHaveBeenCalledWith('could not reach GitHub', 'error');
});

it('names the brew command for a Homebrew install', async () => {
  vi.mocked(checkLocalCoreUpdate).mockResolvedValueOnce({ version: '0.20.1', homebrew: true });
  await show(false);
  expect(await screen.findByText('brew upgrade nannndev/tap/eay-gateway')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Update eay-core' })).toBeNull();
});
