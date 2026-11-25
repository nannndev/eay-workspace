import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useInRouterContext, useNavigate } from 'react-router';
import {
  Activity,
  ExternalLink,
  RefreshCw,
  Shuffle,
  Terminal,
  X,
} from 'lucide-react';
import {
  AGENT_CHARACTERS,
  CharacterId,
  getSavedAgentCharacterId,
} from '../../lib/agents/agentCharacters';
import { EayLogo } from '../ui/EayLogo';
import { GatewayEvent, GatewaySubagentRun } from '../../types/gateway';

export type CharacterModalMode = 'swap' | 'logs' | null;

function OpenActivityLink({ onDone }: { onDone: () => void }) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => {
        onDone();
        navigate('/activity');
      }}
      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
    >
      <ExternalLink className="w-3 h-3" />
      <span>Open Activity</span>
    </button>
  );
}

function SafeActivityNavButton({ onDone }: { onDone: () => void }) {
  const inRouter = useInRouterContext();
  if (!inRouter) return null;
  return <OpenActivityLink onDone={onDone} />;
}

interface CharacterQuickActionsPortalProps {
  modalMode: CharacterModalMode;
  targetAgentKey: string;
  displayName: string;
  notice: string | null;
  events: readonly GatewayEvent[];
  subagentRuns: readonly GatewaySubagentRun[];
  isConnected: boolean;
  onRefreshLogs?: () => Promise<void> | void;
  onSwapCharacter: (nextId: CharacterId | null) => void;
  onCloseModal: () => void;
  renderCharacterPreview: (id: CharacterId) => React.ReactNode;
}

const LOG_PHASES = ['all', 'thinking', 'calling_tool', 'completed', 'failed'] as const;

