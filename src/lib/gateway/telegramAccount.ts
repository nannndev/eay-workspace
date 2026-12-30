import type { GatewayConfig } from '../../types/gateway';
import { gwFetch } from './http';

export type TelegramChatKind = 'private' | 'bot' | 'group' | 'channel';

export interface TelegramChat {
  id: string;
  name: string;
  kind: TelegramChatKind;
  /** Unix seconds of the newest message. */
  last_active: number | null;
  /** You created it; the gateway never leaves these. */
  owner: boolean;
  archived: boolean;
  folders: number[];
}

export interface TelegramChatList {
  chats: TelegramChat[];
  folders: { id: number; name: string }[];
}

interface NotRemoved {
  id: string;
  name: string;
  reason: string;
}

export interface TelegramCleanup {
  running: boolean;
  total: number;
  removed: number;
  skipped: NotRemoved[];
  failed: NotRemoved[];
  /** Telegram asked for a pause until this Unix time. */
  waiting_until: number | null;
  /** Why it stopped before the end. */
  stopped: string | null;
}

export interface TelegramAccountStatus {
  connected: boolean;
  name: string | null;
  login_step: 'code' | 'password' | null;
  password_hint: string | null;
  job: TelegramCleanup | null;
}

export interface TelegramFolderEdit {
  /** An existing folder; without it `name` finds or makes one. */
  id?: number;
  name?: string;
  add?: string[];
  remove?: string[];
}

const PATH = '/gateway/integrations/telegram-account';

const send = <T>(config: GatewayConfig, method: string, path: string, body?: unknown) =>
  gwFetch<T>(config, `${PATH}${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export const getTelegramAccount = (config: GatewayConfig) => gwFetch<TelegramAccountStatus>(config, PATH);

export const startTelegramLogin = (config: GatewayConfig, login: { api_id: number; api_hash: string; phone: string }) =>
  send<TelegramAccountStatus>(config, 'POST', '/login', login);

export const submitTelegramCode = (config: GatewayConfig, code: string) =>
  send<TelegramAccountStatus>(config, 'POST', '/login/code', { code });

export const submitTelegramPassword = (config: GatewayConfig, password: string) =>
  send<TelegramAccountStatus>(config, 'POST', '/login/password', { password });

export const cancelTelegramLogin = (config: GatewayConfig) => send<TelegramAccountStatus>(config, 'DELETE', '/login');

export const disconnectTelegramAccount = (config: GatewayConfig) =>
  send<{ connected: false; warning: string | null }>(config, 'DELETE', '');

export const listTelegramChats = (config: GatewayConfig, refresh = false) =>
  gwFetch<TelegramChatList>(config, `${PATH}/chats${refresh ? '?refresh=true' : ''}`);

export const removeTelegramChats = (config: GatewayConfig, chatIds: string[]) =>
  send<TelegramAccountStatus>(config, 'POST', '/cleanup', { chat_ids: chatIds });

export const stopTelegramCleanup = (config: GatewayConfig) => send<TelegramAccountStatus>(config, 'DELETE', '/cleanup');

export const editTelegramFolder = (config: GatewayConfig, edit: TelegramFolderEdit) =>
  send<TelegramChatList>(config, 'POST', '/folders', edit);

export const deleteTelegramFolder = (config: GatewayConfig, id: number) =>
  send<TelegramChatList>(config, 'DELETE', `/folders/${id}`);

export interface TelegramChatFilter {
  /** Words separated by commas; a name matches when it contains any of them. */
  query: string;
  kind: TelegramChatKind | '';
  /** A folder id, `none` for chats in no folder, or empty for all. */
  folder: string;
  /** Only chats without a message for this many days; 0 for all. */
  inactiveDays: number;
}

export function filterTelegramChats(chats: TelegramChat[], filter: TelegramChatFilter, now = Date.now()): TelegramChat[] {
  const words = filter.query.toLowerCase().split(',').map((w) => w.trim()).filter(Boolean);
  const before = now / 1000 - filter.inactiveDays * 86_400;
  return chats.filter((chat) => {
    const name = chat.name.toLowerCase();
    return (
      (words.length === 0 || words.some((w) => name.includes(w))) &&
      (!filter.kind || chat.kind === filter.kind) &&
      (!filter.folder || (filter.folder === 'none' ? chat.folders.length === 0 : chat.folders.includes(Number(filter.folder)))) &&
      // An unknown date is not proof that a chat is quiet.
      (!filter.inactiveDays || (chat.last_active !== null && chat.last_active <= before))
    );
  });
}
