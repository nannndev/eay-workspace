/**
 * Lightweight helpers for running eay-workspace inside Tauri v2 desktop shells
 * while keeping full browser compatibility.
 */

export function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** What the app can do about the eay-core on this computer; see `State` in src-tauri/src/local_core.rs. */
export type LocalCoreState =
  | 'running'
  | 'install'
  | 'update'
  | 'brew'
  | 'switch'
  | 'port_in_use'
  | 'failed';

/** The eay-core that all EAY apps on this computer share. */
export interface LocalCore {
  state: LocalCoreState;
  url: string;
  running_version: string | null;
  installed_version: string | null;
  error: string | null;
  /** Data of the separate core that versions up to 0.9 started when the port was taken. */
  old_data_dir: string | null;
}

/** Connects to the shared core and starts it when it is installed. Never installs anything. */
export async function ensureLocalCore(): Promise<LocalCore | null> {
  if (!isTauriDesktop()) return null;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke<LocalCore>('ensure_local_core');
  } catch {
    return null;
  }
}

/** An eay-core release that is newer than the installed one. */
export interface LocalCoreUpdate {
  version: string;
  /** Homebrew updates it, not this app. */
  homebrew: boolean;
}

/** Asks GitHub for the latest eay-core. Null when the installed one is up to date. */
export async function checkLocalCoreUpdate(): Promise<LocalCoreUpdate | null> {
  if (!isTauriDesktop()) return null;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<LocalCoreUpdate | null>('check_local_core_update');
}

// The functions below run on a click and reject with a message to show.

export async function installLocalCore(
  startAtLogin: boolean,
  onProgress: (percent: number) => void
): Promise<LocalCore> {
  const { invoke, Channel } = await import('@tauri-apps/api/core');
  const progress = new Channel<number>();
  progress.onmessage = onProgress;
  return invoke<LocalCore>('install_local_core', { startAtLogin, progress });
}

export async function updateLocalCore(): Promise<LocalCore> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<LocalCore>('update_local_core');
}

/** Stops the running core, which other apps may be using, and starts the installed one. */
export async function restartLocalCore(): Promise<LocalCore> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<LocalCore>('restart_local_core');
}

/** Reads (no argument) or sets start at login. Null when Homebrew manages it or nothing is installed. */
export async function localCoreStartAtLogin(enable?: boolean): Promise<boolean | null> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<boolean | null>('local_core_start_at_login', { enable: enable ?? null });
}

export async function getLocalEnvAdminToken(): Promise<string | null> {
  if (!isTauriDesktop()) return null;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const token = await invoke<string | null>('get_local_env_admin_token');
    return typeof token === 'string' && token.trim() ? token.trim() : null;
  } catch {
    return null;
  }
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriDesktop()) {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

let bridgeInstalled = false;

/**
 * In macOS/Windows/Linux Tauri WebViews, `window.open` and `<a target="_blank">` to
 * external URLs (such as Provider OAuth & MCP OAuth sign-in flows) are blocked by default.
 * This bridge routes external http(s) URLs to the OS default browser via `tauri-plugin-opener`.
 */
export function installTauriExternalLinkBridge(): void {
  if (bridgeInstalled || !isTauriDesktop()) return;
  bridgeInstalled = true;

  const isExternalHttpUrl = (raw: string | URL | undefined | null): string | null => {
    if (!raw) return null;
    const str = String(raw).trim();
    if (!/^https?:\/\//i.test(str)) return null;
    try {
      const parsed = new URL(str);
      if (parsed.origin === window.location.origin) return null;
      return parsed.toString();
    } catch {
      return null;
    }
  };

  const nativeOpen = window.open.bind(window);
  window.open = ((url?: string | URL, target?: string, features?: string) => {
    const external = isExternalHttpUrl(url);
    if (external) {
      void openExternalUrl(external);
      return null;
    }
    return nativeOpen(url, target, features);
  }) as typeof window.open;

  document.addEventListener(
    'click',
    (event) => {
      if (event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      const external = isExternalHttpUrl(href);
      if (!external) return;
      if (anchor.target === '_blank' || anchor.rel?.includes('noopener') || anchor.rel?.includes('noreferrer')) {
        event.preventDefault();
        event.stopPropagation();
        void openExternalUrl(external);
      }
    },
    true
  );
}
