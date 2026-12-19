import React from 'react';
import { CalendarRange, Check, LayoutPanelLeft, Volume2, VolumeX } from 'lucide-react';
import { AgentSoundStyle, StickmanWhipSettings } from '../../types/theme';
import { playAgentSound } from '../../lib/audio/soundEffects';

export const StickmanWhipIcon: React.FC<{ className?: string }> = ({ className = 'w-3 h-3' }) => (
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

export interface WorkspaceBannersAndUtilityBarUtilityMenuProps {
  isCompact: boolean;
  setUtilityMenuOpen: (open: boolean) => void;
  setWhipMenuOpen: (open: boolean) => void;
  activityHistoryOpen: boolean;
  onToggleActivityHistory?: () => void;
  splitLayoutVisible: boolean;
  onToggleSplitLayout?: () => void;
  agentSoundOn: boolean;
  agentSoundStyle: AgentSoundStyle;
  onToggleAgentSound?: () => void;
  stickmanWhipOn: boolean;
  onToggleStickmanWhip?: () => void;
  onUpdateStickmanWhipSettings?: (patch: Partial<StickmanWhipSettings>) => void;
}

export const WorkspaceBannersAndUtilityBarUtilityMenu: React.FC<
  WorkspaceBannersAndUtilityBarUtilityMenuProps
> = ({
  isCompact,
  setUtilityMenuOpen,
  setWhipMenuOpen,
  activityHistoryOpen,
  onToggleActivityHistory,
  splitLayoutVisible,
  onToggleSplitLayout,
  agentSoundOn,
  agentSoundStyle,
  onToggleAgentSound,
  stickmanWhipOn,
  onToggleStickmanWhip,
  onUpdateStickmanWhipSettings,
}) => (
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
    {isCompact && onToggleStickmanWhip && (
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
);
