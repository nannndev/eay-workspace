import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { gwKey, useTelegramStatus } from '../../hooks/gateway/gatewayQueries';
import {
  connectTelegram,
  createTelegramPairLink,
  disconnectTelegram,
  setTelegramNotify,
  TelegramStatus,
} from '../../lib/gateway';
import { openExternalUrl } from '../../lib/tauri';

const PRIMARY =
  'px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-medium bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-50';
const SECONDARY =
  'px-3 py-1.5 rounded-[var(--radius-sm)] text-xs border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50';
const CARD = 'p-3.5 rounded-[10px] bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)]';
const TEXT = 'text-[11.5px] text-[var(--text-secondary)] m-0';

interface TelegramPanelProps {
  onNotice?: (msg: string) => void;
}

/** Connects a Telegram bot to the gateway and links it to one Telegram account. */
export const TelegramPanel: React.FC<TelegramPanelProps> = ({ onNotice }) => {
  const { config } = useGateway();
  const queryClient = useQueryClient();
  const { data: status, error } = useTelegramStatus();
  const [token, setToken] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  /** Runs one change and shows the status it returns; false when it failed. */
  const apply = async (change: () => Promise<TelegramStatus & { pair_link?: string }>, done?: string) => {
    setBusy(true);
    try {
      const { pair_link, ...next } = await change();
      if (pair_link) setLink(pair_link);
      // A status request already on its way would put the old state back.
      await queryClient.cancelQueries({ queryKey: gwKey(config, 'telegram') });
      queryClient.setQueryData(gwKey(config, 'telegram'), next);
      if (done) onNotice?.(done);
      return true;
    } catch (e) {
      onNotice?.(`Telegram failed: ${e instanceof Error ? e.message : String(e)}`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!status) {
    return (
      <p className="text-xs text-[var(--text-muted)]">
        {error ? `Could not read the Telegram settings: ${error.message}` : 'Connect to the gateway to set up Telegram.'}
      </p>
    );
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      onNotice?.('Link copied');
    } catch {
      onNotice?.('Copy failed. Select the link and copy it yourself.');
    }
  };

  return (
    <section className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
      <div className="flex items-center gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <Send className="w-5 h-5 text-[var(--text-secondary)] shrink-0" aria-hidden />
        <div>
          <h3 className="text-[13.5px] font-semibold text-[var(--text-primary)] m-0">
            Telegram{status.bot_username ? ` · @${status.bot_username}` : ''}
          </h3>
          <p className="text-[11.5px] text-[var(--text-muted)] m-0">
            Chat with your agents, approve their actions and hear when a ticket is done, from your phone. Works while this
            computer is on.
          </p>
        </div>
      </div>

      {status.error && (
        <p role="alert" className="text-xs text-[var(--status-err)] m-0">
          {status.error}
        </p>
      )}

      {!status.connected && (
        <form
          className={`${CARD} grid gap-3`}
          onSubmit={(e) => {
            e.preventDefault();
            void apply(() => connectTelegram(config, token), 'Bot connected. Now link your account.').then((ok) => ok && setToken(''));
          }}
        >
          <ol className={`${TEXT} pl-4 list-decimal`}>
            <li>
              In Telegram, open{' '}
              <a href="https://t.me/BotFather" target="_blank" rel="noreferrer" className="text-[var(--accent)]">
                @BotFather
              </a>{' '}
              and send /newbot.
            </li>
            <li>Paste the token it gives you here.</li>
          </ol>
          <div className="flex gap-2">
            <input
              type="password"
              autoComplete="off"
              aria-label="Bot token"
              placeholder="123456:ABC…"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="flex-1 min-w-0 px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
            <button type="submit" disabled={busy || !token.trim()} className={PRIMARY}>
              {busy ? 'Connecting…' : 'Connect'}
            </button>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] m-0">
            The token is stored encrypted on this computer. Telegram can read bot chats: they are not end-to-end encrypted.
          </p>
        </form>
      )}

      {status.connected && (
        <div className={`${CARD} grid gap-3`}>
          <p className={TEXT}>
            {status.linked ? (
              <>
                Linked to <strong className="text-[var(--text-primary)]">{status.linked_name}</strong>. Messages from anyone else
                are ignored.
              </>
            ) : (
              'Almost done: link your own Telegram account, so nobody else can use the bot.'
            )}
          </p>
          {link && status.pairing ? (
            <>
              <p className={TEXT}>
                Open this link and press Start in Telegram. It works once; do not share it.
              </p>
              <code className="block text-[11px] break-all select-all text-[var(--text-primary)]">{link}</code>
              <div className="flex gap-2">
                <button type="button" onClick={() => void openExternalUrl(link)} className={PRIMARY}>
                  Open Telegram
                </button>
                <button type="button" onClick={() => void copyLink()} className={SECONDARY}>
                  Copy link
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void apply(() => createTelegramPairLink(config))}
              className={`justify-self-start ${status.linked ? SECONDARY : PRIMARY}`}
            >
              {status.linked ? 'Link another account' : 'Create link'}
            </button>
          )}
        </div>
      )}

      {status.connected && (
        <label className={`${CARD} flex items-center justify-between gap-4 cursor-pointer`}>
          <span>
            <span className="text-[12.5px] font-semibold text-[var(--text-primary)] block">Notify me about work from this app</span>
            <span className="text-[11.5px] text-[var(--text-muted)] block">
              Approvals and finished or failed tickets. Chats you start in Telegram always report there.
            </span>
          </span>
          <input
            type="checkbox"
            checked={status.notify}
            disabled={busy}
            onChange={(e) => {
              const notify = e.target.checked;
              void apply(() => setTelegramNotify(config, notify));
            }}
            className="accent-[var(--accent)] w-4 h-4 shrink-0"
          />
        </label>
      )}

      {status.connected && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {confirming && <p className={`${TEXT} mr-auto`}>The gateway forgets the token. The bot itself stays in Telegram.</p>}
          {confirming && (
            <button type="button" onClick={() => setConfirming(false)} className={SECONDARY}>
              Cancel
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (!confirming) return setConfirming(true);
              setConfirming(false);
              setLink('');
              void apply(() => disconnectTelegram(config), 'Telegram disconnected');
            }}
            className={
              confirming
                ? 'px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-medium bg-[var(--status-err)] text-white'
                : SECONDARY
            }
          >
            {confirming ? 'Disconnect now' : 'Disconnect'}
          </button>
        </div>
      )}
    </section>
  );
};
