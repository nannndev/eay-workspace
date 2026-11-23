import React, { useEffect, useState } from 'react';
import {
  AGENT_CHARACTERS,
  AGENT_CHARACTER_EVENT,
  AgentCharacterDef,
  AsciiFrame,
  CharacterId,
  CharacterMood,
  MOOD_FRAME_INTERVAL_MS,
  getCharacterCompactFrames,
  getCharacterFrames,
  getCharacterInlineFrames,
  resolveAgentCharacter,
} from '../../lib/agents/agentCharacters';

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
  /** Adapt palette contrast for Terminal UI mode */
  isTerminal?: boolean;
  /** Optional accessible label */
  ariaLabel?: string;
  className?: string;
}

const MOOD_ACCENT_COLOR: Partial<Record<CharacterMood, string>> = {
  approval: '#fbbf24',
  done: '#34d399',
  error: '#f87171',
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

function resolveVariant(variant: AgentAvatarVariant, size: number): Exclude<AgentAvatarVariant, 'auto'> {
  if (variant !== 'auto') return variant;
  if (size <= 20) return 'inline';
  if (size <= 30) return 'compact';
  return 'stage';
}

function useAnimatedFrameIndex(mood: CharacterMood, frameCount: number): number {
  const [frameIndex, setFrameIndex] = useState(0);

  useEffect(() => {
    setFrameIndex(0);
    if (frameCount <= 1 || prefersReducedMotion()) return;
    const intervalMs = MOOD_FRAME_INTERVAL_MS[mood] ?? 500;
    const timer = window.setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % frameCount);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [mood, frameCount]);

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

const LIGHT_MOOD_COLOR: Partial<Record<CharacterMood, string>> = {
  approval: '#d97706',
  done: '#059669',
  error: '#dc2626',
};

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
        filter: darkMode && !terminalActive ? `drop-shadow(0 0 6px ${character.palette.accent}2e)` : undefined,
      }}
      className={`m-0 font-mono whitespace-pre select-none tabular-nums tracking-normal bg-transparent ${
        tier === 'stage'
          ? 'text-[11px] leading-[1.15]'
          : 'text-[9.5px] leading-[1.12]'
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
 * transparent background (no box or border) across stage, compact, and inline slots.
 */
export const AgentCharacterAvatar: React.FC<AgentCharacterAvatarProps> = ({
  agentName,
  characterId,
  mood = 'idle',
  size = 28,
  variant = 'auto',
  isTerminal,
  ariaLabel,
  className = '',
}) => {
  const [, setVersion] = useState(0);

  useEffect(() => {
    const onChange = () => setVersion((v) => v + 1);
    window.addEventListener(AGENT_CHARACTER_EVENT, onChange);
    return () => window.removeEventListener(AGENT_CHARACTER_EVENT, onChange);
  }, []);

  const character = resolveAgentCharacter(agentName, characterId);
  const terminalActive = isTerminal ?? detectTerminalMode();
  const darkMode = detectDarkMode();
  const tier = resolveVariant(variant, size);
  const title = `${character.name} (${character.archetype}) · ${MOOD_LABELS[mood]}`;

  const inlineList = getCharacterInlineFrames(character, mood);
  const compactList = getCharacterCompactFrames(character, mood);
  const stageList = getCharacterFrames(character, mood);

  const frameCount =
    tier === 'inline'
      ? inlineList.length
      : tier === 'compact'
        ? compactList.length
        : stageList.length;

  const activeIdx = useAnimatedFrameIndex(mood, frameCount);

  if (tier === 'inline') {
    const face = inlineList[activeIdx] || inlineList[0];
    const inlineColor = terminalActive
      ? MOOD_ACCENT_COLOR[mood] || 'var(--accent)'
      : darkMode
        ? MOOD_ACCENT_COLOR[mood] || character.palette.accent
        : LIGHT_MOOD_COLOR[mood] || character.palette.body;
    return (
      <span
        role="img"
        aria-label={ariaLabel || title}
        title={title}
        style={{ color: inlineColor }}
        className={`inline-flex items-center justify-center font-mono text-[11px] font-semibold whitespace-pre leading-none select-none shrink-0 bg-transparent ${className}`}
      >
        {face}
      </span>
    );
  }

  const activeFrame = tier === 'compact' ? compactList[activeIdx] : stageList[activeIdx];
  const subtleBob =
    !prefersReducedMotion() && (mood === 'working' || mood === 'approval') && activeIdx % 2 === 1
      ? '-translate-y-[1px]'
      : 'translate-y-0';

  return (
    <span
      role="img"
      aria-label={ariaLabel || title}
      title={title}
      className={`inline-flex items-center justify-center shrink-0 select-none bg-transparent transition-transform duration-150 ${subtleBob} ${className}`}
    >
      <AsciiBlock
        frame={activeFrame}
        character={character}
        mood={mood}
        tier={tier}
        terminalActive={terminalActive}
        darkMode={darkMode}
      />
    </span>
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
