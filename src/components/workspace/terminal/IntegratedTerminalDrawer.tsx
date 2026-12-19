import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  Maximize2,
  Minimize2,
  Plus,
  RotateCw,
  Search,
  Sparkles,
  Terminal as TerminalIcon,
  Trash2,
  X,
} from 'lucide-react';
import { Terminal, type ITheme } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { SearchAddon } from '@xterm/addon-search';
import '@xterm/xterm/css/xterm.css';
import { GatewayConfig } from '../../../types/gateway';
import { cleanBaseUrl } from '../../../lib/gateway/http';
import { gatewayHasCapability } from '../../../lib/gateway/capabilities';
import { useOptionalGateway } from '../../../hooks/gateway/useGatewayConnection';
import { useContextMenu } from '../../ui/ContextMenuProvider';
import { useResizablePanel } from '../../../hooks/ui/useResizablePanel';
import { CapabilityUnavailable } from '../../ui/CapabilityUnavailable';
import { ResizeHandle } from '../../ui/ResizeHandle';

type PaneStatus = 'connecting' | 'open' | 'exited' | 'error';

interface TerminalTab {
  id: string;
  title: string;
  /** Bumped to restart the shell in place. */
  nonce: number;
  status: PaneStatus;
  exitCode?: number | null;
  error?: string;
}

