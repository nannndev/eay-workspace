import type { ITheme } from '@xterm/xterm';
import { GatewayConfig } from '../../../types/gateway';
import { cleanBaseUrl } from '../../gateway/http';

export type PaneStatus = 'connecting' | 'open' | 'exited' | 'error';

export interface TerminalTab {
  id: string;
  title: string;
  /** Bumped to restart the shell in place. */
  nonce: number;
  status: PaneStatus;
  exitCode?: number | null;
  error?: string;
}

export interface PaneApi {
  clear: () => void;
  focus: () => void;
  copySelection: () => void;
  paste: () => void;
  selectAll: () => void;
  write: (data: string) => void;
  getText: () => string;
  findNext: (q: string) => void;
  findPrev: (q: string) => void;
  clearSearch: () => void;
}

export const QUICK_COMMANDS = ['git status', 'ls -la', 'npm test', 'cargo test'];
export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

let tabSeq = 0;
export function makeTab(): TerminalTab {
  tabSeq += 1;
  return { id: `term_${Date.now()}_${tabSeq}`, title: `shell ${tabSeq}`, nonce: 0, status: 'connecting' };
}

export function buildPtyUrl(config: GatewayConfig, projectId: string, cols: number, rows: number): string {
  const base = cleanBaseUrl(config.baseUrl).replace(/^http/i, 'ws');
  const params = new URLSearchParams({ cols: String(cols), rows: String(rows) });
  if (config.adminToken.trim()) params.set('admin_token', config.adminToken.trim());
  return `${base}/gateway/projects/${encodeURIComponent(projectId)}/pty?${params}`;
}

/** xterm theme from the app's CSS tokens so the terminal follows the active theme. */
export function readTheme(): ITheme {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  const dark = document.documentElement.classList.contains('dark');
  const ansi = dark
    ? {
        black: '#1e1e24', red: '#f87171', green: '#4ade80', yellow: '#facc15', blue: '#60a5fa',
        magenta: '#c084fc', cyan: '#22d3ee', white: '#d4d4d8', brightBlack: '#71717a',
        brightRed: '#fca5a5', brightGreen: '#86efac', brightYellow: '#fde047', brightBlue: '#93c5fd',
        brightMagenta: '#d8b4fe', brightCyan: '#67e8f9', brightWhite: '#fafafa',
      }
    : {
        black: '#27272a', red: '#dc2626', green: '#16a34a', yellow: '#a16207', blue: '#2563eb',
        magenta: '#9333ea', cyan: '#0891b2', white: '#a1a1aa', brightBlack: '#52525b',
        brightRed: '#ef4444', brightGreen: '#22c55e', brightYellow: '#ca8a04', brightBlue: '#3b82f6',
        brightMagenta: '#a855f7', brightCyan: '#06b6d4', brightWhite: '#18181b',
      };
  const fg = v('--text-primary', dark ? '#f2f2f5' : '#18181b');
  return {
    ...ansi,
    background: v('--bg-code', dark ? '#0c0c10' : '#fafafa'),
    foreground: fg,
    cursor: fg,
    cursorAccent: v('--bg-code', dark ? '#0c0c10' : '#fafafa'),
    selectionBackground: dark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.18)',
  };
}
