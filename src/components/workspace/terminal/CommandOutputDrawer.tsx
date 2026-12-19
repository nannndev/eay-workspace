import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Loader2,
  Terminal,
  WrapText,
} from 'lucide-react';
import { GatewayEvent } from '../../../types/gateway';
import { renderAnsiText, stripAnsi } from '../../../lib/workspace/text/ansiParser';

export interface CommandRunEntry {
  id: string;
  command: string;
  cwd?: string;
  agent?: string | null;
  stdout: string;
  stderr: string;
  exitCode?: number;
  durationMs?: number;
  status: 'running' | 'ok' | 'error';
  ts?: number;
}

function isCommandEvent(ev: GatewayEvent): boolean {
  const toolName = (ev.meta?.tool || ev.tool || '').toLowerCase();
  if (ev.meta?.command) return true;
  if (toolName.includes('run_command') || toolName === 'bash' || toolName === 'shell' || toolName === 'exec') {
    return true;
  }
  return false;
}

function appendChunk(existing: string, incoming?: string): string {
  if (!incoming) return existing;
  if (!existing) return incoming;
  // Avoid duplicating full-snapshot updates that start with what we already have
  if (incoming.startsWith(existing)) return incoming;
  if (existing.endsWith(incoming)) return existing;
  return existing.endsWith('\n') ? `${existing}${incoming}` : `${existing}\n${incoming}`;
}

/**
 * Extracts and groups `eay_project/run_command` tool events into live terminal
 * execution entries with merged stdout/stderr, exit codes, and durations.
 */
export function extractCommandRuns(
  events: GatewayEvent[],
  isStreaming: boolean
): CommandRunEntry[] {
  const runs: CommandRunEntry[] = [];
  const byKey = new Map<string, CommandRunEntry>();

  events.forEach((ev, index) => {
    if (!isCommandEvent(ev)) return;

    const rawCmd =
      (typeof ev.meta?.command === 'string' && ev.meta.command.trim()) ||
      (ev.message && ev.phase === 'calling_tool' ? ev.message.split('\n')[0].trim() : '') ||
      (ev.meta?.tool || ev.tool || 'run_command');

    const key = ev.id
      ? `id:${ev.id}`
      : `cmd:${ev.agent || ''}:${rawCmd}`;

    let entry = byKey.get(key);

    // If the same command is triggered again after a previous finished run, start a fresh entry
    if (entry && ev.phase === 'calling_tool' && entry.status !== 'running') {
      entry = undefined;
    }

    if (!entry) {
      entry = {
        id: ev.id || `cmd-${index}-${rawCmd.slice(0, 24)}`,
        command: rawCmd,
        cwd: typeof ev.meta?.cwd === 'string' ? ev.meta.cwd : undefined,
        agent: ev.agent,
        stdout: '',
        stderr: '',
        status: 'running',
        ts: ev.ts,
      };
      runs.push(entry);
      byKey.set(key, entry);
    }

    if (typeof ev.meta?.cwd === 'string' && ev.meta.cwd) {
      entry.cwd = ev.meta.cwd;
    }

    const metaStdout = typeof ev.meta?.stdout === 'string' ? ev.meta.stdout : undefined;
    const metaStderr = typeof ev.meta?.stderr === 'string' ? ev.meta.stderr : undefined;
    const metaOutput = typeof ev.meta?.output === 'string' ? ev.meta.output : undefined;

    if (metaStdout) entry.stdout = appendChunk(entry.stdout, metaStdout);
    if (metaStderr) entry.stderr = appendChunk(entry.stderr, metaStderr);
    if (metaOutput && !metaStdout) entry.stdout = appendChunk(entry.stdout, metaOutput);

    // Fallback: if output arrives in ev.message and isn't just the command headline
    if (
      !metaStdout &&
      !metaStderr &&
      !metaOutput &&
      ev.message &&
      ev.message.trim() !== rawCmd &&
      ev.phase !== 'calling_tool'
    ) {
      if (ev.phase === 'failed') {
        entry.stderr = appendChunk(entry.stderr, ev.message);
      } else {
        entry.stdout = appendChunk(entry.stdout, ev.message);
      }
    }

    if (typeof ev.meta?.exit_code === 'number') {
      entry.exitCode = ev.meta.exit_code;
      entry.status = ev.meta.exit_code === 0 ? 'ok' : 'error';
    }

    if (typeof ev.meta?.duration_ms === 'number') {
      entry.durationMs = ev.meta.duration_ms;
      if (entry.status === 'running') {
        entry.status = ev.phase === 'failed' ? 'error' : 'ok';
      }
    }

    if (ev.phase === 'failed' || ev.phase === 'cancelled' || ev.phase === 'denied') {
      entry.status = 'error';
    } else if (ev.phase === 'completed') {
      if (entry.status === 'running') {
        entry.status = entry.exitCode && entry.exitCode !== 0 ? 'error' : 'ok';
      }
    }
  });

  // Once the whole turn finishes streaming, mark any remaining 'running' command as settled
  if (!isStreaming) {
    for (const run of runs) {
      if (run.status === 'running') {
        run.status = run.exitCode && run.exitCode !== 0 ? 'error' : 'ok';
      }
    }
  }

  return runs;
}