interface PaneApi {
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

interface IntegratedTerminalDrawerProps {
  config: GatewayConfig;
  projectId?: string;
  projectName?: string;
  hasGatewayRoot?: boolean;
  onClose: () => void;
  onSendToChat: (prompt: string) => void;
  onCommandComplete?: () => void;
}

const QUICK_COMMANDS = ['git status', 'ls -la', 'npm test', 'cargo test'];
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

let tabSeq = 0;
function makeTab(): TerminalTab {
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
function readTheme(): ITheme {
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

interface PaneProps {
  config: GatewayConfig;
  projectId: string;
  active: boolean;
  onStatus: (patch: Partial<TerminalTab>) => void;
  onIdleAfterOutput: () => void;
  onShortcut: (action: 'find' | 'newTab' | 'closeTab') => void;
}

const TerminalPane = React.forwardRef<PaneApi, PaneProps>(
  ({ config, projectId, active, onStatus, onIdleAfterOutput, onShortcut }, ref) => {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const termRef = useRef<Terminal | null>(null);
    const fitRef = useRef<FitAddon | null>(null);
    const searchRef = useRef<SearchAddon | null>(null);
    const wsRef = useRef<WebSocket | null>(null);
    // Latest callbacks without re-running the connect effect.
    const cb = useRef({ onStatus, onIdleAfterOutput, onShortcut });
    cb.current = { onStatus, onIdleAfterOutput, onShortcut };

    const send = (data: string) => {
      const ws = wsRef.current;
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'input', data }));
    };

    useImperativeHandle(ref, () => ({
      clear: () => termRef.current?.clear(),
      focus: () => termRef.current?.focus(),
      copySelection: () => {
        const sel = termRef.current?.getSelection();
        if (sel) void navigator.clipboard?.writeText(sel).catch(() => {});
      },
      paste: () => {
        void navigator.clipboard
          ?.readText()
          .then((t) => t && termRef.current?.paste(t))
          .catch(() => {});
      },
      selectAll: () => termRef.current?.selectAll(),
      write: (data: string) => send(data),
      getText: () => {
        const term = termRef.current;
        if (!term) return '';
        const sel = term.getSelection();
        if (sel) return sel;
        const buf = term.buffer.active;
        const lines: string[] = [];
        const end = buf.baseY + buf.cursorY;
        for (let i = Math.max(0, end - 200); i <= end; i++) {
          lines.push(buf.getLine(i)?.translateToString(true) ?? '');
        }
        return lines.join('\n').trim();
      },
      findNext: (q) => void searchRef.current?.findNext(q, { incremental: true }),
      findPrev: (q) => void searchRef.current?.findPrevious(q),
      clearSearch: () => searchRef.current?.clearDecorations(),
    }));

    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      const css = getComputedStyle(document.documentElement);
      const term = new Terminal({
        cursorBlink: true,
        fontFamily: css.getPropertyValue('--font-mono').trim() || 'ui-monospace, monospace',
        fontSize: 12.5,
        lineHeight: 1.25,
        scrollback: 10000,
        allowProposedApi: true,
        macOptionIsMeta: true,
        theme: readTheme(),
      });
      const fit = new FitAddon();
      const search = new SearchAddon();
      term.loadAddon(fit);
      term.loadAddon(search);
      term.loadAddon(new WebLinksAddon((_e, uri) => window.open(uri, '_blank', 'noopener')));
      term.open(host);
      termRef.current = term;
      fitRef.current = fit;
      searchRef.current = search;
      try {
        fit.fit();
      } catch {
        /* host not laid out yet */
      }

      // Copy/paste and app shortcuts that a browser terminal must handle itself.
      term.attachCustomKeyEventHandler((e) => {
        if (e.type !== 'keydown') return true;
        const mod = isMac ? e.metaKey : e.ctrlKey && e.shiftKey;
        const key = e.key.toLowerCase();
        if (mod && key === 'c' && term.hasSelection()) {
          void navigator.clipboard?.writeText(term.getSelection()).catch(() => {});
          term.clearSelection();
          return false;
        }
        if (mod && key === 'v') return true; // let the browser fire a paste event
        if (mod && key === 'f') {
          e.preventDefault();
          cb.current.onShortcut('find');
          return false;
        }
        if (isMac && e.metaKey && key === 'k') {
          term.clear();
          return false;
        }
        if (isMac && e.metaKey && key === 't') {
          e.preventDefault();
          cb.current.onShortcut('newTab');
          return false;
        }
        if (isMac && e.metaKey && key === 'w') {
          e.preventDefault();
          cb.current.onShortcut('closeTab');
          return false;
        }
        return true;
      });

      cb.current.onStatus({ status: 'connecting', error: undefined, exitCode: undefined });
      term.writeln('\x1b[2mConnecting to project shell…\x1b[0m');
      const ws = new WebSocket(buildPtyUrl(config, projectId, term.cols, term.rows));
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;
      let opened = false;
      let idleTimer: number | undefined;

      ws.onopen = () => {
        opened = true;
        term.reset();
        cb.current.onStatus({ status: 'open' });
        ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
      };
      ws.onmessage = (ev) => {
        if (typeof ev.data === 'string') {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.type === 'exit') {
              term.writeln(`\r\n\x1b[2m[process exited${msg.code != null ? ` with code ${msg.code}` : ''}]\x1b[0m`);
              cb.current.onStatus({ status: 'exited', exitCode: msg.code });
            }
          } catch {
            term.write(ev.data);
          }
          return;
        }
        term.write(new Uint8Array(ev.data as ArrayBuffer));
        // No command boundaries in a PTY: refresh the file tree once output settles.
        window.clearTimeout(idleTimer);
        idleTimer = window.setTimeout(() => cb.current.onIdleAfterOutput(), 1200);
      };
      ws.onerror = () => {
        if (!opened) {
          const msg = 'Could not open a shell. Is eay-gateway running and up to date (needs /pty support)?';
          term.writeln(`\r\n\x1b[31m${msg}\x1b[0m`);
          cb.current.onStatus({ status: 'error', error: msg });
        }
      };
      ws.onclose = () => {
        if (opened) cb.current.onStatus({ status: 'exited' });
      };

      const dataSub = term.onData(send);
      const titleSub = term.onTitleChange((t) => t && cb.current.onStatus({ title: t.slice(0, 40) }));

      const ro = new ResizeObserver(() => {
        if (!host.offsetWidth || !host.offsetHeight) return; // hidden tab
        try {
          fit.fit();
        } catch {
          return;
        }
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
        }
      });
      ro.observe(host);

      // Follow app theme switches (class / data-theme / inline token changes on <html>).
      const mo = new MutationObserver(() => {
        term.options.theme = readTheme();
      });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });

      return () => {
        window.clearTimeout(idleTimer);
        ro.disconnect();
        mo.disconnect();
        dataSub.dispose();
        titleSub.dispose();
        ws.onclose = null;
        ws.close();
        term.dispose();
        termRef.current = null;
        wsRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [config.baseUrl, config.adminToken, projectId]);

    useEffect(() => {
      if (!active) return;
      requestAnimationFrame(() => {
        try {
          fitRef.current?.fit();
        } catch {
          /* ignore */
        }
        termRef.current?.focus();
      });
    }, [active]);

    return (
      <div
        className={`absolute inset-0 px-2 pt-1.5 pb-0.5 ${active ? '' : 'invisible pointer-events-none'}`}
        aria-hidden={!active}
      >
        <div ref={hostRef} className="h-full w-full" />
      </div>
    );
  }
);
TerminalPane.displayName = 'TerminalPane';