export const CharacterQuickActionsPortal: React.FC<CharacterQuickActionsPortalProps> = ({
  modalMode,
  targetAgentKey,
  displayName,
  notice,
  events,
  subagentRuns,
  isConnected,
  onRefreshLogs,
  onSwapCharacter,
  onCloseModal,
  renderCharacterPreview,
}) => {
  const [phaseFilter, setPhaseFilter] = useState<(typeof LOG_PHASES)[number]>('all');
  const [refreshing, setRefreshing] = useState(false);

  const savedId = getSavedAgentCharacterId(targetAgentKey);
  const inRouterSafe = typeof document !== 'undefined';

  useEffect(() => {
    if (!modalMode) return;
    setPhaseFilter('all');
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onCloseModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalMode, onCloseModal]);

  const matchingRuns = useMemo(() => {
    const key = targetAgentKey.toLowerCase();
    if (key === 'eay') return subagentRuns.slice(0, 12);
    return subagentRuns.filter((run) => {
      const candidates = [run.agent, run.role, run.model]
        .filter(Boolean)
        .map((s) => String(s).toLowerCase().replace(/^agent\//, ''));
      return candidates.some((c) => c === key || c.includes(key));
    });
  }, [subagentRuns, targetAgentKey]);

  const matchingRunIds = useMemo(
    () => new Set(matchingRuns.map((r) => r.id)),
    [matchingRuns]
  );

  const filteredEvents = useMemo(() => {
    const key = targetAgentKey.toLowerCase();
    const agentScoped =
      key === 'eay'
        ? events
        : events.filter((ev) => {
            const evAgent = (ev.agent || '').toLowerCase().replace(/^agent\//, '');
            const evModel = (ev.model || '').toLowerCase().replace(/^agent\//, '');
            return (
              evAgent === key ||
              evAgent.includes(key) ||
              evModel === key ||
              evModel.includes(key) ||
              (ev.run_id ? matchingRunIds.has(ev.run_id) : false)
            );
          });
    const list =
      phaseFilter === 'all'
        ? agentScoped
        : agentScoped.filter((ev) => ev.phase === phaseFilter);
    return list.slice(0, 60);
  }, [events, targetAgentKey, matchingRunIds, phaseFilter]);

  if (!inRouterSafe) return null;
  if (!modalMode && !notice) return null;

  const handleRefresh = async () => {
    if (!onRefreshLogs || refreshing) return;
    setRefreshing(true);
    try {
      await onRefreshLogs();
    } finally {
      setRefreshing(false);
    }
  };

  return createPortal(
    <>
      {modalMode === 'swap' && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          onClick={onCloseModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Swap character for ${displayName}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70">
              <div className="flex items-center gap-2 min-w-0">
                <Shuffle className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    Swap Character
                  </div>
                  <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                    {targetAgentKey === 'eay' ? 'default companion · eay' : `agent/${targetAgentKey}`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseModal}
                aria-label="Close swap character modal"
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[70vh] overflow-y-auto">
              <button
                type="button"
                onClick={() => onSwapCharacter(null)}
                aria-pressed={savedId === null}
                className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-[var(--radius-sm)] border text-[11px] font-mono transition-colors cursor-pointer min-h-[88px] ${
                  savedId === null
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                <EayLogo size={32} animated={false} interactive={false} className="opacity-55" />
                <span className="text-[10.5px] opacity-85">Auto · by role</span>
              </button>

              {AGENT_CHARACTERS.map((ch) => {
                const selected = savedId === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onSwapCharacter(ch.id)}
                    aria-pressed={selected}
                    title={`${ch.name} — ${ch.tagline}`}
                    className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-[var(--radius-sm)] border text-[11px] transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {renderCharacterPreview(ch.id)}
                    <span className="font-mono text-[10.5px] truncate max-w-full">
                      {ch.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {modalMode === 'logs' && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          onClick={onCloseModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Logs for ${displayName}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
          >
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70">
              <div className="flex items-center gap-2 min-w-0">
                <Terminal className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    Agent Logs · {displayName}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--text-muted)] truncate tabular-nums">
                    {targetAgentKey === 'eay' ? 'gateway-stream' : `agent/${targetAgentKey}`} ·{' '}
                    {filteredEvents.length} events · {matchingRuns.length} runs
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <SafeActivityNavButton onDone={onCloseModal} />
                {onRefreshLogs && (
                  <button
                    type="button"
                    onClick={() => void handleRefresh()}
                    disabled={!isConnected || refreshing}
                    title="Refresh gateway events"
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
                    <span>Sync</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCloseModal}
                  aria-label="Close agent logs modal"
                  className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="flex items-center gap-1 flex-wrap">
                {LOG_PHASES.map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() => setPhaseFilter(ph)}
                    className={`px-2 py-0.5 text-[10.5px] font-mono rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                      phaseFilter === ph
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--accent)]/40'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-transparent'
                    }`}
                  >
                    {ph}
                  </button>
                ))}
              </div>
              <span className="text-[10.5px] font-mono text-[var(--text-muted)]">
                {isConnected ? 'Live gateway stream' : 'Gateway offline'}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]/70">
              {matchingRuns.length > 0 && (
                <div className="px-4 py-2.5 bg-[var(--bg-canvas)]/40 space-y-1">
                  <div className="text-[10.5px] font-mono text-[var(--text-muted)]">
                    Recent subagent runs
                  </div>
                  <div className="space-y-1">
                    {matchingRuns.slice(0, 4).map((run) => (
                      <div
                        key={run.id}
                        className="flex items-center justify-between gap-3 text-[11px] font-mono"
                      >
                        <span className="text-[var(--text-primary)] truncate">
                          {run.role || run.agent || run.id} · {run.phase || run.status || 'active'}
                        </span>
                        <span className="text-[var(--text-muted)] shrink-0 tabular-nums">
                          {run.status || 'running'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {filteredEvents.length === 0 ? (
                <div className="p-8 text-center space-y-1.5">
                  <Activity className="w-5 h-5 text-[var(--text-muted)] mx-auto" />
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    No activity events yet for {targetAgentKey === 'eay' ? 'this agent' : `agent/${targetAgentKey}`}
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] m-0">
                    {isConnected
                      ? 'Events will stream here automatically when this agent plans, calls tools, or completes runs.'
                      : 'Connect to eay-gateway to stream live agent telemetry and execution traces.'}
                  </p>
                </div>
              ) : (
                filteredEvents.map((ev, idx) => (
                  <div
                    key={`${ev.id || idx}-${ev.ts || idx}`}
                    className="px-4 py-2 text-[11px] font-mono flex items-start justify-between gap-3 hover:bg-[var(--bg-hover)]/40"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 text-[var(--text-primary)]">
                        <span className="font-semibold">{ev.phase || 'event'}</span>
                        {ev.meta?.tool && (
                          <span className="text-[var(--accent)]">· {ev.meta.tool}</span>
                        )}
                        {ev.ts && (
                          <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                            {new Date(ev.ts).toLocaleTimeString()}
                          </span>
                        )}
                      </div>
                      <div className="text-[var(--text-secondary)] truncate">
                        {[ev.message, ev.meta?.file, ev.meta?.command, ev.model]
                          .filter(Boolean)
                          .join(' · ') || ev.run_id || '—'}
                      </div>
                    </div>
                    {typeof ev.meta?.duration_ms === 'number' && (
                      <span className="shrink-0 text-[10.5px] text-[var(--text-muted)] tabular-nums">
                        {ev.meta.duration_ms}ms
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 z-[120] px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md text-xs font-mono text-[var(--text-primary)] shadow-lg"
        >
          {notice}
        </div>
      )}
    </>,
    document.body
  );
};
