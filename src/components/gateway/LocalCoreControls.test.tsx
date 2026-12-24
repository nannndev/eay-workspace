// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithGateway } from '../../test/render';
import { localCoreStartAtLogin } from '../../lib/tauri';
import { LocalCoreControls } from './LocalCoreControls';

vi.mock('../../lib/tauri', async (original) => ({
  ...(await original<typeof import('../../lib/tauri')>()),
  localCoreStartAtLogin: vi.fn(),
}));

async function show(startsAtLogin: boolean) {
  vi.mocked(localCoreStartAtLogin).mockImplementation(async (enable) => enable ?? startsAtLogin);
  renderWithGateway(<LocalCoreControls />, {
    connection: {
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
