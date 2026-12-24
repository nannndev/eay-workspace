import { useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { useLocalCoreUpdate } from '../../hooks/gateway/useLocalCoreUpdate';
import { emitToast } from '../../hooks/ui/useToast';
import { BREW_COMMAND } from '../../lib/gateway/localCore';
import { localCoreStartAtLogin, restartLocalCore, updateLocalCore } from '../../lib/tauri';

const BUTTON =
  'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50';

/** Start, restart, update and start-at-login for the shared local eay-core. Empty for a remote gateway. */
export function LocalCoreControls() {
  const { localCore, checkLocalCore, isConnected, refresh, setLocalCoreSetupOpen } = useGateway();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<'restart' | 'login' | null>(null);
  const [startsAtLogin, setStartsAtLogin] = useState<boolean | null>(null);
  const state = localCore?.state;
  const update = useLocalCoreUpdate();

  useEffect(() => {
    if (state !== 'running') return;
    void localCoreStartAtLogin().then(setStartsAtLogin, () => setStartsAtLogin(null));
  }, [state]);

  if (!localCore) return null;

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setConfirming(null);
    try {
      await action();
    } catch (err) {
      emitToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  const start = async () => {
    const core = await checkLocalCore();
    if (core?.state !== 'running') setLocalCoreSetupOpen(true);
    await refresh();
  };
  const restart = async () => {
    await restartLocalCore();
    await start();
  };
  const updateCore = async (version: string) => {
    await updateLocalCore();
    await checkLocalCore();
    emitToast(`eay-core ${version} is installed. It takes over as soon as no agent is running.`, 'success');
  };
  const changeLogin = async (enable: boolean) => setStartsAtLogin(await localCoreStartAtLogin(enable));

  return (
    <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-secondary)]">
      {confirming ? (
        <div
          role="alertdialog"
          aria-label={confirming === 'restart' ? 'Restart eay-core' : 'Do not start eay-core at login'}
          className="space-y-2"
        >
          <p>
            {confirming === 'login' && 'If eay-core was started at login, this also stops it now. '}
            Every EAY app on this computer uses this gateway. Agents that are running are cut off.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className={BUTTON}
              onClick={() => void run(confirming === 'restart' ? restart : () => changeLogin(false))}
            >
              {confirming === 'restart' ? 'Restart anyway' : 'Turn off anyway'}
            </button>
            <button type="button" className={BUTTON} onClick={() => setConfirming(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => (isConnected ? setConfirming('restart') : void run(start))}
          className={BUTTON}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          <span>{isConnected ? 'Restart Local Gateway' : 'Start Local Gateway'}</span>
        </button>
      )}

      {update && (
        <div className="flex flex-wrap items-center gap-2">
          <span>
            eay-core {update.version} is available (installed: {localCore.installed_version}).
          </span>
          {update.homebrew ? (
            <code className="break-all font-mono text-[11px]">{BREW_COMMAND}</code>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(() => updateCore(update.version))}
              className={BUTTON}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{busy ? 'Working…' : 'Update eay-core'}</span>
            </button>
          )}
        </div>
      )}

      {startsAtLogin !== null && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={startsAtLogin}
            disabled={busy}
            onChange={(e) => (e.target.checked ? void run(() => changeLogin(true)) : setConfirming('login'))}
          />
          <span>Start eay-core when I log in</span>
        </label>
      )}

      {localCore.old_data_dir && (
        <p className="text-[11px] text-[var(--text-muted)]">
          Older, separate data is in <code className="break-all font-mono">{localCore.old_data_dir}</code>. It is
          no longer used and was not deleted.
        </p>
      )}
    </div>
  );
}
