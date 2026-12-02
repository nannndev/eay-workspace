import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { RefreshCw, RotateCcw, Shuffle, Terminal } from 'lucide-react';
import {
  AGENT_CHARACTERS,
  AGENT_CHARACTER_EVENT,
  CharacterId,
  CharacterMood,
  extractAgentName,
  resolveAgentCharacter,
  saveAgentCharacter,
} from '../../lib/agents/agentCharacters';
import {
  AGENT_PERSONALITY_EVENT,
  ANIMATION_STYLE_BY_ID,
  AsciiAnimationStyleId,
  resolveAgentPersonalityPrefs,
  saveAgentPersonalityPrefs,
} from '../../lib/agents/agentPersonalities';
import { GatewayAgent, GatewayEvent, GatewaySubagentRun } from '../../types/gateway';
import { cancelSubagent, toggleAgent, upsertAgent } from '../../lib/gateway';
import { gwKey } from '../../hooks/gateway/gatewayQueries';
import { useOptionalGateway } from '../../hooks/gateway/useGatewayConnection';
import { useContextMenu } from '../ui/ContextMenuProvider';
import { EayLogo } from '../ui/EayLogo';
import { AgentHexEmblem } from './AgentHexEmblem';
import {
  CharacterModalMode,
  CharacterQuickActionsPortal,
} from './CharacterQuickActionsPortal';

export type AgentAvatarVariant = 'auto' | 'inline' | 'compact' | 'stage';

export interface AgentCharacterAvatarProps {
  /** Agent name or `agent/<name>` model identifier used for resolution */
  agentName?: string | null;
  /** Optional explicit character override (bypasses saved/auto lookup) */
  characterId?: CharacterId | null;
  /** Live reactive expression state */
  mood?: CharacterMood;
  /** Sizing hint in px (overrides default tier pixel size when provided) */
  size?: number;
  /** Explicit emblem display tier */
  variant?: AgentAvatarVariant;
  /** Optional explicit animation cadence override */
  animationStyle?: AsciiAnimationStyleId;
  /** Adapt palette contrast for Terminal UI mode */
  isTerminal?: boolean;
  /** Disable right-click quick actions menu (e.g. inside swap previews) */
  disableContextMenu?: boolean;
  /** Optional custom handler for Restart Agent action */
  onRestartAgent?: () => void | Promise<void>;
  /** Optional custom handler for View Logs action */
  onViewLogs?: () => void;
  /** Optional custom handler for Reset Personality action */
  onResetPersonality?: () => void | Promise<void>;
  /** Optional accessible label */
  ariaLabel?: string;
  className?: string;
}

const MOOD_LABELS: Record<CharacterMood, string> = {
  idle: 'Idle',
  thinking: 'Thinking',
  working: 'Working',
  approval: 'Awaiting approval',
  done: 'Completed',
  error: 'Error',
};

const PREVIEW_MOODS: readonly CharacterMood[] = [
  'idle',
  'thinking',
  'working',
  'approval',
  'done',
  'error',
];

function detectTerminalMode(): boolean {
  if (typeof document === 'undefined') return false;
  const mode = document.documentElement.dataset.interfaceMode;
  return mode === 'terminal' || mode === 'ascii';
}

function detectDarkMode(): boolean {
  if (typeof document === 'undefined') return true;
  if (document.documentElement.classList.contains('light')) return false;
  if (document.documentElement.classList.contains('dark')) return true;
  const theme = document.documentElement.dataset.theme;
  if (theme && theme.includes('light')) return false;
  return true;
}

function resolveVariant(
  variant: AgentAvatarVariant,
  size?: number
): Exclude<AgentAvatarVariant, 'auto'> {
  if (variant !== 'auto') return variant;
  const s = size ?? 28;
  if (s <= 20) return 'inline';
  if (s <= 32) return 'compact';
  return 'stage';
}

function resolvePixelSize(
  tier: Exclude<AgentAvatarVariant, 'auto'>,
  explicitSize?: number
): number {
  if (explicitSize !== undefined) return explicitSize;
  if (tier === 'inline') return 18;
  if (tier === 'compact') return 28;
  return 42;
}

/**
 * Renders an agent's brand-pattern Hexagonal Conduit Vector Emblem matching EayLogo
 * with multi-state live animations and right-click quick actions across stage, compact,
 * and inline slots.
 */
