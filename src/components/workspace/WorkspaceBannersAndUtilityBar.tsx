import React, { useRef, useState } from 'react';
import {
  CalendarRange,
  Check,
  ChevronDown,
  Code2,
  Compass,
  LayoutPanelLeft,
  MessageSquare,
  MoreHorizontal,
  PenLine,
} from 'lucide-react';
import {
  GatewayApproval,
  GatewayConfig,
  GatewayHealth,
  WorkspaceMode,
  WorkspaceSession,
} from '../../types/gateway';
import { AgentSoundStyle, SnapshotLayout, StickmanWhipSettings } from '../../types/theme';
import { PaneWidthTier } from '../../hooks/ui/useContainerWidth';
import { AnchoredPopover } from '../ui/AnchoredPopover';
import { ChatBranchExportControls } from './chat/ChatBranchExportControls';
import {
  SessionSnapshotProps,
  SessionSnapshotUtilityControl,
} from './activityHistory/SessionScrubberBar';
import { WhipSettingsPopover } from './stickmanWhip/WhipSettingsPopover';
import { WorkspaceBannersAndUtilityBarBanners } from './WorkspaceBannersAndUtilityBarBanners';
import {
  StickmanWhipIcon,
  WorkspaceBannersAndUtilityBarUtilityMenu,
} from './WorkspaceBannersAndUtilityBarUtilityMenu';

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

  const hasUtilityMenuItems = Boolean(
    onToggleActivityHistory || onToggleSplitLayout || onToggleAgentSound || onToggleStickmanWhip
  );
  const hasActiveHiddenUtility = Boolean(
    (isCompact && activityHistoryOpen) ||
      (isCompact && onToggleSplitLayout && splitLayoutVisible) ||
      (!isCompact && !agentSoundOn)
  );

  return (
    <>      <WorkspaceBannersAndUtilityBarBanners
        health={health}
        config={config}
        copiedOriginCmd={copiedOriginCmd}
        onCopyCors={onCopyCors}
        onOpenGatewaySettings={onOpenGatewaySettings}
        showGatewayBanner={showGatewayBanner}
        isCompact={isCompact}
        activeRunApprovals={activeRunApprovals}
        nowMs={nowMs}
        onAnswerApproval={onAnswerApproval}
      />

      {/* Slim Single-Row Chat Utility Bar: borderless ghost chrome, container-responsive */}
      <div
        data-utility-bar-tier={paneTier}
        className={`${
          isCompact ? 'px-2.5' : isMedium ? 'px-3.5' : 'px-5'
        } py-1 border-b border-[var(--border-subtle)]/60 bg-[var(--bg-canvas)]/70 flex flex-nowrap items-center justify-between gap-1.5 text-[11px] min-w-0`}
      >
        {/* Left: Mode switcher — collapses to a compact ghost dropdown in narrow split panes */}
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
              className="h-6 inline-flex items-center gap-1 px-2 rounded-[var(--radius-sm)] border border-transparent bg-transparent text-[var(--text-primary)] font-medium hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap cursor-pointer"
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
          <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)]/75 shrink-0">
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
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/60'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  {(isWide || active) && <span>{m.label}</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* Right: Minimal ghost controls — primary actions inline, secondary toggles in ⋯ */}
        <div className="flex flex-nowrap items-center gap-1 font-mono text-[10.5px] text-[var(--text-muted)] min-w-0 shrink-0">
          {sessionTokenStats.total > 0 && (
            <span
              title={`Prompt: ${sessionTokenStats.prompt.toLocaleString()} · Completion: ${sessionTokenStats.completion.toLocaleString()}`}
              className="px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] tabular-nums whitespace-nowrap shrink-0"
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

          {/* Show Activity inline only when currently open so user can dismiss in 1 click */}
          {!isCompact && onToggleActivityHistory && activityHistoryOpen && (
            <button
              type="button"
              onClick={onToggleActivityHistory}
              aria-pressed={activityHistoryOpen}
              aria-label="Toggle session activity history"
              title="Hide session activity heatmap & timeline"
              className={`inline-flex items-center justify-center gap-1 ${
                isMedium ? 'h-6 w-6 p-0' : 'h-6 px-2'
              } rounded-[var(--radius-sm)] border border-transparent bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer`}
            >
              <CalendarRange className="w-3 h-3 text-[var(--accent)] shrink-0" />
              {isWide && <span>Activity</span>}
            </button>
          )}

          {/* Show Split Layout inline when multi-pane is active (> 1 pane) */}
          {!isCompact && onToggleSplitLayout && splitPaneCount > 1 && (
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
                isMedium ? 'h-6 w-6 p-0' : 'h-6 px-2'
              } rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                splitLayoutVisible
                  ? 'border-transparent bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                  : 'border-transparent bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <LayoutPanelLeft
                className={`w-3 h-3 shrink-0 ${
                  splitLayoutVisible ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                }`}
              />
              {isWide && <span>Split</span>}
              {isWide && !splitLayoutVisible && (
                <span className="font-mono text-[9.5px] text-[var(--accent)] tabular-nums">
                  {splitPaneCount}
                </span>
              )}
            </button>
          )}

          {/* Whip Settings stays 1-click accessible in wide/medium */}
          {!isCompact && onToggleStickmanWhip && (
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
                isMedium ? 'h-6 w-6 p-0' : 'h-6 px-2'
              } rounded-[var(--radius-sm)] border transition-colors shrink-0 cursor-pointer ${
                whipMenuOpen || (stickmanWhipOn && isStreaming)
                  ? 'border-transparent bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                  : stickmanWhipOn
                    ? 'border-transparent bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    : 'border-transparent bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <StickmanWhipIcon
                className={`w-3.5 h-3.5 shrink-0 ${
                  stickmanWhipOn ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                }`}
              />
              {isWide && <span className="hidden sm:inline">Whip</span>}
            </button>
          )}

          {/* Unified Session Utility Controls (Activity, Split Layout, Sound, & compact Whip) */}
          {hasUtilityMenuItems && (
            <>
              <button
                ref={utilityBtnRef}
                type="button"
                onClick={() => {
                  setModeMenuOpen(false);
                  setWhipMenuOpen(false);
                  setUtilityMenuOpen((v) => !v);
                }}
                aria-label="Session utility controls"
                aria-expanded={utilityMenuOpen}
                aria-haspopup="menu"
                title="Session controls (Activity, Split Layout, Sound)"
                className={`relative h-6 w-6 rounded-[var(--radius-sm)] border inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                  utilityMenuOpen
                    ? 'border-transparent bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-transparent bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
                {hasActiveHiddenUtility && !utilityMenuOpen && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-[var(--accent)]"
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
                <WorkspaceBannersAndUtilityBarUtilityMenu
                  isCompact={isCompact}
                  setUtilityMenuOpen={setUtilityMenuOpen}
                  setWhipMenuOpen={setWhipMenuOpen}
                  activityHistoryOpen={activityHistoryOpen}
                  onToggleActivityHistory={onToggleActivityHistory}
                  splitLayoutVisible={splitLayoutVisible}
                  onToggleSplitLayout={onToggleSplitLayout}
                  agentSoundOn={agentSoundOn}
                  agentSoundStyle={agentSoundStyle}
                  onToggleAgentSound={onToggleAgentSound}
                  stickmanWhipOn={stickmanWhipOn}
                  onToggleStickmanWhip={onToggleStickmanWhip}
                  onUpdateStickmanWhipSettings={onUpdateStickmanWhipSettings}
                />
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
