import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  CornerDownLeft,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { GatewayConfig } from '../../types/gateway';
import { execProjectTerminal } from '../../lib/gateway/projects';
import { renderAnsiText, stripAnsi } from '../../lib/workspace/ansiParser';
import { useContextMenu } from '../ui/ContextMenuProvider';
import { useResizablePanel } from '../../hooks/ui/useResizablePanel';
import { ResizeHandle } from '../ui/ResizeHandle';

interface TerminalEntry {
  id: string;
  command: string;
  cwd: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  timedOut: boolean;
  running?: boolean;
  error?: string;
}

interface TerminalTab {
  id: string;
  title: string;
  cwd: string;
  entries: TerminalEntry[];
  history: string[];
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

function makeTab(index: number): TerminalTab {
  return {
    id: `term_${Date.now()}_${index}`,
    title: `bash ${index}`,
    cwd: '',
    entries: [],
    history: [],
  };
}

export const IntegratedTerminalDrawer: React.FC<IntegratedTerminalDrawerProps> = ({
  config,
  projectId,
  projectName,
  hasGatewayRoot,
  onClose,
  onSendToChat,
  onCommandComplete,
}) => {
  const [tabs, setTabs] = useState<TerminalTab[]>(() => [makeTab(1)]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);
  const [input, setInput] = useState('');
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [expanded, setExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const { openContextMenu } = useContextMenu();
  const termResize = useResizablePanel({
    storageKey: 'terminal',
    defaultSize: 260,
    min: 140,
    max: 600,
    edge: 'top',
  });

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const isRunning = activeTab.entries.some((e) => e.running);
  const canRun = Boolean(projectId && hasGatewayRoot);

  useEffect(() => {
    inputRef.current?.focus();
  }, [activeTabId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activeTab.entries.length, isRunning]);

  const updateTab = (tabId: string, updater: (t: TerminalTab) => TerminalTab) => {
    setTabs((prev) => prev.map((t) => (t.id === tabId ? updater(t) : t)));
  };

  const handleAddTab = () => {
    const next = makeTab(tabs.length + 1);
    setTabs((prev) => [...prev, next]);
    setActiveTabId(next.id);
    setHistoryIdx(-1);
  };

  const handleCloseTab = (tabId: string) => {
    if (tabs.length <= 1) {
      onClose();
      return;
    }
    const next = tabs.filter((t) => t.id !== tabId);
    setTabs(next);
    if (activeTabId === tabId) {
      setActiveTabId(next[next.length - 1].id);
    }
  };

  const handleClear = () => {
    updateTab(activeTab.id, (t) => ({ ...t, entries: [] }));
  };

  const runCommand = async (rawCmd: string) => {
    const cmd = rawCmd.trim();
    if (!cmd) return;
    if (cmd === 'clear' || cmd === 'cls') {
      handleClear();
      setInput('');
      setHistoryIdx(-1);
      return;
    }
    if (!projectId || !canRun) return;

    const tabId = activeTab.id;
    const currentCwd = activeTab.cwd;
    const entryId = `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    setInput('');
    setHistoryIdx(-1);
    updateTab(tabId, (t) => ({
      ...t,
      history: t.history[t.history.length - 1] === cmd ? t.history : [...t.history.slice(-49), cmd],
      entries: [
        ...t.entries,
        {
          id: entryId,
          command: cmd,
          cwd: currentCwd,
          stdout: '',
          stderr: '',
          exitCode: 0,
          durationMs: 0,
          timedOut: false,
          running: true,
        },
      ],
    }));

    try {
      const res = await execProjectTerminal(config, projectId, {
        command: cmd,
        cwd: currentCwd || undefined,
      });
      updateTab(tabId, (t) => ({
        ...t,
        cwd: typeof res.cwd === 'string' ? res.cwd : t.cwd,
        entries: t.entries.map((e) =>
          e.id === entryId
            ? {
                ...e,
                cwd: res.cwd ?? e.cwd,
                stdout: res.stdout || '',
                stderr: res.stderr || '',
                exitCode: res.exit_code,
                durationMs: res.duration_ms,
                timedOut: res.timed_out,
                running: false,
              }
            : e
        ),
      }));
      onCommandComplete?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Terminal execution failed';
      updateTab(tabId, (t) => ({
        ...t,
        entries: t.entries.map((e) =>
          e.id === entryId
            ? {
                ...e,
                stderr: msg,
                exitCode: 1,
                running: false,
                error: msg,
              }
            : e
        ),
      }));
    } finally {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!isRunning) void runCommand(input);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const hist = activeTab.history;
      if (hist.length === 0) return;
      const nextIdx = historyIdx === -1 ? hist.length - 1 : Math.max(0, historyIdx - 1);
      setHistoryIdx(nextIdx);
      setInput(hist[nextIdx]);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const hist = activeTab.history;
      if (historyIdx === -1) return;
      if (historyIdx >= hist.length - 1) {
        setHistoryIdx(-1);
        setInput('');
      } else {
        const nextIdx = historyIdx + 1;
        setHistoryIdx(nextIdx);
        setInput(hist[nextIdx]);
      }
      return;
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      handleClear();
    }
  };

  const handleCopyEntry = (entry: TerminalEntry) => {
    const plain = [
      `$ ${entry.command}`,
      entry.stdout ? stripAnsi(entry.stdout) : '',
      entry.stderr ? stripAnsi(entry.stderr) : '',
    ]
      .filter(Boolean)
      .join('\n');
    void navigator.clipboard?.writeText(plain).catch(() => {});
    setCopiedId(entry.id);
    setTimeout(() => setCopiedId((prev) => (prev === entry.id ? null : prev)), 1500);
  };

  const handleSendEntryToChat = (entry: TerminalEntry, isError: boolean) => {
    const out = [
      entry.stdout ? stripAnsi(entry.stdout).trim() : '',
      entry.stderr ? stripAnsi(entry.stderr).trim() : '',
    ]
      .filter(Boolean)
      .join('\n');
    const trimmedOut = out.length > 6000 ? `${out.slice(0, 6000)}\n… (truncated)` : out;
    const prefix = isError
      ? `Command \`${entry.command}\` failed with exit code ${entry.exitCode}. Please diagnose and fix this error:`
      : `Here is the terminal output from \`${entry.command}\`:`;
    onSendToChat(`${prefix}\n\n\`\`\`\n${trimmedOut || '(no output)'}\n\`\`\``);
  };

  const handleTerminalContextMenu = (e: React.MouseEvent) => {
    const lastEntry = activeTab.entries[activeTab.entries.length - 1];
    openContextMenu(e, {
      title: 'Integrated Terminal',
      subtitle: `${activeTab.title} · ${promptLabel}`,
      items: [
        {
          id: 'term_new_tab',
          label: 'New Terminal Tab',
          icon: <Plus className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
          onSelect: handleAddTab,
        },
        {
          id: 'term_clear',
          label: 'Clear Output',
          shortcut: 'Ctrl+L',
          icon: <Trash2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
          onSelect: handleClear,
        },
        ...(lastEntry && !lastEntry.running
          ? [
              { type: 'separator' as const, id: 'sep_term_chat' },
              {
                id: 'term_send_last',
                label:
                  lastEntry.exitCode !== 0
                    ? 'Ask Agent to Fix Last Error'
                    : 'Send Last Output to Chat',
                icon: <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />,
                onSelect: () => handleSendEntryToChat(lastEntry, lastEntry.exitCode !== 0),
              },
            ]
          : []),
        { type: 'separator', id: 'sep_term_layout' },
        {
          id: 'term_expand',
          label: expanded ? 'Restore Height' : 'Expand Terminal',
          icon: expanded ? (
            <Minimize2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          ),
          onSelect: () => setExpanded((v) => !v),
        },
        {
          id: 'term_close',
          label: 'Close Terminal',
          shortcut: 'Ctrl+`',
          icon: <X className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
          onSelect: onClose,
        },
      ],
    });
  };

  const promptLabel = `${projectName || 'project'}${activeTab.cwd ? `/${activeTab.cwd}` : ''}`;

  return (
    <div
      onContextMenu={handleTerminalContextMenu}
      style={{ height: expanded ? Math.max(440, termResize.size) : termResize.size }}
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
      {/* Header bar with tabs & actions */}
      <div className="shrink-0 h-8 px-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 select-none">
        <div className="flex items-center gap-1 min-w-0 overflow-x-auto">
          <span className="inline-flex items-center gap-1.5 px-1.5 text-[11px] font-mono font-semibold text-[var(--text-primary)] shrink-0">
            <Terminal className="w-3.5 h-3.5 text-[var(--accent)]" />
            Terminal
          </span>
          <span className="h-3.5 w-px bg-[var(--border-subtle)] mx-0.5 shrink-0" />
          {tabs.map((tab) => {
            const active = tab.id === activeTab.id;
            return (
              <div
                key={tab.id}
                className={`group h-6 pl-2 pr-1 rounded-[var(--radius-sm)] text-[11px] font-mono inline-flex items-center gap-1 shrink-0 transition-colors ${
                  active
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveTabId(tab.id);
                    setHistoryIdx(-1);
                  }}
                  className="truncate max-w-[110px] cursor-pointer"
                >
                  {tab.title}
                </button>
                <button
                  type="button"
                  onClick={() => handleCloseTab(tab.id)}
                  title="Close terminal tab"
                  className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={handleAddTab}
            title="New terminal tab"
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {canRun && (
            <div className="hidden md:flex items-center gap-1 mr-1">
              {QUICK_COMMANDS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isRunning}
                  onClick={() => void runCommand(q)}
                  className="px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={handleClear}
            title="Clear terminal (Ctrl+L)"
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? 'Restore height' : 'Expand terminal'}
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close terminal (Ctrl+`)"
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Output area */}
      <div
        ref={scrollRef}
        onClick={() => inputRef.current?.focus()}
        className="flex-1 overflow-y-auto px-3 py-2 font-mono text-[11.5px] leading-relaxed space-y-2.5 cursor-text"
      >
        {!canRun ? (
          <div className="text-[var(--text-secondary)] text-[11px] py-2">
            Attach a project folder in <span className="text-[var(--text-primary)] font-semibold">eay-gateway</span> to run interactive shell commands scoped to this project.
          </div>
        ) : activeTab.entries.length === 0 ? (
          <div className="text-[var(--text-muted)] text-[11px]">
            Interactive project shell scoped to <span className="text-[var(--text-primary)]">{promptLabel}</span>. Type a command and press Enter (supports <code className="text-[var(--text-primary)]">cd</code>, <code className="text-[var(--text-primary)]">↑/↓</code> history, <code className="text-[var(--text-primary)]">Ctrl+L</code> clear).
          </div>
        ) : (
          activeTab.entries.map((entry) => {
            const failed = !entry.running && entry.exitCode !== 0;
            return (
              <div key={entry.id} className="group space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-emerald-500 dark:text-emerald-400 shrink-0">➜</span>
                    <span className="text-[var(--accent)] shrink-0 truncate max-w-[200px]">
                      {projectName || 'project'}
                      {entry.cwd ? `/${entry.cwd}` : ''}
                    </span>
                    <span className="text-[var(--text-primary)] break-all">{entry.command}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {entry.running ? (
                      <span className="inline-flex items-center gap-1 text-[10px] text-amber-500">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        running
                      </span>
                    ) : (
                      <>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9.5px] tabular-nums ${
                            failed
                              ? 'bg-red-500/15 text-red-500 dark:text-red-400 border border-red-500/30'
                              : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                          }`}
                        >
                          {entry.timedOut ? 'timeout' : `exit ${entry.exitCode}`} · {entry.durationMs}ms
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopyEntry(entry);
                          }}
                          title="Copy output"
                          className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          {copiedId === entry.id ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSendEntryToChat(entry, failed);
                          }}
                          title={failed ? 'Send error to chat so the agent can fix it' : 'Send output to chat'}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-sans transition-colors cursor-pointer ${
                            failed
                              ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300 hover:bg-amber-500/30 border border-amber-500/30'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          <Sparkles className="w-2.5 h-2.5" />
                          {failed ? 'Ask Agent to Fix' : 'To Chat'}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {entry.stdout && (
                  <pre className="whitespace-pre-wrap break-words text-[var(--text-primary)] pl-4 m-0">
                    {renderAnsiText(entry.stdout)}
                  </pre>
                )}
                {entry.stderr && (
                  <pre className="whitespace-pre-wrap break-words text-red-500 dark:text-red-300/95 pl-4 m-0">
                    {renderAnsiText(entry.stderr)}
                  </pre>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Prompt Input Bar */}
      <div className="shrink-0 px-3 py-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-2 font-mono text-[12px]">
        <span className="text-emerald-500 dark:text-emerald-400 shrink-0">➜</span>
        <span className="text-[var(--accent)] shrink-0 truncate max-w-[180px] text-[11px]">
          {promptLabel}
        </span>
        <span className="text-[var(--text-muted)] shrink-0">$</span>
        <input
          ref={inputRef}
          type="text"
          value={input}
          disabled={!canRun || isRunning}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            !canRun
              ? 'Connect a project with a folder to run commands…'
              : isRunning
              ? 'Running command…'
              : 'Type a command (e.g. git status, npm test, ls -la)…'
          }
          className="flex-1 bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none disabled:opacity-50"
          autoComplete="off"
          spellCheck={false}
        />
        <button
          type="button"
          disabled={!canRun || isRunning || !input.trim()}
          onClick={() => void runCommand(input)}
          title="Run command (Enter)"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[10.5px] disabled:opacity-40 transition-colors cursor-pointer"
        >
          {isRunning ? <Loader2 className="w-3 h-3 animate-spin" /> : <CornerDownLeft className="w-3 h-3" />}
          Run
        </button>
      </div>
    </div>
  );
};
