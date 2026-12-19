import React, { useCallback, useRef, useState } from 'react';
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
import '@xterm/xterm/css/xterm.css';
import { GatewayConfig } from '../../../types/gateway';
import { gatewayHasCapability } from '../../../lib/gateway/capabilities';
import { useOptionalGateway } from '../../../hooks/gateway/useGatewayConnection';
import { useContextMenu } from '../../ui/ContextMenuProvider';
import { useResizablePanel } from '../../../hooks/ui/useResizablePanel';
import { CapabilityUnavailable } from '../../ui/CapabilityUnavailable';
import { ResizeHandle } from '../../ui/ResizeHandle';
import {
  PaneApi,
  QUICK_COMMANDS,
  TerminalTab,
  isMac,
  makeTab,
} from '../../../lib/workspace/terminal/integratedTerminalDrawerPty';
import { TerminalPane } from './IntegratedTerminalDrawerPane';

export { buildPtyUrl } from '../../../lib/workspace/terminal/integratedTerminalDrawerPty';

interface IntegratedTerminalDrawerProps {
  config: GatewayConfig;
  projectId?: string;
  projectName?: string;
  hasGatewayRoot?: boolean;
  onClose: () => void;
  onSendToChat: (prompt: string) => void;
  onCommandComplete?: () => void;
}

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
