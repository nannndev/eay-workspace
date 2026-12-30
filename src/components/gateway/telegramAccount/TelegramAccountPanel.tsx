import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { MessagesSquare, RefreshCw } from 'lucide-react';
import { useGateway } from '../../../hooks/gateway/useGatewayConnection';
import { gwKey, useTelegramAccount, useTelegramChats } from '../../../hooks/gateway/gatewayQueries';
import {
  deleteTelegramFolder,
  disconnectTelegramAccount,
  editTelegramFolder,
  listTelegramChats,
  removeTelegramChats,
  stopTelegramCleanup,
  TelegramAccountStatus,
  TelegramChatList,
  TelegramCleanup,
} from '../../../lib/gateway';
import { CARD, DANGER, SECONDARY, TEXT } from './styles';
import { TelegramChats } from './TelegramChats';
import { TelegramLogin } from './TelegramLogin';

const CleanupProgress: React.FC<{ job: TelegramCleanup; onStop: () => void }> = ({ job, onStop }) => {
  const done = job.removed + job.failed.length;
  return (
    <div className={`${CARD} grid gap-2`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-[var(--text-primary)] m-0" role="status">
          {job.running ? `Cleaning up: ${done} of ${job.total}` : `Last clean-up: ${job.removed} of ${job.total} removed`}
        </p>
        {job.running && (
          <button type="button" onClick={onStop} className={SECONDARY}>
            Stop
          </button>
        )}
      </div>
      {job.running && (
        <div aria-hidden className="h-1.5 rounded-full bg-[var(--border-subtle)] overflow-hidden">
          <div className="h-full bg-[var(--accent)] transition-[width]" style={{ width: `${(100 * done) / job.total}%` }} />
        </div>
      )}
      {job.waiting_until && (
        <p className={TEXT}>
          Telegram asked for a pause. It goes on at {new Date(job.waiting_until * 1000).toLocaleTimeString(undefined, { timeStyle: 'short' })}.
        </p>
      )}
      {job.stopped && <p className={TEXT}>{job.stopped}</p>}
      {job.skipped.length > 0 && <p className={TEXT}>Kept because you own them: {job.skipped.map((c) => c.name).join(', ')}</p>}
      {job.failed.length > 0 && (
        <ul className={`${TEXT} max-h-32 overflow-y-auto pl-4 list-disc`}>
          {job.failed.map((c) => (
            <li key={c.id}>
              {c.name}: {c.reason}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

interface TelegramAccountPanelProps {
  onNotice?: (msg: string) => void;
}

/** The user's own Telegram account: leave groups and channels, delete chats, sort chats into folders. */
export const TelegramAccountPanel: React.FC<TelegramAccountPanelProps> = ({ onNotice }) => {
  const { config } = useGateway();
  const queryClient = useQueryClient();
  const { data: status, error } = useTelegramAccount();
  const chats = useTelegramChats(status?.connected === true);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const statusKey = gwKey(config, 'telegramAccount');
  const chatsKey = gwKey(config, 'telegramChats');

  // The gateway drops each removed chat from its list; read that again as the clean-up goes on.
  const removed = status?.job?.removed;
  useEffect(() => {
    if (removed) void queryClient.invalidateQueries({ queryKey: gwKey(config, 'telegramChats') });
  }, [removed, config, queryClient]);

  /** Runs one change and keeps what it returns under `key`; false when it failed. */
  const run = async <T,>(key: readonly unknown[], change: () => Promise<T>, done?: string) => {
    setBusy(true);
    try {
      const next = await change();
      // A request already on its way would put the old state back.
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData(key, next);
      // Empty takes an earlier error away.
      onNotice?.(done ?? '');
      return true;
    } catch (e) {
      onNotice?.(`Telegram failed: ${e instanceof Error ? e.message : String(e)}`);
      // Telegram may have ended the sign-in.
      void queryClient.invalidateQueries({ queryKey: statusKey });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const applyStatus = (change: () => Promise<TelegramAccountStatus>, done?: string) => run(statusKey, change, done);
  const applyChats = (change: () => Promise<TelegramChatList>, done?: string) => run(chatsKey, change, done);

  if (!status) {
    return (
      <p className="text-xs text-[var(--text-muted)]">
        {error ? `Could not read the Telegram account: ${error.message}` : 'Connect to the gateway to set up Telegram.'}
      </p>
    );
  }

  const disconnect = () => {
    setConfirming(false);
    let note = '';
    void applyStatus(async () => {
      const { warning } = await disconnectTelegramAccount(config);
      queryClient.removeQueries({ queryKey: chatsKey });
      note = warning ?? 'Signed out of Telegram';
      return { connected: false, name: null, login_step: null, password_hint: null, job: null };
    }).then((ok) => ok && onNotice?.(note));
  };

  return (
    <section className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <MessagesSquare className="w-5 h-5 text-[var(--text-secondary)] shrink-0" aria-hidden />
        <div className="flex-1 basis-64">
          <h3 className="text-[13.5px] font-semibold text-[var(--text-primary)] m-0">
            Telegram chats{status.name ? ` · ${status.name}` : ''}
          </h3>
          <p className="text-[11.5px] text-[var(--text-muted)] m-0">
            Leave groups, delete old chats and sort the rest into folders, here or by asking an agent. EAY does not show
            messages to agents and cannot send any.
          </p>
        </div>
        {status.connected && (
          <>
            <button
              type="button"
              disabled={busy || chats.isFetching}
              onClick={() => void applyChats(() => listTelegramChats(config, true))}
              className={`${SECONDARY} inline-flex items-center gap-1.5`}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden />
              Refresh
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirming(true)} className={SECONDARY}>
              Sign out
            </button>
          </>
        )}
      </div>

      {confirming && (
        <div role="group" aria-label="Confirm" className={`${CARD} flex flex-wrap items-center gap-2`}>
          <p className={`${TEXT} mr-auto`}>Sign out? The gateway forgets the sign-in. Your chats stay as they are.</p>
          <button type="button" disabled={busy} onClick={disconnect} className={DANGER}>
            Sign out now
          </button>
          <button type="button" onClick={() => setConfirming(false)} className={SECONDARY}>
            Cancel
          </button>
        </div>
      )}

      {status.job && <CleanupProgress job={status.job} onStop={() => void applyStatus(() => stopTelegramCleanup(config))} />}

      {!status.connected && <TelegramLogin status={status} busy={busy} apply={applyStatus} />}

      {status.connected && chats.isPending && (
        <p className={TEXT} role="status">
          Reading your chat list. A large account takes up to a minute.
        </p>
      )}
      {status.connected && chats.error && !chats.data && (
        <p role="alert" className="text-xs text-[var(--status-err)] m-0">
          {chats.error.message}
        </p>
      )}
      {status.connected && chats.data && (
        <TelegramChats
          list={chats.data}
          busy={busy}
          cleaning={status.job?.running === true}
          onRemove={(ids) => applyStatus(() => removeTelegramChats(config, ids), 'Clean-up started')}
          onEditFolder={(edit) => applyChats(() => editTelegramFolder(config, edit), 'Folder updated')}
          onDeleteFolder={(id) => applyChats(() => deleteTelegramFolder(config, id), 'Folder deleted')}
        />
      )}
    </section>
  );
};
