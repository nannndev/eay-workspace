import { useEffect, useState } from 'react';
import { Check, Copy, Download, Loader2 } from 'lucide-react';
import { useGateway, type GatewayConnection } from '../../hooks/gateway/useGatewayConnection';
import { emitToast } from '../../hooks/ui/useToast';
import {
  installLocalCore,
  restartLocalCore,
  updateLocalCore,
  type LocalCore,
  type LocalCoreState,
} from '../../lib/tauri';

const BREW_COMMAND = 'brew upgrade nannndev/tap/eay-gateway';
const OLD_DATA_NOTICE_KEY = 'eay_old_core_data_notice';

type SetupState = Exclude<LocalCoreState, 'running'>;

const TEXT: Record<SetupState, { title: string; button: string; body: (core: LocalCore) => string }> = {
  install: {
    title: 'Install eay-core',
    button: 'Install eay-core',
    body: () =>
      'EAY apps on this computer share one local gateway, eay-core. This installs it as a background service (about 65 MB). Accounts and chats from an earlier version are kept.',
  },
  update: {
    title: 'Update eay-core',
    button: 'Update eay-core',
    body: (core) =>
      `eay-core ${core.installed_version} is too old for this version of EAY Workspace. Agents that are running finish first.`,
  },
  brew: {
    title: 'Update eay-core',
    button: 'Check again',
    body: (core) =>
      `eay-core ${core.installed_version ?? ''} is too old for this version of EAY Workspace. It was installed with Homebrew, so update it in a terminal:`,
  },
  switch: {
    title: 'Switch to the newer eay-core',
    button: 'Stop the old one and switch',
    body: (core) =>
      `eay-core ${core.installed_version} is installed, but an older one${core.running_version ? ` (${core.running_version})` : ''} is still running. Another app may be using it. Switching cuts off agents that are running now.`,
  },
  port_in_use: {
    title: 'Port 20129 is in use',
    button: 'Try again',
    body: () => 'Another program uses the port that eay-core needs. Quit that program, then try again.',
  },
  failed: {
    title: 'eay-core did not start',
    button: 'Try again',
    body: () => 'eay-core is installed but could not be started.',
  },
};

/** Whether the setup screen covers the app. */
export function isLocalCoreSetupVisible({
  localCore,
  localCoreSetupOpen,
}: Pick<GatewayConnection, 'localCore' | 'localCoreSetupOpen'>): boolean {
  return Boolean(localCore && localCore.state !== 'running' && localCoreSetupOpen);
}

/**
 * Shown when the local eay-core is missing, too old or not starting. Nothing is installed, updated or
 * stopped until the user clicks. Not shown with a remote gateway URL.
 */
export function LocalCoreSetup({ onUseRemote }: { onUseRemote: () => void }) {
  const { localCore, checkLocalCore, ping, localCoreSetupOpen, setLocalCoreSetupOpen } = useGateway();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startAtLogin, setStartAtLogin] = useState(false);
  const [copied, setCopied] = useState(false);

  const state = localCore?.state;
  const visible = isLocalCoreSetupVisible({ localCore, localCoreSetupOpen });
  const oldDataDir = localCore?.old_data_dir;

  // Once is enough here; the Connection tab keeps showing it.
  useEffect(() => {
    if (!oldDataDir || localStorage.getItem(OLD_DATA_NOTICE_KEY)) return;
    localStorage.setItem(OLD_DATA_NOTICE_KEY, '1');
    emitToast(`Older, separate eay-core data is in ${oldDataDir}. It is no longer used and was not deleted.`);
  }, [oldDataDir]);

  // It belongs to the state it happened in.
  useEffect(() => setError(null), [state]);

  // Another app or a terminal may fix it in the meantime.
  useEffect(() => {
    if (!visible || busy) return;
    const timer = window.setInterval(() => void checkLocalCore(), 5000);
    return () => window.clearInterval(timer);
  }, [visible, busy, checkLocalCore]);

  if (!visible || !localCore) return null;
  const text = TEXT[state as SetupState];

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      let done: LocalCore | null = null;
      if (state === 'install') done = await installLocalCore(startAtLogin, setProgress);
      else if (state === 'update') done = await updateLocalCore();
      else if (state === 'switch') done = await restartLocalCore();
      if (done?.state === 'running' && done.error) emitToast(done.error, 'error');
      await checkLocalCore();
      await ping();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const message = error ?? localCore.error;
  const working =
    progress === null || progress >= 100 ? 'Working…' : `Downloading… ${progress}%`;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[var(--bg-canvas)] p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="local-core-title"
        className="w-full max-w-md space-y-4 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 text-xs text-[var(--text-secondary)] shadow-2xl"
      >
        <h2 id="local-core-title" className="text-base font-semibold text-[var(--text-primary)]">
          {text.title}
        </h2>
        <p className="leading-relaxed">{text.body(localCore)}</p>

        {state === 'install' && localCore.running_version && (
          <p className="leading-relaxed">
            An older eay-core ({localCore.running_version}) is running, probably for another app. It is not
            stopped by the installation.
          </p>
        )}

        {state === 'brew' && (
          <div className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-code)] px-3 py-2 font-mono text-[11px]">
            <span className="break-all">{BREW_COMMAND}</span>
            <button
              type="button"
              aria-label="Copy the command"
              onClick={() => {
                void navigator.clipboard.writeText(BREW_COMMAND);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1600);
              }}
              className="shrink-0 text-[var(--text-primary)] hover:opacity-80"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        )}

        {state === 'install' && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={startAtLogin}
              disabled={busy}
              onChange={(e) => setStartAtLogin(e.target.checked)}
            />
            <span>Also start it when I log in</span>
          </label>
        )}

        {message && !busy && (
          <p
            role="alert"
            className="break-words rounded-[var(--radius-sm)] border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-300"
          >
            {message}
          </p>
        )}

        {busy && state === 'install' && (
          <div
            role="progressbar"
            aria-label="Download"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress ?? 0}
            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]"
          >
            <div className="h-full bg-[var(--accent)]" style={{ width: `${progress ?? 0}%` }} />
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setLocalCoreSetupOpen(false);
              if (!localCore.running_version) onUseRemote();
            }}
            className="px-2 py-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            {localCore.running_version ? 'Not now' : 'Use a remote gateway'}
          </button>
          <button
            type="button"
            autoFocus
            disabled={busy}
            onClick={() => void run()}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 py-2 font-semibold text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              state === 'install' && <Download className="w-3.5 h-3.5" />
            )}
            <span>{busy ? working : error ? 'Try again' : text.button}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
