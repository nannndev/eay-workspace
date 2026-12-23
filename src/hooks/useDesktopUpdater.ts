import { useCallback, useEffect, useRef, useState } from 'react';
import { version } from '../../package.json';
import { isTauriDesktop, openExternalUrl, stopLocalCore } from '../lib/tauri';

export const APP_VERSION = version;
export const GITHUB_REPO =
  (import.meta.env.VITE_GITHUB_REPO as string | undefined) || 'nannndev/eay-workspace';

export type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'up-to-date'
  | 'error';

export interface DesktopUpdaterState {
  currentVersion: string;
  status: UpdaterStatus;
  availableVersion: string | null;
  releaseNotes: string | null;
  releaseUrl: string;
  /** Whether one-click in-app install via Tauri updater is available (vs opening GitHub Releases). */
  canAutoInstall: boolean;
  downloadProgress: number | null;
  error: string | null;
  dismissed: boolean;
  checkForUpdates: (silent?: boolean) => Promise<void>;
  installUpdate: () => Promise<void>;
  dismiss: () => void;
}

/** Compare two semver strings like `v0.2.0` vs `0.1.0`. Returns true if `latest > current`. */
export function isNewerVersion(latest: string, current: string): boolean {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const a = parse(latest);
  const b = parse(current);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i++) {
    const ai = a[i] ?? 0;
    const bi = b[i] ?? 0;
    if (ai > bi) return true;
    if (ai < bi) return false;
  }
  return false;
}

interface TauriUpdateHandle {
  version: string;
  body?: string;
  downloadAndInstall: (
    onEvent?: (event: { event: string; data?: { contentLength?: number; chunkLength?: number } }) => void
  ) => Promise<void>;
}

/**
 * Checks for EAY Workspace updates using Tauri's native signed updater when configured,
 * and falls back gracefully to the GitHub Releases API so users always get update notifications.
 */
export function useDesktopUpdater(): DesktopUpdaterState {
  const [currentVersion, setCurrentVersion] = useState(APP_VERSION);
  const [status, setStatus] = useState<UpdaterStatus>('idle');
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [releaseNotes, setReleaseNotes] = useState<string | null>(null);
  const [releaseUrl, setReleaseUrl] = useState(
    `https://github.com/${GITHUB_REPO}/releases/latest`
  );
  const [canAutoInstall, setCanAutoInstall] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  const pendingHandleRef = useRef<TauriUpdateHandle | null>(null);

  // Load native app version when running inside Tauri desktop shell
  useEffect(() => {
    if (!isTauriDesktop()) return;
    let active = true;
    import('@tauri-apps/api/app')
      .then(({ getVersion }) => getVersion())
      .then((ver) => {
        if (active && ver) setCurrentVersion(ver);
      })
      .catch(() => {
        // Keep APP_VERSION fallback
      });
    return () => {
      active = false;
    };
  }, []);

  const checkForUpdates = useCallback(
    async (silent = false) => {
      if (!silent) {
        setStatus('checking');
        setError(null);
        setDismissed(false);
      }

      // 1. Try native Tauri signed updater first when running in Tauri desktop
      if (isTauriDesktop()) {
        try {
          const { check } = await import('@tauri-apps/plugin-updater');
          const update = (await check()) as unknown as TauriUpdateHandle | null;
          if (update && isNewerVersion(update.version, currentVersion)) {
            pendingHandleRef.current = update;
            setAvailableVersion(update.version.replace(/^v/i, ''));
            setReleaseNotes(update.body || null);
            setCanAutoInstall(true);
            setStatus('available');
            setDismissed(false);
            return;
          }
        } catch {
          // Updater pubkey/endpoint may not be configured yet; fall through to GitHub Releases check.
        }
      }

      // 2. Fallback: check latest GitHub Release
      try {
        const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
          headers: { Accept: 'application/vnd.github+json' },
        });
        if (res.status === 404) {
          if (!silent) setStatus('up-to-date');
          return;
        }
        if (!res.ok) {
          throw new Error(`Release check failed (${res.status})`);
        }
        const data = (await res.json()) as {
          tag_name?: string;
          html_url?: string;
          body?: string;
        };
        const latestTag = data.tag_name?.replace(/^v/i, '') || '';
        if (latestTag && isNewerVersion(latestTag, currentVersion)) {
          pendingHandleRef.current = null;
          setAvailableVersion(latestTag);
          setReleaseNotes(data.body || null);
          if (data.html_url) setReleaseUrl(data.html_url);
          setCanAutoInstall(false);
          setStatus('available');
          setDismissed(false);
        } else if (!silent) {
          setStatus('up-to-date');
        }
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Unable to check for updates');
          setStatus('error');
        }
      }
    },
    [currentVersion]
  );

  // Silent startup check (3.5s after boot) so desktop users see update notifications automatically
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void checkForUpdates(true);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [checkForUpdates]);

  const installUpdate = useCallback(async () => {
    const handle = pendingHandleRef.current;
    if (!handle || !isTauriDesktop()) {
      await openExternalUrl(releaseUrl);
      return;
    }

    setStatus('downloading');
    setDownloadProgress(0);
    setError(null);
    let totalBytes = 0;
    let downloadedBytes = 0;

    try {
      // Stop the bundled eay-core sidecar before installing so Windows NSIS can cleanly
      // overwrite eay-core.exe without hitting a file-in-use lock.
      await stopLocalCore();
      await handle.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          totalBytes = event.data?.contentLength ?? 0;
        } else if (event.event === 'Progress') {
          downloadedBytes += event.data?.chunkLength ?? 0;
          if (totalBytes > 0) {
            setDownloadProgress(Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)));
          }
        } else if (event.event === 'Finished') {
          setDownloadProgress(100);
        }
      });
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update install failed');
      setStatus('error');
    }
  }, [releaseUrl]);

  const dismiss = useCallback(() => setDismissed(true), []);

  return {
    currentVersion,
    status,
    availableVersion,
    releaseNotes,
    releaseUrl,
    canAutoInstall,
    downloadProgress,
    error,
    dismissed,
    checkForUpdates,
    installUpdate,
    dismiss,
  };
}
