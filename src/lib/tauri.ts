/**
 * Lightweight helpers for running eay-workspace inside Tauri v2 desktop shells
 * while keeping full browser compatibility.
 */

export function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export interface DesktopAppInfo {
  name: string;
  version: string;
  os: string;
  arch: string;
  core_managed: boolean;
  core_port?: number;
  core_url?: string;
  core_error: string | null;
}

export async function getDesktopAppInfo(): Promise<DesktopAppInfo | null> {
  if (!isTauriDesktop()) return null;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke<DesktopAppInfo>('get_desktop_app_info');
  } catch {
    return null;
  }
}

export async function ensureLocalCoreRunning(): Promise<DesktopAppInfo | null> {
  if (!isTauriDesktop()) return null;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke<DesktopAppInfo>('ensure_local_core_running');
  } catch {
    return null;
  }
}

export async function stopLocalCore(): Promise<void> {
  if (!isTauriDesktop()) return;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('stop_local_core');
  } catch {
    // ignore if unavailable
  }
}

export async function restartLocalCore(): Promise<DesktopAppInfo | null> {
  if (!isTauriDesktop()) return null;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke<DesktopAppInfo>('restart_local_core');
  } catch {
    return null;
  }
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