interface CommandOutputDrawerProps {
  events: GatewayEvent[];
  isStreaming: boolean;
}

export const CommandOutputDrawer: React.FC<CommandOutputDrawerProps> = ({
  events,
  isStreaming,
}) => {
  const runs = useMemo(() => extractCommandRuns(events, isStreaming), [events, isStreaming]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [userExpanded, setUserExpanded] = useState<boolean | null>(null);
  const [wrapLines, setWrapLines] = useState(true);
  const [copied, setCopied] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);

  const hasRunning = runs.some((r) => r.status === 'running');
  const isOpen = userExpanded !== null ? userExpanded : isStreaming || hasRunning;

  // Keep latest command focused when new commands stream in
  useEffect(() => {
    if (runs.length > 0) {
      setSelectedIdx(runs.length - 1);
    }
  }, [runs.length]);

  const activeRun = runs[Math.min(selectedIdx, Math.max(0, runs.length - 1))];

  // Auto-scroll terminal output to bottom while streaming
  useEffect(() => {
    if (!isOpen || !viewportRef.current) return;
    viewportRef.current.scrollTop = viewportRef.current.scrollHeight;
  }, [isOpen, activeRun?.stdout, activeRun?.stderr]);

  if (runs.length === 0 || !activeRun) return null;

  const combinedPlain = stripAnsi(
    [activeRun.stdout, activeRun.stderr].filter(Boolean).join('\n')
  );

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    const payload = combinedPlain || `$ ${activeRun.command}`;
    navigator.clipboard.writeText(payload).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden">
      {/* Terminal Drawer Header */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setUserExpanded(!isOpen)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setUserExpanded(!isOpen);
          }
        }}
        className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 bg-[var(--bg-surface)]/80 hover:bg-[var(--bg-hover)]/50 transition-colors cursor-pointer select-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Terminal className="w-3.5 h-3.5 text-[var(--icon-terminal)] shrink-0" />
          <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-[var(--text-secondary)] shrink-0">
            Terminal
          </span>
          {runs.length > 1 && (
            <span className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-muted)] tabular-nums shrink-0">
              {runs.length} cmds
            </span>
          )}
          <code className="text-[11px] font-mono text-[var(--text-primary)] truncate">
            $ {activeRun.command}
          </code>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeRun.status === 'running' ? (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-mono">
              <Loader2 className="w-2.5 h-2.5 animate-spin" />
              running
            </span>
          ) : activeRun.status === 'error' ? (
            <span className="px-1.5 py-0.5 rounded bg-red-500/15 text-red-400 text-[10px] font-mono tabular-nums">
              exit {activeRun.exitCode ?? 1}
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-mono tabular-nums">
              exit {activeRun.exitCode ?? 0}
            </span>
          )}

          {activeRun.durationMs !== undefined && (
            <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums hidden sm:inline">
              {activeRun.durationMs >= 1000
                ? `${(activeRun.durationMs / 1000).toFixed(2)}s`
                : `${activeRun.durationMs}ms`}
            </span>
          )}

          <button
            type="button"
            title={wrapLines ? 'Disable line wrap' : 'Enable line wrap'}
            onClick={(e) => {
              e.stopPropagation();
              setWrapLines((w) => !w);
            }}
            className={`p-1 rounded transition-colors cursor-pointer ${
              wrapLines
                ? 'text-[var(--text-primary)] bg-[var(--bg-hover)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <WrapText className="w-3 h-3" />
          </button>

          <button
            type="button"
            title="Copy clean output"
            onClick={handleCopy}
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="w-3 h-3 text-emerald-400" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
          </button>

          {isOpen ? (
            <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          )}
        </div>
      </div>

      {/* Collapsible ANSI Terminal Viewport */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="overflow-hidden border-t border-[var(--border-subtle)]"
          >
            {/* Multi-command tabs when >1 run_command executed in the turn */}
            {runs.length > 1 && (
              <div className="flex items-center gap-1 px-2 py-1.5 bg-[var(--bg-surface)]/50 border-b border-[var(--border-subtle)] overflow-x-auto">
                {runs.map((r, i) => {
                  const selected = i === Math.min(selectedIdx, runs.length - 1);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedIdx(i)}
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono transition-colors shrink-0 cursor-pointer ${
                        selected
                          ? 'bg-[var(--bg-code)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          r.status === 'running'
                            ? 'bg-[var(--accent)] animate-pulse'
                            : r.status === 'error'
                            ? 'bg-red-400'
                            : 'bg-emerald-400'
                        }`}
                      />
                      <span className="max-w-[160px] truncate">{r.command}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div
              ref={viewportRef}
              className="bg-[var(--bg-code)] px-3 py-2.5 max-h-64 overflow-auto font-mono text-[11.5px] leading-relaxed text-[var(--text-primary)]"
            >
              {/* Prompt line */}
              <div className="flex items-baseline gap-1.5 text-[11px] pb-1.5 mb-1.5 border-b border-[var(--border-subtle)]/50">
                {activeRun.cwd && (
                  <span className="text-[var(--syn-function)] shrink-0">{activeRun.cwd}</span>
                )}
                <span className="text-[var(--icon-terminal)] select-none shrink-0">$</span>
                <span className="text-[var(--text-primary)] font-medium break-all">
                  {activeRun.command}
                </span>
              </div>

              {/* stdout */}
              {activeRun.stdout && (
                <pre
                  className={`m-0 font-mono text-[11.5px] leading-relaxed ${
                    wrapLines ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
                  }`}
                >
                  {renderAnsiText(activeRun.stdout)}
                </pre>
              )}

              {/* stderr */}
              {activeRun.stderr && (
                <div className={activeRun.stdout ? 'mt-2 pt-2 border-t border-red-500/20' : ''}>
                  <div className="text-[9.5px] uppercase tracking-wider text-red-400/80 mb-0.5 select-none">
                    stderr
                  </div>
                  <pre
                    className={`m-0 font-mono text-[11.5px] leading-relaxed text-red-300 ${
                      wrapLines ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
                    }`}
                  >
                    {renderAnsiText(activeRun.stderr)}
                  </pre>
                </div>
              )}

              {/* Empty state while still running or when command succeeded silently */}
              {!activeRun.stdout && !activeRun.stderr && (
                <div className="text-[11px] text-[var(--text-muted)] italic">
                  {activeRun.status === 'running'
                    ? 'Waiting for command output…'
                    : '(no output captured)'}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
