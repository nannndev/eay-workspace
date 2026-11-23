import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { RefreshCw, RotateCcw, Shuffle, Terminal } from 'lucide-react';
import {
  AGENT_CHARACTERS,
  AGENT_CHARACTER_EVENT,
  AgentCharacterDef,
  AsciiFrame,
  CharacterId,
  CharacterMood,
  MOOD_FRAME_INTERVAL_MS,
  extractAgentName,
  getCharacterCompactFrames,
  getCharacterFrames,
  getCharacterInlineFrames,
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
  /** Sizing hint used when `variant="auto"` */
  size?: number;
  /** Explicit ASCII display tier */
  variant?: AgentAvatarVariant;
  /** Optional explicit ASCII animation cadence override */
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

const MOOD_ACCENT_COLOR: Partial<Record<CharacterMood, string>> = {
  approval: '#fbbf24',
  done: '#34d399',
  error: '#f87171',
};

const LIGHT_MOOD_COLOR: Partial<Record<CharacterMood, string>> = {
  approval: '#d97706',
  done: '#059669',
  error: '#dc2626',
};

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

const HIGHLIGHT_CHARS = new Set([
  'o',
  'O',
  '*',
  '+',
  '!',
  '?',
  '^',
  'w',
  'x',
  'X',
  '>',
  '<',
  '#',
]);

function detectTerminalMode(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.dataset.interfaceMode === 'terminal';
}

function detectDarkMode(): boolean {
  if (typeof document === 'undefined') return true;
  if (document.documentElement.classList.contains('light')) return false;
  if (document.documentElement.classList.contains('dark')) return true;
  const theme = document.documentElement.dataset.theme;
  if (theme && theme.includes('light')) return false;
  return true;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function resolveVariant(
  variant: AgentAvatarVariant,
  size: number
): Exclude<AgentAvatarVariant, 'auto'> {
  if (variant !== 'auto') return variant;
  if (size <= 20) return 'inline';
  if (size <= 30) return 'compact';
  return 'stage';
}

function useAnimatedFrameIndex(
  mood: CharacterMood,
  frameCount: number,
  intervalMultiplier = 1
): number {
  const [frameIndex, setFrameIndex] = useState(0);

  useEffect(() => {
    setFrameIndex(0);
    if (frameCount <= 1 || intervalMultiplier <= 0 || prefersReducedMotion()) return;
    const baseMs = MOOD_FRAME_INTERVAL_MS[mood] ?? 500;
    const intervalMs = Math.max(80, Math.round(baseMs * intervalMultiplier));
    const timer = window.setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % frameCount);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [mood, frameCount, intervalMultiplier]);

  return frameCount > 0 ? frameIndex % frameCount : 0;
}

interface ColorRun {
  text: string;
  highlight: boolean;
}

function splitLineRuns(line: string): ColorRun[] {
  const runs: ColorRun[] = [];
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    const hl = HIGHLIGHT_CHARS.has(ch);
    const last = runs[runs.length - 1];
    if (last && last.highlight === hl) {
      last.text += ch;
    } else {
      runs.push({ text: ch, highlight: hl });
    }
  }
  return runs;
}

function AsciiBlock({
  frame,
  character,
  mood,
  tier,
  terminalActive,
  darkMode,
}: {
  frame: AsciiFrame;
  character: AgentCharacterDef;
  mood: CharacterMood;
  tier: 'compact' | 'stage';
  terminalActive: boolean;
  darkMode: boolean;
}) {
  const eyeColor = terminalActive
    ? MOOD_ACCENT_COLOR[mood] || 'var(--accent)'
    : darkMode
      ? MOOD_ACCENT_COLOR[mood] || character.palette.eye
      : LIGHT_MOOD_COLOR[mood] || character.palette.accent;

  const bodyColor = terminalActive
    ? 'var(--text-primary)'
    : darkMode
      ? character.palette.highlight
      : character.palette.body;

  return (
    <pre
      aria-hidden="true"
      style={{
        filter:
          darkMode && !terminalActive
            ? `drop-shadow(0 0 6px ${character.palette.accent}2e)`
            : undefined,
      }}
      className={`m-0 font-mono whitespace-pre select-none tabular-nums tracking-normal bg-transparent ${
        tier === 'stage' ? 'text-[11px] leading-[1.15]' : 'text-[9.5px] leading-[1.12]'
      }`}
    >
      {frame.map((line, rowIdx) => (
        <span key={rowIdx} className="block">
          {splitLineRuns(line).map((run, runIdx) => (
            <span
              key={runIdx}
              style={{
                color: run.highlight ? eyeColor : bodyColor,
              }}
            >
              {run.text}
            </span>
          ))}
        </span>
      ))}
    </pre>
  );
}

/**
 * Renders an agent's multi-frame animated ASCII character with a clean
 * transparent background (no box or border) and a right-click quick actions
 * context menu across stage, compact, and inline slots.
 */
export const AgentCharacterAvatar: React.FC<AgentCharacterAvatarProps> = ({
  agentName,
  characterId,
  mood = 'idle',
  size = 28,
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
  const cleanAgentKey = extractAgentName(agentName) || 'eay';
  const title = `${character.name} (${character.archetype}) · ${MOOD_LABELS[effectiveMood]}`;

  const inlineList = getCharacterInlineFrames(character, effectiveMood);
  const compactList = getCharacterCompactFrames(character, effectiveMood);
  const stageList = getCharacterFrames(character, effectiveMood);

  const frameCount =
    tier === 'inline'
      ? inlineList.length
      : tier === 'compact'
        ? compactList.length
        : stageList.length;

  const activeIdx = useAnimatedFrameIndex(
    effectiveMood,
    frameCount,
    activeAnimationStyle.intervalMultiplier
  );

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

    const headerColor = terminalActive
      ? 'var(--accent)'
      : darkMode
        ? character.palette.accent
        : character.palette.body;

    openContextMenu(e, {
      title: character.name,
      subtitle:
        extractAgentName(agentName) ? `agent/${cleanAgentKey}` : character.archetype,
      headerIcon: (
        <span
          className="font-mono text-[11px] font-semibold leading-none whitespace-pre"
          style={{ color: headerColor }}
        >
          {inlineList[0]}
        </span>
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
          isTerminal={terminalActive}
          disableContextMenu
        />
      )}
    />
  ) : null;

  if (tier === 'inline') {
    const face = inlineList[activeIdx] || inlineList[0];
    const inlineColor = terminalActive
      ? MOOD_ACCENT_COLOR[effectiveMood] || 'var(--accent)'
      : darkMode
        ? MOOD_ACCENT_COLOR[effectiveMood] || character.palette.accent
        : LIGHT_MOOD_COLOR[effectiveMood] || character.palette.body;
    return (
      <>
        <span
          role="img"
          aria-label={ariaLabel || title}
          title={title}
          onContextMenu={handleContextMenu}
          style={{ color: inlineColor }}
          className={`inline-flex items-center justify-center font-mono text-[11px] font-semibold whitespace-pre leading-none select-none shrink-0 bg-transparent ${
            disableContextMenu ? '' : 'cursor-context-menu'
          } ${className}`}
        >
          {face}
        </span>
        {portal}
      </>
    );
  }

  const activeFrame = tier === 'compact' ? compactList[activeIdx] : stageList[activeIdx];
  const subtleBob =
    activeAnimationStyle.allowMotionBob &&
    !prefersReducedMotion() &&
    (effectiveMood === 'working' || effectiveMood === 'approval') &&
    activeIdx % 2 === 1
      ? '-translate-y-[1px]'
      : 'translate-y-0';

  return (
    <>
      <span
        role="img"
        aria-label={ariaLabel || title}
        title={title}
        onContextMenu={handleContextMenu}
        className={`inline-flex items-center justify-center shrink-0 select-none bg-transparent transition-transform duration-150 ${subtleBob} ${
          disableContextMenu ? '' : 'cursor-context-menu'
        } ${className}`}
      >
        <AsciiBlock
          frame={activeFrame}
          character={character}
          mood={effectiveMood}
          tier={tier}
          terminalActive={terminalActive}
          darkMode={darkMode}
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
 * Interactive character picker with live multi-frame ASCII stage preview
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
          className={`flex flex-col items-center justify-center gap-1.5 p-2 rounded-[var(--radius-sm)] border text-[11px] font-mono transition-colors cursor-pointer min-h-[82px] ${
            value === null
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
          }`}
        >
          <span className="text-sm leading-none tracking-widest">[AUTO]</span>
          <span className="text-[10px] opacity-80">Match by role</span>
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
              className={`flex flex-col items-center justify-center gap-1.5 p-2 rounded-[var(--radius-sm)] border text-[11px] transition-colors cursor-pointer ${
                selected
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
              }`}
            >
              <AgentCharacterAvatar
                characterId={ch.id}
                mood={previewMood}
                variant="stage"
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
