import type { GatewayConfig } from '../../types/gateway';
import { gwFetch } from './http';

export interface TelegramStatus {
  connected: boolean;
  bot_username: string | null;
  /** A Telegram account is linked; only that account can use the bot. */
  linked: boolean;
  linked_name: string | null;
  /** A one-time link was made and nobody has used it yet. */
  pairing: boolean;
  /** Also report approvals and tickets that were not started from Telegram. */
  notify: boolean;
  error: string | null;
}

/** Whoever opens `pair_link` first controls the bot. The gateway returns it only here. */
export type TelegramStatusWithLink = TelegramStatus & { pair_link: string };

const PATH = '/gateway/integrations/telegram';

export const getTelegramStatus = (config: GatewayConfig) => gwFetch<TelegramStatus>(config, PATH);

export const connectTelegram = (config: GatewayConfig, token: string) =>
  gwFetch<TelegramStatusWithLink>(config, `${PATH}/connect`, { method: 'POST', body: JSON.stringify({ token }) });

export const createTelegramPairLink = (config: GatewayConfig) =>
  gwFetch<TelegramStatusWithLink>(config, `${PATH}/pair`, { method: 'POST' });

export const setTelegramNotify = (config: GatewayConfig, notify: boolean) =>
  gwFetch<TelegramStatus>(config, PATH, { method: 'PATCH', body: JSON.stringify({ notify }) });

export const disconnectTelegram = (config: GatewayConfig) => gwFetch<TelegramStatus>(config, PATH, { method: 'DELETE' });