export const AgentCharacterAvatar: React.FC<AgentCharacterAvatarProps> = ({
  agentName,
  characterId,
  mood = 'idle',
  size,
  variant = 'auto',
  animationStyle,
  isTerminal,
  disableContextMenu = false,
  onRestartAgent,
  onViewLogs,
  onResetPersonality,
  ariaLabel,
  className = '',
}) => {
  const [, setVersion] = useState(0);
  const [modalMode, setModalMode] = useState<CharacterModalMode>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [overrideMood, setOverrideMood] = useState<CharacterMood | null>(null);

  const noticeTimerRef = useRef<number | null>(null);
  const moodTimersRef = useRef<number[]>([]);

  const { openContextMenu } = useContextMenu();
  const gw = useOptionalGateway();
  const queryClient = useContext(QueryClientContext);

  useEffect(() => {
    const onChange = () => setVersion((v) => v + 1);
    window.addEventListener(AGENT_CHARACTER_EVENT, onChange);
    window.addEventListener(AGENT_PERSONALITY_EVENT, onChange);
    return () => {
      window.removeEventListener(AGENT_CHARACTER_EVENT, onChange);
      window.removeEventListener(AGENT_PERSONALITY_EVENT, onChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      moodTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const showNotice = useCallback((message: string) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setNotice(message);
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 2800);
  }, []);

  const triggerRestartAnimation = useCallback(() => {
    moodTimersRef.current.forEach((id) => window.clearTimeout(id));
    moodTimersRef.current = [];
    setOverrideMood('working');
    moodTimersRef.current.push(
      window.setTimeout(() => setOverrideMood('done'), 700),
      window.setTimeout(() => setOverrideMood(null), 1600)
    );
  }, []);

  const character = resolveAgentCharacter(agentName, characterId);
  const resolvedPersonality = resolveAgentPersonalityPrefs(agentName);
  const activeAnimationStyle =
    ANIMATION_STYLE_BY_ID[animationStyle ?? resolvedPersonality.animationStyle] ||
    ANIMATION_STYLE_BY_ID.expressive;
  const effectiveMood = overrideMood ?? mood;
  const terminalActive = isTerminal ?? detectTerminalMode();
  const darkMode = detectDarkMode();
  const tier = resolveVariant(variant, size);
  const pixelSize = resolvePixelSize(tier, size);
  const cleanAgentKey = extractAgentName(agentName) || 'eay';
  const title = `${character.name} (${character.archetype}) · ${MOOD_LABELS[effectiveMood]}`;

  const accentColor = terminalActive
    ? 'var(--accent)'
    : darkMode
      ? character.palette.accent
      : character.palette.body;

  const cachedAgents =
    gw && queryClient
      ? queryClient.getQueryData<GatewayAgent[]>(gwKey(gw.config, 'agents')) || []
      : [];
  const cachedRuns =
    gw && queryClient
      ? queryClient.getQueryData<GatewaySubagentRun[]>(gwKey(gw.config, 'subagentTree')) || []
      : [];
  const liveEvents: readonly GatewayEvent[] = gw?.liveEvents || [];

  const handleRestart = async () => {
    triggerRestartAnimation();
    if (onRestartAgent) {
      await onRestartAgent();
      showNotice(`Restarted ${cleanAgentKey === 'eay' ? character.name : `agent/${cleanAgentKey}`}`);
      return;
    }
    if (gw?.isConnected) {
      try {
        const runningRuns = cachedRuns.filter(
          (r) =>
            (r.agent === cleanAgentKey ||
              r.agent === `agent/${cleanAgentKey}` ||
              r.role === cleanAgentKey) &&
            (r.status === 'running' || r.phase === 'awaiting_approval')
        );
        await Promise.all(
          runningRuns.map((r) => cancelSubagent(gw.config, r.id).catch(() => {}))
        );

        const matchedAgent = cachedAgents.find(
          (ag) => ag.name.toLowerCase() === cleanAgentKey.toLowerCase()
        );
        if (matchedAgent) {
          if (matchedAgent.enabled === false) {
            await toggleAgent(gw.config, matchedAgent.name);
          } else {
            await toggleAgent(gw.config, matchedAgent.name);
            await toggleAgent(gw.config, matchedAgent.name);
          }
        }
        await gw.refresh();
        showNotice(`Restarted agent/${cleanAgentKey}`);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : `Failed to restart agent/${cleanAgentKey}`);
      }
      return;
    }
    showNotice(`Restarted ${character.name}`);
  };

  const handleResetPersonality = async () => {
    if (onResetPersonality) {
      await onResetPersonality();
      showNotice(`Reset personality for ${cleanAgentKey}`);
      return;
    }

    saveAgentCharacter(cleanAgentKey, null);
    saveAgentPersonalityPrefs(cleanAgentKey, null);

    if (gw?.isConnected) {
      const matchedAgent = cachedAgents.find(
        (ag) => ag.name.toLowerCase() === cleanAgentKey.toLowerCase()
      );
      if (matchedAgent) {
        try {
          await upsertAgent(gw.config, {
            ...matchedAgent,
            personality: undefined,
          });
          await queryClient?.invalidateQueries({ queryKey: gwKey(gw.config, 'agents') });
          showNotice(`Reset personality for agent/${matchedAgent.name}`);
          return;
        } catch (err) {
          showNotice(
            err instanceof Error ? err.message : `Failed to reset personality for ${cleanAgentKey}`
          );
          return;
        }
      }
    }

    showNotice(`Reset character & personality preset for ${cleanAgentKey}`);
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLSpanElement>) => {
    if (disableContextMenu) return;
    e.preventDefault();
    e.stopPropagation();

    openContextMenu(e, {
      title: character.name,
      subtitle:
        extractAgentName(agentName) ? `agent/${cleanAgentKey}` : character.archetype,
      headerIcon: (
        <AgentHexEmblem
          characterId={character.id}
          mood={effectiveMood}
          size={18}
          accentColor={accentColor}
          terminal={terminalActive}
          tempoMultiplier={0}
          interactive={false}
        />
      ),
      items: [
        {
          id: 'char-restart-agent',
          label: 'Restart Agent',
          icon: <RefreshCw className="w-3.5 h-3.5 text-[var(--accent)]" />,
          onSelect: handleRestart,
        },
        {
          id: 'char-view-logs',
          label: 'View Logs',
          icon: <Terminal className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
          onSelect: () => {
            if (onViewLogs) {
              onViewLogs();
            } else {
              setModalMode('logs');
            }
          },
        },
        {
          id: 'char-reset-personality',
          label: 'Reset Personality',
          icon: <RotateCcw className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
          onSelect: handleResetPersonality,
        },
        { type: 'separator', id: 'char-sep-swap' },
        {
          id: 'char-swap-character',
          label: 'Swap Character',
          icon: <Shuffle className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
          onSelect: () => setModalMode('swap'),
        },
      ],
    });
  };

  const handleSwapCharacter = (nextId: CharacterId | null) => {
    saveAgentCharacter(cleanAgentKey, nextId);
    setModalMode(null);
    const chosenName = nextId
      ? AGENT_CHARACTERS.find((c) => c.id === nextId)?.name || nextId
      : 'Auto';
    showNotice(`Swapped ${cleanAgentKey} to ${chosenName}`);
  };

  const portal = !disableContextMenu ? (
    <CharacterQuickActionsPortal
      modalMode={modalMode}
      targetAgentKey={cleanAgentKey}
      displayName={character.name}
      notice={notice}
      events={liveEvents}
      subagentRuns={cachedRuns}
      isConnected={Boolean(gw?.isConnected)}
      onRefreshLogs={gw?.refresh}
      onSwapCharacter={handleSwapCharacter}
      onCloseModal={() => setModalMode(null)}
      renderCharacterPreview={(id) => (
        <AgentCharacterAvatar
          characterId={id}
          mood="idle"
          variant="stage"
          size={36}
          isTerminal={terminalActive}
          disableContextMenu
        />
      )}
    />
  ) : null;

  return (
    <>
      <span
        role="img"
        aria-label={ariaLabel || title}
        title={title}
        data-avatar-variant={tier}
        data-character-id={character.id}
        data-character-mood={effectiveMood}
        onContextMenu={handleContextMenu}
        className={`inline-flex items-center justify-center shrink-0 select-none bg-transparent ${
          disableContextMenu ? '' : 'cursor-context-menu'
        } ${className}`}
      >
        <AgentHexEmblem
          characterId={character.id}
          mood={effectiveMood}
          size={pixelSize}
          accentColor={accentColor}
          terminal={terminalActive}
          tempoMultiplier={activeAnimationStyle.intervalMultiplier}
          ambient={tier === 'stage' && activeAnimationStyle.allowMotionBob}
          interactive={!disableContextMenu && tier !== 'inline'}
        />
      </span>
      {portal}
    </>
  );
};

interface AgentCharacterPickerProps {
  agentName: string;
  value: CharacterId | null;
  onChange: (next: CharacterId | null) => void;
}

/**
 * Interactive emblem picker with live brand-pattern hexagonal conduit preview
 * across all six agent moods.
 */
export const AgentCharacterPicker: React.FC<AgentCharacterPickerProps> = ({
  agentName,
  value,
  onChange,
}) => {
  const [previewMood, setPreviewMood] = useState<CharacterMood>('idle');
  const resolved = resolveAgentCharacter(agentName, value);

  return (
    <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <AgentCharacterAvatar
            agentName={agentName}
            characterId={value}
            mood={previewMood}
            variant="stage"
            size={44}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {resolved.name}
              </span>
              <span className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                {value ? resolved.archetype : `Auto · ${resolved.archetype}`}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5 mb-0">
              {resolved.tagline}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 shrink-0">
          {PREVIEW_MOODS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setPreviewMood(m)}
              title={`Preview ${MOOD_LABELS[m]} animation`}
              className={`px-2 py-0.5 text-[10px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                previewMood === m
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-pressed={value === null}
          className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-[var(--radius-sm)] border text-[11px] font-mono transition-colors cursor-pointer min-h-[82px] ${
            value === null
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
          }`}
        >
          <EayLogo
            size={32}
            animated={false}
            interactive={false}
            className="opacity-55"
          />
          <span className="text-[10.5px] leading-tight">Auto · by role</span>
        </button>

        {AGENT_CHARACTERS.map((ch) => {
          const selected = value === ch.id;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => onChange(ch.id)}
              aria-pressed={selected}
              title={`${ch.name} — ${ch.tagline}`}
              className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-[var(--radius-sm)] border text-[11px] transition-colors cursor-pointer min-h-[82px] ${
                selected
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
              }`}
            >
              <AgentCharacterAvatar
                characterId={ch.id}
                mood={previewMood}
                variant="stage"
                size={36}
                disableContextMenu
              />
              <span className="truncate max-w-full leading-tight font-mono text-[10.5px]">
                {ch.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
