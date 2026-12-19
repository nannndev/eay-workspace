import React from 'react';
import { ArrowUpRight, MessageSquare } from 'lucide-react';
import { WorkspaceSession } from '../../../types/gateway';
import { NAME_PRIVACY_CLASS } from '../../../lib/ui/privacy';
import { MODE_LABELS } from '../../../lib/workspace/activityHistory/sessionActivityHistoryPanelOptions';

export interface SessionActivityHistoryPanelInspectorProps {
  inspectedSession: WorkspaceSession;
  onSelectSession?: (sessionId: string) => void;
  onToggleExpanded?: () => void;
}

/** Right column in fullscreen: live session preview inspector. */
export const SessionActivityHistoryPanelInspector: React.FC<SessionActivityHistoryPanelInspectorProps> = ({
  inspectedSession,
  onSelectSession,
  onToggleExpanded,
}) => {
  return (
    <aside className="p-4 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3 sticky top-0">
      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
            Session Inspector
          </div>
          <h3 className={`text-xs font-semibold text-[var(--text-primary)] truncate mt-0.5 ${NAME_PRIVACY_CLASS}`}>
            {inspectedSession.title}
          </h3>
          <div
            className="text-[10.5px] font-mono text-[var(--text-muted)] mt-0.5 break-all"
            title={inspectedSession.model}
          >
            {MODE_LABELS[inspectedSession.mode]} · {inspectedSession.model} ·{' '}
            {inspectedSession.messages.length} msgs
          </div>
        </div>
        {onSelectSession && (
          <button
            type="button"
            onClick={() => {
              onToggleExpanded?.();
              onSelectSession(inspectedSession.id);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-sm)] text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 shrink-0 cursor-pointer"
          >
            <span>Open</span>
            <ArrowUpRight className="w-3 h-3" />
          </button>
        )}
      </div>

      {inspectedSession.skills && inspectedSession.skills.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {inspectedSession.skills.slice(0, 6).map((sk) => (
            <span
              key={sk}
              className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono text-[10px] text-[var(--text-secondary)]"
            >
              {sk === '*' ? 'Auto skills' : `@${sk}`}
            </span>
          ))}
        </div>
      )}

      <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
        {inspectedSession.messages.length === 0 ? (
          <p className="text-[11px] text-[var(--text-muted)] py-6 text-center">
            No messages in this session yet.
          </p>
        ) : (
          inspectedSession.messages.slice(-6).map((m) => (
            <div
              key={m.id}
              className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1"
            >
              <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)]">
                <span className="uppercase font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1">
                  <MessageSquare className="w-2.5 h-2.5" />
                  {m.role}
                </span>
                {m.model && (
                  <span className="break-all text-right" title={m.model}>
                    {m.model}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] line-clamp-4 whitespace-pre-wrap break-words">
                {m.content || (m.error ? `Error: ${m.error}` : '(tool / empty turn)')}
              </p>
            </div>
          ))
        )}
      </div>
    </aside>
  );
};
