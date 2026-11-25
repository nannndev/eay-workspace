import React from 'react';
import {
  AlertCircle,
  CalendarRange,
  Check,
  Code2,
  Compass,
  Copy,
  MessageSquare,
  PenLine,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  GatewayApproval,
  GatewayConfig,
  GatewayHealth,
  WorkspaceMode,
  WorkspaceSession,
} from '../../types/gateway';
import { AgentSoundStyle, SnapshotLayout } from '../../types/theme';
import { approvalRemainingSeconds } from '../../lib/agents/approvalTimer';
import { playAgentSound } from '../../lib/audio/soundEffects';
import { ChatBranchExportControls } from './ChatBranchExportControls';
import {
  SessionSnapshotProps,
  SessionSnapshotUtilityControl,
} from './SessionScrubberBar';

interface WorkspaceBannersAndUtilityBarProps {
  health: GatewayHealth;
  config: GatewayConfig;
  copiedOriginCmd: boolean;
  onCopyCors: () => void;
  onOpenGatewaySettings: () => void;
  activeRunApprovals: GatewayApproval[];
  nowMs: number;
  onAnswerApproval: (approvalId: string, approve: boolean) => Promise<void>;
  session: WorkspaceSession;
  allSessions: WorkspaceSession[];
  projectName?: string | null;
  isStreaming: boolean;
  sessionTokenStats: { prompt: number; completion: number; total: number };
  snapshotLayout: SnapshotLayout;
  snapshotProps: SessionSnapshotProps;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  onSelectSession?: (sessionId: string) => void;
  onForkSession?: (options?: { upToMessageId?: string | null; upToCount?: number }) => void;
  onImportJsonSession?: (imported: WorkspaceSession) => void;
  agentSoundOn?: boolean;
  agentSoundStyle?: AgentSoundStyle;
  onToggleAgentSound?: () => void;
  activityHistoryOpen?: boolean;
  onToggleActivityHistory?: () => void;
}

const MODE_OPTIONS: Array<{
  id: WorkspaceMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'vibe', label: 'Code', icon: Code2 },
  { id: 'research', label: 'Research', icon: Compass },
  { id: 'writing', label: 'Writing', icon: PenLine },
  { id: 'general', label: 'Chat', icon: MessageSquare },
];

export const WorkspaceBannersAndUtilityBar: React.FC<WorkspaceBannersAndUtilityBarProps> = ({
  health,
  config,
  copiedOriginCmd,
  onCopyCors,
  onOpenGatewaySettings,
  activeRunApprovals,
  nowMs,
  onAnswerApproval,
  session,
  allSessions,
  projectName,
  isStreaming,
  sessionTokenStats,
  snapshotLayout,
  snapshotProps,
  onUpdateSession,
  onSelectSession,
  onForkSession,
  onImportJsonSession,
  agentSoundOn = true,
  agentSoundStyle = 'ping',
  onToggleAgentSound,
  activityHistoryOpen = false,
  onToggleActivityHistory,
}) => {
  return (
    <>
      {/* Disconnected / CORS helper strip (only when gateway isn't reachable) */}
      {health.status !== 'ok' && (
        <div className="px-5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 min-w-0 text-[var(--text-secondary)]">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">
              {health.status === 'cors_blocked'
                ? `Gateway blocked browser origin ${window.location.origin}.`
                : `Gateway unreachable at ${config.baseUrl}. Start eay-gateway locally to stream responses.`}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onCopyCors}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-[11px] text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap"
            >
              {copiedOriginCmd ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-[var(--text-muted)]" />
              )}
              <span>{copiedOriginCmd ? 'Copied launch cmd' : 'Copy --console-origin cmd'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenGatewaySettings}
              className="px-2.5 py-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
            >
              Configure
            </button>
          </div>
        </div>
      )}

      {/* Inline pending tool approval banner if any */}
      {activeRunApprovals.length > 0 && (
        <div className="px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
          {activeRunApprovals.map((app) => (
            <div
              key={app.id}
              className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="font-medium text-[var(--text-primary)]">
                  Approval required:
                </span>
                <code className="font-mono text-[var(--text-secondary)] truncate">
                  {app.tool}
                </code>
                {app.agent && (
                  <span className="text-[var(--text-muted)]">· {app.agent}</span>
                )}
                {(() => {
                  const rem = approvalRemainingSeconds(app, nowMs);
                  return rem !== null ? (
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] tabular-nums shrink-0 ${
                        rem <= 15
                          ? 'bg-red-500/20 text-red-300 animate-pulse'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {rem}s left
                    </span>
                  ) : null;
                })()}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void onAnswerApproval(app.id, false)}
                  className="px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400 transition-colors"
                >
                  Deny
                </button>
                <button
                  type="button"
                  onClick={() => void onAnswerApproval(app.id, true)}
                  className="px-3 py-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-medium hover:opacity-90 transition-opacity"
                >
                  Approve
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Slim Chat Utility Bar: Quick Mode Switcher + Token Usage + Export Markdown */}
      <div className="px-5 py-1.5 border-b border-[var(--border-subtle)]/70 bg-[var(--bg-canvas)]/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          {MODE_OPTIONS.map((m) => {
            const Icon = m.icon;
            const active = session.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onUpdateSession((prev) => ({ ...prev, mode: m.id }))}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-[var(--text-muted)]">
          {sessionTokenStats.total > 0 && (
            <span
              title={`Prompt: ${sessionTokenStats.prompt.toLocaleString()} · Completion: ${sessionTokenStats.completion.toLocaleString()}`}
              className="px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] tabular-nums"
            >
              {sessionTokenStats.total >= 1000
                ? `${(sessionTokenStats.total / 1000).toFixed(1)}K`
                : sessionTokenStats.total}{' '}
              tok
            </span>
          )}
          {(snapshotLayout === 'popover' || snapshotLayout === 'inline') && (
            <SessionSnapshotUtilityControl {...snapshotProps} />
          )}
          {onToggleActivityHistory && (
            <button
              type="button"
              onClick={onToggleActivityHistory}
              aria-pressed={activityHistoryOpen}
              aria-label="Toggle session activity history"
              title="Toggle session activity heatmap & timeline"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activityHistoryOpen
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <CalendarRange
                className={`w-3 h-3 ${
                  activityHistoryOpen ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                }`}
              />
              <span>Activity</span>
            </button>
          )}
          {onToggleAgentSound && (
            <button
              type="button"
              onClick={() => {
                const nextOn = !agentSoundOn;
                onToggleAgentSound();
                if (nextOn) {
                  playAgentSound(agentSoundStyle);
                }
              }}
              aria-pressed={agentSoundOn}
              aria-label={
                agentSoundOn ? 'Mute agent action sounds' : 'Enable agent action sounds'
              }
              title={
                agentSoundOn
                  ? `Agent sound effects (${agentSoundStyle}): On`
                  : 'Agent sound effects: Off'
              }
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                agentSoundOn
                  ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {agentSoundOn ? (
                <Volume2 className="w-3 h-3 text-[var(--accent)]" />
              ) : (
                <VolumeX className="w-3 h-3" />
              )}
              <span className="hidden sm:inline">{agentSoundOn ? 'Sound' : 'Muted'}</span>
            </button>
          )}
          <ChatBranchExportControls
            session={session}
            allSessions={allSessions}
            projectName={projectName}
            disabled={isStreaming}
            onSelectSession={onSelectSession}
            onForkSession={onForkSession}
            onImportJsonSession={onImportJsonSession}
          />
        </div>
      </div>
    </>
  );
};
