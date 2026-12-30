// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TelegramPanel } from './TelegramPanel';
import { mockGateway, renderWithGateway } from '../../test/render';
import type { TelegramStatus } from '../../lib/gateway';

afterEach(cleanup);

const PATH = '/gateway/integrations/telegram';
const off: TelegramStatus = { connected: false, bot_username: null, linked: false, linked_name: null, pairing: false, notify: false, error: null };
const waiting: TelegramStatus = { ...off, connected: true, bot_username: 'my_bot', pairing: true, notify: true };
const linked: TelegramStatus = { ...waiting, linked: true, linked_name: '@ana', pairing: false };
const pair_link = 'https://t.me/my_bot?start=abc';

describe('TelegramPanel', () => {
  it('connects a bot and shows the one-time link until an account is linked', async () => {
    let now = off;
    const calls = mockGateway({
      [`GET ${PATH}`]: () => ({ body: now }),
      [`POST ${PATH}/connect`]: () => {
        now = waiting;
        return { body: { ...waiting, pair_link } };
      },
    });
    renderWithGateway(<TelegramPanel />);
    await userEvent.type(await screen.findByLabelText('Bot token'), '1:abc');
    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByText(pair_link)).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ token: '1:abc' });

    now = linked;
    expect(await screen.findByText('@ana', {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByText(pair_link)).toBeNull();
  }, 10_000);

  it('shows why a token is refused and keeps it for another try', async () => {
    mockGateway({
      [`GET ${PATH}`]: { body: off },
      [`POST ${PATH}/connect`]: { status: 400, body: { detail: 'Telegram does not accept this token.' } },
    });
    const notices: string[] = [];
    renderWithGateway(<TelegramPanel onNotice={(m) => notices.push(m)} />);
    const input = (await screen.findByLabelText('Bot token')) as HTMLInputElement;
    await userEvent.type(input, '1:bad');
    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await waitFor(() => expect(notices.join()).toMatch(/failed: .*does not accept this token/));
    expect(input.value).toBe('1:bad');
  });

  it('changes notifications and asks before disconnecting', async () => {
    const calls = mockGateway({
      [`GET ${PATH}`]: { body: linked },
      [`PATCH ${PATH}`]: { body: { ...linked, notify: false } },
      [`DELETE ${PATH}`]: { body: off },
    });
    renderWithGateway(<TelegramPanel />);
    await userEvent.click(await screen.findByRole('checkbox', { name: /Notify me/ }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ notify: false }));
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect now' }));
    expect(await screen.findByLabelText('Bot token')).toBeTruthy();
  });
});
