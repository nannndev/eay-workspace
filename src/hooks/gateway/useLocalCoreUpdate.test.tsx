// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, waitFor } from '@testing-library/react';
import { renderWithGateway } from '../../test/render';
import { checkLocalCoreUpdate, type LocalCore } from '../../lib/tauri';
import { emitToast } from '../ui/useToast';
import { useLocalCoreUpdateNotice } from './useLocalCoreUpdate';

vi.mock('../../lib/tauri', async (original) => ({
  ...(await original<typeof import('../../lib/tauri')>()),
  checkLocalCoreUpdate: vi.fn(),
}));
vi.mock('../ui/useToast', async (original) => ({
  ...(await original<typeof import('../ui/useToast')>()),
  emitToast: vi.fn(),
}));

function Notice() {
  useLocalCoreUpdateNotice();
  return null;
}

const show = (patch: Partial<LocalCore> | null) =>
  renderWithGateway(<Notice />, {
    connection: {
      localCore: patch && {
        state: 'running',
        url: 'http://127.0.0.1:20129',
        running_version: '0.20.0',
        installed_version: '0.20.0',
        error: null,
        old_data_dir: null,
        ...patch,
      },
    },
  });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});
afterEach(cleanup);

it('mentions each release once', async () => {
  for (const [version, toasts] of [['0.20.1', 1], ['0.20.1', 1], ['0.20.2', 2]] as const) {
    vi.mocked(checkLocalCoreUpdate).mockClear().mockResolvedValue({ version, homebrew: false });
    show({});
    await waitFor(() => expect(checkLocalCoreUpdate).toHaveBeenCalled());
    await waitFor(() => expect(localStorage.getItem('eay_core_update_notice')).toBe(version));
    expect(emitToast).toHaveBeenCalledTimes(toasts);
    cleanup();
  }
});

it('does not ask GitHub for a remote gateway or a core that is not installed here', () => {
  show(null);
  show({ installed_version: null });
  show({ state: 'update' });
  expect(checkLocalCoreUpdate).not.toHaveBeenCalled();
});
