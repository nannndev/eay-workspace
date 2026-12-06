import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarRange,
  Check,
  ChevronDown,
  Code2,
  Compass,
  Copy,
  LayoutPanelLeft,
  MessageSquare,
  MoreHorizontal,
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
import { AgentSoundStyle, SnapshotLayout, StickmanWhipSettings } from '../../types/theme';
import { approvalRemainingSeconds } from '../../lib/agents/approvalTimer';
import { playAgentSound } from '../../lib/audio/soundEffects';
import { PaneWidthTier } from '../../hooks/ui/useContainerWidth';
import { AnchoredPopover } from '../ui/AnchoredPopover';
import { ChatBranchExportControls } from './ChatBranchExportControls';
import {
  SessionSnapshotProps,
  SessionSnapshotUtilityControl,
} from './SessionScrubberBar';
import { WhipSettingsPopover } from './WhipSettingsPopover';

interface WorkspaceBannersAndUtilityBarProps {
  health: GatewayHealth;
  config: GatewayConfig;
  copiedOriginCmd: boolean;
  onCopyCors: () => void;
  onOpenGatewaySettings: () => void;
  showGatewayBanner?: boolean;
  paneTier?: PaneWidthTier;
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
  stickmanWhipOn?: boolean;
  onToggleStickmanWhip?: () => void;
  stickmanWhipSettings?: StickmanWhipSettings;
  onUpdateStickmanWhipSettings?: (patch: Partial<StickmanWhipSettings>) => void;
  activityHistoryOpen?: boolean;
  onToggleActivityHistory?: () => void;
  splitLayoutVisible?: boolean;
  splitPaneCount?: number;
  onToggleSplitLayout?: () => void;
}