const iconBtn =
  'p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-40 disabled:cursor-default';

export const IntegratedTerminalDrawer: React.FC<IntegratedTerminalDrawerProps> = ({
  config,
  projectId,
  projectName,
  hasGatewayRoot,
  onClose,
  onSendToChat,
  onCommandComplete,
}) => {
  const [tabs, setTabs] = useState<TerminalTab[]>(() => [makeTab()]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);
  const [expanded, setExpanded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const paneRefs = useRef(new Map<string, PaneApi>());
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const { openContextMenu } = useContextMenu();
  const termResize = useResizablePanel({
    storageKey: 'terminal',
    defaultSize: 280,
    min: 140,
    max: 700,
    edge: 'top',
  });

  const health = useOptionalGateway()?.health;
  const ptyCap = gatewayHasCapability(health, 'project_pty');
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activePane = () => paneRefs.current.get(activeTab.id);
  const canRun = Boolean(projectId && hasGatewayRoot && ptyCap !== false);

  const patchTab = useCallback((id: string, patch: Partial<TerminalTab>) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  const handleAddTab = () => {
    const next = makeTab();
    setTabs((prev) => [...prev, next]);
    setActiveTabId(next.id);
  };

  const handleCloseTab = (tabId: string) => {
    if (tabs.length <= 1) {
      onClose();
      return;
    }
    const idx = tabs.findIndex((t) => t.id === tabId);
    const next = tabs.filter((t) => t.id !== tabId);
    setTabs(next);
    if (activeTabId === tabId) setActiveTabId(next[Math.max(0, idx - 1)].id);
  };

  const restartTab = (tabId: string) => {
    setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, nonce: t.nonce + 1, status: 'connecting' } : t)));
  };

  const openSearch = () => {
    setSearchOpen(true);
    requestAnimationFrame(() => searchInputRef.current?.select());
  };

  const closeSearch = () => {
    setSearchOpen(false);
    activePane()?.clearSearch();
    activePane()?.focus();
  };

  const runQuick = (cmd: string) => {
    activePane()?.write(`${cmd}\r`);
    activePane()?.focus();
  };

  const sendToChat = () => {
    const text = activePane()?.getText() || '';
    const trimmed = text.length > 6000 ? `… (truncated)\n${text.slice(-6000)}` : text;
    onSendToChat(`Here is output from my project terminal:\n\n\`\`\`\n${trimmed || '(no output)'}\n\`\`\``);
  };

  const handleShortcut = (action: 'find' | 'newTab' | 'closeTab') => {
    if (action === 'find') openSearch();
    else if (action === 'newTab') handleAddTab();
    else handleCloseTab(activeTab.id);
  };

  const handleTerminalContextMenu = (e: React.MouseEvent) => {
    const ic = 'w-3.5 h-3.5 text-[var(--text-muted)]';
    const mod = isMac ? '⌘' : 'Ctrl+Shift+';
    openContextMenu(e, {
      title: 'Terminal',
      subtitle: `${activeTab.title} · ${projectName || 'project'}`,
      items: [
        { id: 'term_copy', label: 'Copy', shortcut: `${mod}C`, icon: <Copy className={ic} />, onSelect: () => activePane()?.copySelection() },
        { id: 'term_paste', label: 'Paste', shortcut: `${mod}V`, icon: <ClipboardPaste className={ic} />, onSelect: () => activePane()?.paste() },
        { id: 'term_select_all', label: 'Select All', onSelect: () => activePane()?.selectAll() },
        { id: 'term_find', label: 'Find…', shortcut: `${mod}F`, icon: <Search className={ic} />, onSelect: openSearch },
        { type: 'separator', id: 'sep_term_1' },
        {
          id: 'term_send',
          label: 'Send Selection / Output to Chat',
          icon: <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />,
          onSelect: sendToChat,
        },
        { type: 'separator', id: 'sep_term_2' },
        { id: 'term_new_tab', label: 'New Terminal', shortcut: isMac ? '⌘T' : undefined, icon: <Plus className={ic} />, onSelect: handleAddTab },
        { id: 'term_clear', label: 'Clear', shortcut: isMac ? '⌘K' : 'Ctrl+L', icon: <Trash2 className={ic} />, onSelect: () => activePane()?.clear() },
        { id: 'term_restart', label: 'Restart Shell', icon: <RotateCw className={ic} />, onSelect: () => restartTab(activeTab.id) },
        {
          id: 'term_expand',
          label: expanded ? 'Restore Height' : 'Maximize Terminal',
          icon: expanded ? <Minimize2 className={ic} /> : <Maximize2 className={ic} />,
          onSelect: () => setExpanded((v) => !v),
        },
        { id: 'term_close', label: 'Close Terminal', shortcut: 'Ctrl+`', icon: <X className={ic} />, onSelect: onClose },
      ],
    });
  };

  const statusDot = (t: TerminalTab) =>
    t.status === 'open'
      ? 'bg-emerald-500'
      : t.status === 'connecting'
      ? 'bg-amber-500 animate-pulse'
      : t.status === 'error'
      ? 'bg-red-500'
      : 'bg-[var(--text-muted)]';

  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault();
        handleTerminalContextMenu(e);
      }}
      style={{ height: expanded ? Math.max(480, termResize.size) : termResize.size }}
      className={`shrink-0 border-t border-[var(--border-strong)] bg-[var(--bg-code)] text-[var(--text-primary)] flex flex-col ${
        termResize.isDragging ? '' : 'transition-[height] duration-150'
      }`}
    >
      <ResizeHandle
        orientation="horizontal"
        isDragging={termResize.isDragging}
        onMouseDown={(e) => {
          if (expanded) setExpanded(false);
          termResize.handleProps.onMouseDown(e);
        }}
        onDoubleClick={() => {
          setExpanded(false);
          termResize.resetSize();
        }}
        label="Drag to resize terminal (double-click to reset)"
      />

      {/* Header: tabs + actions */}
      <div className="shrink-0 h-8 px-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 select-none">
        <div role="tablist" className="flex items-center gap-1 min-w-0 overflow-x-auto">
          <span className="inline-flex items-center gap-1.5 px-1.5 text-[11px] font-mono font-semibold shrink-0">
            <TerminalIcon className="w-3.5 h-3.5 text-[var(--accent)]" />
            Terminal
          </span>
          <span className="h-3.5 w-px bg-[var(--border-subtle)] mx-0.5 shrink-0" />
          {tabs.map((tab) => {
            const active = tab.id === activeTab.id;
            return (
              <div
                key={tab.id}
                onAuxClick={(e) => e.button === 1 && handleCloseTab(tab.id)}
                className={`group h-6 pl-2 pr-1 rounded-[var(--radius-sm)] text-[11px] font-mono inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                  active
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot(tab)}`} title={tab.status} />
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTabId(tab.id)}
                  className="truncate max-w-[140px] cursor-pointer"
                  title={tab.title}
                >
                  {tab.title}
                </button>
                <button
                  type="button"
                  onClick={() => handleCloseTab(tab.id)}
                  aria-label={`Close ${tab.title}`}
                  title="Close terminal"
                  className={`p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer ${
                    active ? '' : 'opacity-0 group-hover:opacity-100'
                  }`}
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            );
          })}
          <button type="button" onClick={handleAddTab} title={`New terminal${isMac ? ' (⌘T)' : ''}`} aria-label="New terminal" className={`${iconBtn} shrink-0`}>
            <Plus className="w-3 h-3" />
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {canRun && (
            <div className="hidden lg:flex items-center gap-1 mr-1">
              {QUICK_COMMANDS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={activeTab.status !== 'open'}
                  onClick={() => runQuick(q)}
                  className="px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          )}
          <button type="button" onClick={sendToChat} disabled={!canRun} title="Send selection (or recent output) to chat" aria-label="Send to chat" className={iconBtn}>
            <Sparkles className="w-3 h-3" />
          </button>
          <button type="button" onClick={openSearch} disabled={!canRun} title={`Find (${isMac ? '⌘F' : 'Ctrl+Shift+F'})`} aria-label="Find" className={iconBtn}>
            <Search className="w-3 h-3" />
          </button>
          <button type="button" onClick={() => activePane()?.clear()} disabled={!canRun} title="Clear" aria-label="Clear terminal" className={iconBtn}>
            <Trash2 className="w-3 h-3" />
          </button>
          <button type="button" onClick={() => restartTab(activeTab.id)} disabled={!canRun} title="Restart shell" aria-label="Restart shell" className={iconBtn}>
            <RotateCw className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? 'Restore height' : 'Maximize'}
            aria-label={expanded ? 'Restore height' : 'Maximize terminal'}
            className={iconBtn}
          >
            {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
          <button type="button" onClick={onClose} title="Close terminal (Ctrl+`)" aria-label="Close terminal" className={iconBtn}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Terminal body */}
      <div className="relative flex-1 min-h-0">
        {!canRun ? (
          ptyCap === false ? (
            <CapabilityUnavailable
              title="Terminal unavailable on this gateway"
              detail="This eay-core build does not expose project PTY. Upgrade eay-core to open an interactive shell."
              className="py-6"
            />
          ) : (
            <div className="p-3 font-mono text-[11px] text-[var(--text-secondary)]">
              Attach a project folder in <span className="text-[var(--text-primary)] font-semibold">eay-gateway</span> to open a shell scoped to this project.
            </div>
          )
        ) : (
          tabs.map((tab) => (
            <TerminalPane
              key={`${tab.id}_${tab.nonce}`}
              ref={(api) => {
                if (api) paneRefs.current.set(tab.id, api);
                else paneRefs.current.delete(tab.id);
              }}
              config={config}
              projectId={projectId!}
              active={tab.id === activeTab.id}
              onStatus={(patch) => patchTab(tab.id, patch)}
              onIdleAfterOutput={() => onCommandComplete?.()}
              onShortcut={handleShortcut}
            />
          ))
        )}

        {canRun && searchOpen && (
          <div className="absolute top-1.5 right-3 z-10 flex items-center gap-1 px-1.5 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-lg">
            <Search className="w-3 h-3 text-[var(--text-muted)]" />
            <input
              ref={searchInputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (e.target.value) activePane()?.findNext(e.target.value);
                else activePane()?.clearSearch();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (e.shiftKey) activePane()?.findPrev(query);
                  else activePane()?.findNext(query);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  closeSearch();
                }
              }}
              placeholder="Find"
              aria-label="Find in terminal"
              className="w-40 bg-transparent font-mono text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
              spellCheck={false}
            />
            <button type="button" onClick={() => activePane()?.findPrev(query)} title="Previous (Shift+Enter)" aria-label="Previous match" className={iconBtn}>
              <ChevronUp className="w-3 h-3" />
            </button>
            <button type="button" onClick={() => activePane()?.findNext(query)} title="Next (Enter)" aria-label="Next match" className={iconBtn}>
              <ChevronDown className="w-3 h-3" />
            </button>
            <button type="button" onClick={closeSearch} title="Close (Esc)" aria-label="Close find" className={iconBtn}>
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {canRun && (activeTab.status === 'exited' || activeTab.status === 'error') && (
          <div className="absolute bottom-2 right-3 z-10 flex items-center gap-2 px-2 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-lg font-mono text-[10.5px]">
            <span className={activeTab.status === 'error' ? 'text-red-500' : 'text-[var(--text-secondary)]'}>
              {activeTab.status === 'error'
                ? 'Connection failed'
                : `Shell exited${activeTab.exitCode != null ? ` (${activeTab.exitCode})` : ''}`}
            </span>
            <button
              type="button"
              onClick={() => restartTab(activeTab.id)}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--bg-hover)] hover:text-[var(--text-primary)] text-[var(--text-secondary)] cursor-pointer"
            >
              <RotateCw className="w-2.5 h-2.5" />
              Restart
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
