// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { TelegramAccountPanel } from './TelegramAccountPanel';
import { filterTelegramChats, TelegramAccountStatus, TelegramChat, TelegramChatList } from '../../../lib/gateway';
import { mockGateway, renderWithGateway } from '../../../test/render';

afterEach(cleanup);

const API = '/gateway/integrations/telegram-account';
const signedOut: TelegramAccountStatus = { connected: false, name: null, login_step: null, password_hint: null, job: null };
const signedIn: TelegramAccountStatus = { ...signedOut, connected: true, name: 'Test User' };
const chat = (id: string, name: string, extra: Partial<TelegramChat> = {}): TelegramChat => ({
  id,
  name,
  kind: 'group',
  last_active: 1_700_000_000,
  owner: false,
  archived: false,
  folders: [],
  ...extra,
});
const list: TelegramChatList = {
  chats: [
    chat('c1', 'Slot Gacor', { kind: 'channel', folders: [2] }),
    chat('g2', 'Promo Maxwin'),
    chat('u3', 'Budi', { kind: 'private', last_active: null }),
    chat('c4', 'My group', { owner: true }),
  ],
  folders: [{ id: 2, name: 'Spam' }],
};

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('filterTelegramChats', () => {
  const all = { query: '', kind: '', folder: '', inactiveDays: 0 } as const;
  const names = (filter: Partial<Parameters<typeof filterTelegramChats>[1]>) =>
    filterTelegramChats(list.chats, { ...all, ...filter }, 1_700_000_000_000 + 40 * 86_400_000).map((c) => c.id);

  it('matches any of the words, and combines with type, folder and age', () => {
    expect(names({})).toEqual(['c1', 'g2', 'u3', 'c4']);
    expect(names({ query: 'SLOT, promo,' })).toEqual(['c1', 'g2']);
    expect(names({ query: 'slot, promo', kind: 'group' })).toEqual(['g2']);
    expect(names({ folder: '2' })).toEqual(['c1']);
    expect(names({ folder: 'none' })).toEqual(['g2', 'u3', 'c4']);
    expect(names({ inactiveDays: 30 })).toEqual(['c1', 'g2', 'c4']);
    expect(names({ inactiveDays: 90 })).toEqual([]);
  });
});

describe('TelegramAccountPanel', () => {
  it('signs in with the phone number, the code and the two-step password', async () => {
    let status = signedOut;
    const step = (next: TelegramAccountStatus) => () => {
      status = next;
      return { body: next };
    };
    const calls = mockGateway({
      [`GET ${API}`]: () => ({ body: status }),
      [`POST ${API}/login`]: step({ ...signedOut, login_step: 'code' }),
      [`POST ${API}/login/code`]: step({ ...signedOut, login_step: 'password', password_hint: 'first pet' }),
      [`POST ${API}/login/password`]: step(signedIn),
      [`GET ${API}/chats`]: { body: list },
    });
    renderWithGateway(<TelegramAccountPanel />);
    await screen.findByLabelText('API ID');
    type('API ID', '42x42');
    type('API hash', ' abc ');
    type('Phone number', '+628123');
    fireEvent.click(button('Send code'));
    await screen.findByLabelText('Code from Telegram');
    type('Code from Telegram', '12345');
    fireEvent.click(button('Sign in'));
    expect(await screen.findByText(/first pet/)).toBeTruthy();
    const password = screen.getByLabelText<HTMLInputElement>('Two-step password');
    expect([password.type, password.value]).toEqual(['password', '']);
    type('Two-step password', 'pw');
    fireEvent.click(button('Sign in'));
    expect(await screen.findByText('Slot Gacor')).toBeTruthy();
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([
      { api_id: 4242, api_hash: 'abc', phone: '+628123' },
      { code: '12345' },
      { password: 'pw' },
    ]);
  });

  it('removes the selected chats only after a confirmation that names them', async () => {
    const calls = mockGateway({
      [`GET ${API}`]: { body: signedIn },
      [`GET ${API}/chats`]: { body: list },
      [`POST ${API}/cleanup`]: { body: signedIn },
    });
    renderWithGateway(<TelegramAccountPanel />);
    fireEvent.click(await screen.findByLabelText('Select all 4 chats of this filter'));
    type('Search chats', 'slot');
    expect(screen.getByText('4 selected, 3 not shown by this filter')).toBeTruthy();
    fireEvent.click(button('Leave or delete…'));
    const confirm = within(screen.getByRole('group', { name: 'Confirm' }));
    expect(confirm.getByText(/Leave 2 groups and channels and delete 1 private or bot chat\?/)).toBeTruthy();
    expect(confirm.getByText(/1 chat you own will be kept/)).toBeTruthy();
    expect(confirm.getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Slot Gacor', 'Promo Maxwin', 'Budi']);
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
    fireEvent.click(button('Remove 3 chats'));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ chat_ids: ['c1', 'g2', 'u3', 'c4'] }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Confirm' })).toBeNull());
  });

  it('does not offer to leave chats the user owns', async () => {
    mockGateway({ [`GET ${API}`]: { body: signedIn }, [`GET ${API}/chats`]: { body: list } });
    renderWithGateway(<TelegramAccountPanel />);
    fireEvent.click(await screen.findByLabelText('Select My group'));
    expect(button('Leave or delete…').disabled).toBe(true);
  });

  it('puts chats in a folder and keeps the selection when that fails', async () => {
    let fail = true;
    const onNotice = vi.fn();
    const calls = mockGateway({
      [`GET ${API}`]: { body: signedIn },
      [`GET ${API}/chats`]: { body: list },
      [`POST ${API}/folders`]: () =>
        fail ? { status: 400, body: { error: { message: 'This folder is full.' } } } : { body: list },
    });
    renderWithGateway(<TelegramAccountPanel onNotice={onNotice} />);
    fireEvent.click(await screen.findByLabelText('Select Budi'));
    type('Folder name', 'Friends');
    fireEvent.click(button('Add to folder'));
    await waitFor(() => expect(onNotice).toHaveBeenCalledWith(expect.stringContaining('This folder is full.')));
    expect(screen.getByText('1 selected')).toBeTruthy();
    fail = false;
    fireEvent.click(button('Add to folder'));
    expect(await screen.findByText('4 chats')).toBeTruthy();
    expect(calls.filter((c) => c.method === 'POST')[1].body).toEqual({ name: 'Friends', add: ['u3'] });
  });

  it('shows the progress of a clean-up and can stop it', async () => {
    const job = {
      running: true,
      total: 5,
      removed: 2,
      skipped: [],
      failed: [{ id: 'g9', name: 'Old group', reason: 'Telegram refused this.' }],
      waiting_until: 1_700_000_000,
      stopped: null,
    };
    const calls = mockGateway({
      [`GET ${API}`]: { body: { ...signedIn, job } },
      [`GET ${API}/chats`]: { body: list },
      [`DELETE ${API}/cleanup`]: { body: { ...signedIn, job: { ...job, running: false, waiting_until: null, stopped: 'Stopped by you.' } } },
    });
    renderWithGateway(<TelegramAccountPanel />);
    expect(await screen.findByText('Cleaning up: 3 of 5')).toBeTruthy();
    expect(screen.getByText(/asked for a pause/)).toBeTruthy();
    expect(screen.getByText(/Old group: Telegram refused this/)).toBeTruthy();
    fireEvent.click(button('Stop'));
    expect(await screen.findByText('Stopped by you.')).toBeTruthy();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
  });
});