const StickmanWhipIcon: React.FC<{ className?: string }> = ({ className = 'w-3 h-3' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    <circle cx="4.5" cy="3.5" r="1.7" stroke="currentColor" strokeWidth="1.4" />
    <path
      d="M4.5 5.4V10M4.5 10L2.3 13.5M4.5 10L6.8 13.5M4.5 7.2L8 6.4"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M8.2 6.4C10.5 4.2 12 8.2 14.5 6.8"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </svg>
);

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
  showGatewayBanner = true,
  paneTier = 'wide',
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
  stickmanWhipOn = true,
  onToggleStickmanWhip,
  stickmanWhipSettings,
  onUpdateStickmanWhipSettings,
  activityHistoryOpen = false,
  onToggleActivityHistory,
  splitLayoutVisible = true,
  splitPaneCount = 1,
  onToggleSplitLayout,
}) => {
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [utilityMenuOpen, setUtilityMenuOpen] = useState(false);
  const [whipMenuOpen, setWhipMenuOpen] = useState(false);
  const modeBtnRef = useRef<HTMLButtonElement | null>(null);
  const utilityBtnRef = useRef<HTMLButtonElement | null>(null);
  const whipBtnRef = useRef<HTMLButtonElement | null>(null);

  const isCompact = paneTier === 'compact';
  const isMedium = paneTier === 'medium';
  const isWide = paneTier === 'wide';

  const activeModeObj =
    MODE_OPTIONS.find((m) => m.id === session.mode) || MODE_OPTIONS[0];
  const ActiveModeIcon = activeModeObj.icon;

  const hasCompactUtilityItems = Boolean(
    onToggleActivityHistory || onToggleSplitLayout || onToggleAgentSound || onToggleStickmanWhip
  );
  const hasActiveCompactUtility = Boolean(
    activityHistoryOpen || (onToggleSplitLayout && splitLayoutVisible)
  );

  return (
    <>
      {/* Disconnected / CORS helper strip (rendered here only when not hoisted to WorkspaceView) */}
      {showGatewayBanner && health.status !== 'ok' && (
        <div className="px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0 flex-1 text-[var(--text-secondary)]">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">
              {health.status === 'cors_blocked'
                ? `Gateway blocked browser origin ${window.location.origin}.`
                : health.status === 'unauthorized'
                  ? `Gateway is online at ${config.baseUrl}, but requires an Admin Token (401).`
                  : `Gateway unreachable at ${config.baseUrl}. Start eay-gateway locally to stream responses.`}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {health.status !== 'unauthorized' && (
              <button
                type="button"
                onClick={onCopyCors}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-[11px] text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedOriginCmd ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 text-[var(--text-muted)]" />
                )}
                <span>{copiedOriginCmd ? 'Copied launch cmd' : 'Copy --console-origin cmd'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenGatewaySettings}
              className="px-2 py-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap cursor-pointer"
            >
              {health.status === 'unauthorized' ? 'Enter Admin Token' : 'Configure'}
            </button>
          </div>
        </div>
      )}

      {/* Inline pending tool approval banner if any */}
      {activeRunApprovals.length > 0 && (
        <div
          className={`${
            isCompact ? 'px-3 py-2' : 'px-5 py-3'
          } border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2`}
        >
          {activeRunApprovals.map((app) => (
            <div
              key={app.id}
              className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="font-medium text-[var(--text-primary)] shrink-0">
                  {isCompact ? 'Approve:' : 'Approval required:'}
                </span>
                <code className="font-mono text-[var(--text-secondary)] truncate">
                  {app.tool}
                </code>
                {!isCompact && app.agent && (
                  <span className="text-[var(--text-muted)] truncate">· {app.agent}</span>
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
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void onAnswerApproval(app.id, false)}
                  className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400 transition-colors cursor-pointer"
                >
                  Deny
                </button>
                <button
                  type="button"
                  onClick={() => void onAnswerApproval(app.id, true)}
                  className="px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-medium hover:opacity-90 transition-opacity cursor-pointer"
                >
                  Approve
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Slim Single-Row Chat Utility Bar: Container-responsive so it NEVER wraps or clips */}
      <div
        data-utility-bar-tier={paneTier}
        className={`${
          isCompact ? 'px-2.5' : isMedium ? 'px-3.5' : 'px-5'
        } py-1.5 border-b border-[var(--border-subtle)]/70 bg-[var(--bg-canvas)]/70 flex flex-nowrap items-center justify-between gap-1.5 text-[11px] min-w-0`}
      >
        {/* Left: Mode switcher — collapses to a compact dropdown in narrow split panes */}
        {isCompact ? (
          <div className="shrink-0">
            <button
              ref={modeBtnRef}
              type="button"
              onClick={() => {
                setUtilityMenuOpen(false);
                setModeMenuOpen((v) => !v);
              }}
              aria-label={`Workspace mode: ${activeModeObj.label}`}
              aria-expanded={modeMenuOpen}
              aria-haspopup="menu"
              title={`Mode: ${activeModeObj.label} (click to switch)`}
              className="h-6 inline-flex items-center gap-1 px-2 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-medium hover:border-[var(--border-strong)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <ActiveModeIcon className="w-3 h-3 text-[var(--accent)] shrink-0" />
              <span>{activeModeObj.label}</span>
              <ChevronDown className="w-2.5 h-2.5 text-[var(--text-muted)] shrink-0" />
            </button>

            <AnchoredPopover
              open={modeMenuOpen}
              anchorRef={modeBtnRef}
              onClose={() => setModeMenuOpen(false)}
              placement="bottom-start"
              width={168}
              ariaLabel="Workspace mode"
            >
              <div className="p-1 space-y-0.5">
                {MODE_OPTIONS.map((m) => {
                  const Icon = m.icon;
                  const active = session.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onUpdateSession((prev) => ({ ...prev, mode: m.id }));
                        setModeMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[11.5px] transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Icon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                        <span>{m.label}</span>
                      </span>
                      {active && <Check className="w-3 h-3 text-[var(--accent)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </AnchoredPopover>
          </div>
        ) : (
          <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shrink-0">
            {MODE_OPTIONS.map((m) => {
              const Icon = m.icon;
              const active = session.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  title={m.label}
                  aria-label={m.label}
                  onClick={() => onUpdateSession((prev) => ({ ...prev, mode: m.id }))}
                  className={`inline-flex items-center gap-1 ${
                    isMedium && !active ? 'px-1.5' : 'px-2'
                  } py-0.5 rounded-[var(--radius-sm)] transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  {(isWide || active) && <span>{m.label}</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* Right: Utility controls — icon-only in medium, consolidated menu in compact */}
        <div className="flex flex-nowrap items-center gap-1 font-mono text-[10.5px] text-[var(--text-muted)] min-w-0 shrink-0">
          {sessionTokenStats.total > 0 && (
            <span
              title={`Prompt: ${sessionTokenStats.prompt.toLocaleString()} · Completion: ${sessionTokenStats.completion.toLocaleString()}`}
              className="px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] tabular-nums whitespace-nowrap shrink-0"
            >
              {sessionTokenStats.total >= 1000
                ? `${(sessionTokenStats.total / 1000).toFixed(1)}K`
                : sessionTokenStats.total}
              {isCompact ? '' : ' tok'}
            </span>
          )}

          {!isCompact && (snapshotLayout === 'popover' || snapshotLayout === 'inline') && (
            <SessionSnapshotUtilityControl {...snapshotProps} />
          )}

          {!isCompact && onToggleActivityHistory && (
            <button
              type="button"
              onClick={onToggleActivityHistory}
              aria-pressed={activityHistoryOpen}
              aria-label="Toggle session activity history"
              title="Toggle session activity heatmap & timeline"
              className={`inline-flex items-center justify-center gap-1 ${
                isMedium ? 'h-6 w-6 p-0' : 'px-2 py-0.5'
              } rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activityHistoryOpen
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <CalendarRange
                className={`w-3 h-3 shrink-0 ${
                  activityHistoryOpen ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                }`}
              />
              {isWide && <span>Activity</span>}
            </button>
          )}

          {!isCompact && onToggleSplitLayout && (
            <button
              type="button"
              onClick={onToggleSplitLayout}
              aria-pressed={splitLayoutVisible}
              aria-label="Toggle multi-pane split layout"
              title={
                splitLayoutVisible
                  ? 'Hide multi-pane split layout (focus single view)'
                  : 'Show multi-pane split layout manager'
              }
              className={`inline-flex items-center justify-center gap-1 ${
                isMedium ? 'h-6 w-6 p-0' : 'px-2 py-0.5'
              } rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                splitLayoutVisible
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <LayoutPanelLeft
                className={`w-3 h-3 shrink-0 ${
                  splitLayoutVisible ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                }`}
              />
              {isWide && <span>Split Layout</span>}
              {isWide && !splitLayoutVisible && splitPaneCount > 1 && (
                <span className="font-mono text-[9.5px] text-[var(--accent)] tabular-nums">
                  {splitPaneCount}
                </span>
              )}
            </button>
          )}

          {!isCompact && onToggleAgentSound && (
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
              className={`inline-flex items-center justify-center gap-1 ${
                isMedium ? 'h-6 w-6 p-0' : 'px-2 py-0.5'
              } rounded-[var(--radius-sm)] border transition-colors shrink-0 cursor-pointer ${
                agentSoundOn
                  ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {agentSoundOn ? (
                <Volume2 className="w-3 h-3 text-[var(--accent)] shrink-0" />
              ) : (
                <VolumeX className="w-3 h-3 shrink-0" />
              )}
              {isWide && <span className="hidden sm:inline">{agentSoundOn ? 'Sound' : 'Muted'}</span>}
            </button>
          )}

          {!isCompact && onToggleStickmanWhip && (
            <>
              <button
                ref={whipBtnRef}
                type="button"
                onClick={() => {
                  if (onUpdateStickmanWhipSettings) {
                    setModeMenuOpen(false);
                    setUtilityMenuOpen(false);
                    setWhipMenuOpen((v) => !v);
                  } else {
                    onToggleStickmanWhip();
                  }
                }}
                aria-expanded={onUpdateStickmanWhipSettings ? whipMenuOpen : undefined}
                aria-haspopup={onUpdateStickmanWhipSettings ? 'dialog' : undefined}
                aria-pressed={onUpdateStickmanWhipSettings ? undefined : stickmanWhipOn}
                aria-label="Whip Settings"
                title={
                  stickmanWhipOn
                    ? 'Stickman whip: On — click to customize speed, frequency & sound'
                    : 'Stickman whip: Off — click to enable & configure'
                }
                className={`inline-flex items-center justify-center gap-1 ${
                  isMedium ? 'h-6 w-6 p-0' : 'px-2 py-0.5'
                } rounded-[var(--radius-sm)] border transition-colors shrink-0 cursor-pointer ${
                  whipMenuOpen || (stickmanWhipOn && isStreaming)
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                    : stickmanWhipOn
                      ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <StickmanWhipIcon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    stickmanWhipOn ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                  }`}
                />
                {isWide && <span className="hidden sm:inline">Whip</span>}
              </button>
            </>
          )}

          {/* Compact consolidated Pane Utilities button */}
          {isCompact && hasCompactUtilityItems && (
            <>
              <button
                ref={utilityBtnRef}
                type="button"
                onClick={() => {
                  setModeMenuOpen(false);
                  setUtilityMenuOpen((v) => !v);
                }}
                aria-label="Session utility controls"
                aria-expanded={utilityMenuOpen}
                aria-haspopup="menu"
                title="Activity, Split Layout & Sound"
                className={`relative h-6 w-6 rounded-[var(--radius-sm)] border inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                  utilityMenuOpen || activityHistoryOpen
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
                {hasActiveCompactUtility && !utilityMenuOpen && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-[var(--accent)]"
                  />
                )}
              </button>

              <AnchoredPopover
                open={utilityMenuOpen}
                anchorRef={utilityBtnRef}
                onClose={() => setUtilityMenuOpen(false)}
                placement="bottom-end"
                width={220}
                ariaLabel="Session utility controls"
              >
                <div className="p-1 space-y-0.5 font-sans">
                  {onToggleActivityHistory && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onToggleActivityHistory();
                        setUtilityMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[11.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <CalendarRange className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                        <span>Activity History</span>
                      </span>
                      {activityHistoryOpen && (
                        <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      )}
                    </button>
                  )}
                  {onToggleSplitLayout && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onToggleSplitLayout();
                        setUtilityMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[11.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <LayoutPanelLeft className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                        <span>{splitLayoutVisible ? 'Hide Split Layout' : 'Show Split Layout'}</span>
                      </span>
                      {splitLayoutVisible && (
                        <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      )}
                    </button>
                  )}
                  {onToggleAgentSound && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const nextOn = !agentSoundOn;
                        onToggleAgentSound();
                        if (nextOn) {
                          playAgentSound(agentSoundStyle);
                        }
                        setUtilityMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[11.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        {agentSoundOn ? (
                          <Volume2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                        ) : (
                          <VolumeX className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                        )}
                        <span>Agent Sound</span>
                      </span>
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">
                        {agentSoundOn ? 'On' : 'Off'}
                      </span>
                    </button>
                  )}
                  {onToggleStickmanWhip && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUtilityMenuOpen(false);
                        if (onUpdateStickmanWhipSettings) {
                          setWhipMenuOpen(true);
                        } else {
                          onToggleStickmanWhip();
                        }
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[11.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <StickmanWhipIcon
                          className={`w-3.5 h-3.5 shrink-0 ${
                            stickmanWhipOn ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                          }`}
                        />
                        <span>Whip Settings</span>
                      </span>
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">
                        {stickmanWhipOn ? 'On' : 'Off'}
                      </span>
                    </button>
                  )}
                </div>
              </AnchoredPopover>
            </>
          )}

          {onToggleStickmanWhip && onUpdateStickmanWhipSettings && (
            <WhipSettingsPopover
              open={whipMenuOpen}
              anchorRef={isCompact ? utilityBtnRef : whipBtnRef}
              onClose={() => setWhipMenuOpen(false)}
              enabled={stickmanWhipOn}
              onToggleEnabled={onToggleStickmanWhip}
              settings={stickmanWhipSettings}
              onChange={onUpdateStickmanWhipSettings}
            />
          )}

          <ChatBranchExportControls
            session={session}
            allSessions={allSessions}
            projectName={projectName}
            disabled={isStreaming}
            compact={!isWide}
            onSelectSession={onSelectSession}
            onForkSession={onForkSession}
            onImportJsonSession={onImportJsonSession}
          />
        </div>
      </div>
    </>
  );
};
