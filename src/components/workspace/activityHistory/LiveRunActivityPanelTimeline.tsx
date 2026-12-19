import { ChevronDown, ChevronRight, ExternalLink, Globe } from 'lucide-react';
import { GatewayEvent } from '../../../types/gateway';
import { summarizeMessage } from '../../../lib/workspace/activityHistory/liveRunActivityPanelText';
import { PhaseIcon } from './LiveRunActivityPanelPhaseIcon';

export interface LiveRunActivityPanelTimelineProps {
  visibleEvents: GatewayEvent[];
  hasPlanSteps: boolean;
  isStreaming: boolean;
  isAwaitingAnswer: boolean;
  expandedEventKey: string | null;
  setExpandedEventKey: (key: string | null) => void;
  onOpenFile?: (path: string, preferDiff?: boolean) => void;
}

/** Step-by-step filtered activity timeline. */
export function LiveRunActivityPanelTimeline({
  visibleEvents,
  hasPlanSteps,
  isStreaming,
  isAwaitingAnswer,
  expandedEventKey,
  setExpandedEventKey,
  onOpenFile,
}: LiveRunActivityPanelTimelineProps) {
  return (
    <div
      className={`space-y-1 max-h-52 overflow-y-auto pr-1 ${
        hasPlanSteps ? 'pt-2 border-t border-[var(--border-subtle)]/60' : ''
      }`}
    >
      {visibleEvents.map((ev, idx, arr) => {
        const isFailover = ev.phase === 'failover';
        const isTool = ev.phase === 'calling_tool';
        const rowKey = `${ev.id || 'ev'}-${ev.ts || idx}-${idx}`;
        const hasDetails = Boolean(
          ev.meta?.diff || ev.meta?.output_preview || ev.meta?.command
        );
        const isExpanded = expandedEventKey === rowKey;
        const filePath = ev.meta?.path || ev.meta?.file;
        const actionLower = (ev.meta?.action || '').toLowerCase();
        const canOpenFile = Boolean(
          onOpenFile && filePath && actionLower !== 'deleted'
        );
        const preferDiff = actionLower === 'edited' || actionLower === 'modified';

        return (
          <div key={rowKey} className="space-y-1">
            <div className="flex items-start justify-between gap-2 text-[11.5px] leading-snug">
              <div className="flex items-start gap-2 min-w-0">
                {hasDetails ? (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedEventKey(isExpanded ? null : rowKey)
                    }
                    className="mt-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                    title="Toggle tool details"
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronRight className="w-3 h-3" />
                    )}
                  </button>
                ) : ev.meta?.action === 'Searched Web' ||
                  ev.meta?.action === 'Fetched' ? (
                  <span className="mt-0.5">
                    <Globe
                      className={`w-3.5 h-3.5 text-sky-400 shrink-0 ${
                        isStreaming && idx === arr.length - 1 ? 'animate-pulse' : ''
                      }`}
                    />
                  </span>
                ) : (
                  <span className="mt-0.5">
                    <PhaseIcon
                      phase={ev.phase}
                      spinning={isStreaming && idx === arr.length - 1 && !isAwaitingAnswer}
                    />
                  </span>
                )}
                <div className="min-w-0">
                  <span
                    onClick={() =>
                      hasDetails
                        ? setExpandedEventKey(isExpanded ? null : rowKey)
                        : undefined
                    }
                    className={`${hasDetails ? 'cursor-pointer hover:underline' : ''} ${
                      isFailover
                        ? 'text-amber-300/90 break-words'
                        : isTool
                          ? 'text-[var(--text-primary)] break-words'
                          : 'text-[var(--text-secondary)] break-words'
                    }`}
                  >
                    {ev.agent && (
                      <span className="font-mono text-[10.5px] text-[var(--accent)] mr-1.5">
                        {ev.agent}
                      </span>
                    )}
                    {summarizeMessage(ev)}
                  </span>
                  {(ev.meta?.added !== undefined ||
                    ev.meta?.removed !== undefined) && (
                    <span className="ml-1.5 font-mono text-[10px] tabular-nums">
                      {ev.meta.added ? (
                        <span className="text-emerald-400">
                          +{ev.meta.added}
                        </span>
                      ) : null}{' '}
                      {ev.meta.removed ? (
                        <span className="text-red-400">
                          -{ev.meta.removed}
                        </span>
                      ) : null}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 font-mono">
                {canOpenFile && filePath && (
                  <button
                    type="button"
                    onClick={() => onOpenFile?.(filePath, preferDiff)}
                    className="inline-flex items-center gap-0.5 text-[10px] text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                    title={
                      preferDiff ? `View diff for ${filePath}` : `Open ${filePath}`
                    }
                  >
                    <ExternalLink className="w-2.5 h-2.5" />
                  </button>
                )}
                {ev.meta?.duration_ms ? (
                  <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                    {ev.meta.duration_ms}ms
                  </span>
                ) : null}
              </div>
            </div>

            {isExpanded && hasDetails && (
              <div className="ml-5 p-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-code)] text-[10.5px] font-mono space-y-1.5 overflow-x-auto max-h-44 overflow-y-auto">
                {ev.meta?.command && (
                  <div className="text-[var(--text-secondary)]">
                    $ {ev.meta.command}
                  </div>
                )}
                {ev.meta?.diff && (
                  <pre className="m-0 leading-relaxed">
                    {ev.meta.diff.split('\n').map((line, li) => (
                      <div
                        key={li}
                        className={
                          line.startsWith('+ ')
                            ? 'text-emerald-400 bg-emerald-500/10 px-1'
                            : line.startsWith('- ')
                              ? 'text-red-400 bg-red-500/10 px-1'
                              : 'text-[var(--text-muted)] px-1'
                        }
                      >
                        {line}
                      </div>
                    ))}
                  </pre>
                )}
                {ev.meta?.output_preview && !ev.meta?.diff && (
                  <pre className="m-0 text-[var(--text-secondary)] whitespace-pre-wrap break-words leading-relaxed">
                    {ev.meta.output_preview}
                  </pre>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
