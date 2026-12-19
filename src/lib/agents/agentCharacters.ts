/**
 * Animated ASCII art character identities for Eay Workspace agents.
 * Each character includes:
 * - Multi-frame 4-line Stage ASCII sprites (13 cols) for cards, picker & hero states
 * - Multi-frame 2-line Compact ASCII sprites (9 cols) for tree nodes & toasts
 * - Multi-frame 1-line Inline ASCII badges for message metadata headers
 * - Reactive mood choreography across idle, thinking, working, approval, done & error
 */

import { AGENT_CHARACTERS_CORE } from './agentCharactersCoreData';
import { AGENT_CHARACTERS_SUPPORT } from './agentCharactersSupportData';

export type CharacterId =
  | 'eay'
  | 'architect'
  | 'builder'
  | 'scout'
  | 'sentinel'
  | 'scribe'
  | 'ops'
  | 'spark';

export type CharacterMood = 'idle' | 'thinking' | 'working' | 'approval' | 'done' | 'error';

export type AsciiFrame = readonly string[];

export interface CharacterPalette {
  /** Primary outline / frame tint */
  body: string;
  /** Darker shade / secondary structural accent */
  shade: string;
  /** Specular highlight / trim */
  highlight: string;
  /** Signature character accent (antennas, crest, scarf, aura) */
  accent: string;
  /** Visor / CRT stage backdrop */
  visor: string;
  /** Default eye & spark glow color */
  eye: string;
}

export interface AgentCharacterDef {
  id: CharacterId;
  name: string;
  archetype: string;
  tagline: string;
  palette: CharacterPalette;
  /** 4-line x 13-col animated ASCII art frames per mood */
  frames: Record<CharacterMood, readonly AsciiFrame[]>;
  /** 2-line x 9-col animated compact ASCII art frames per mood */
  compactFrames: Record<CharacterMood, readonly AsciiFrame[]>;
  /** 1-line animated ASCII expressions for tight inline rows */
  inlineFrames: Record<CharacterMood, readonly string[]>;
  /** Role keywords that automatically assign this character when none is saved */
  roleKeywords: readonly string[];
}

export const MOOD_FRAME_INTERVAL_MS: Record<CharacterMood, number> = {
  idle: 680,
  thinking: 320,
  working: 210,
  approval: 360,
  done: 440,
  error: 250,
};

export const AGENT_CHARACTERS: readonly AgentCharacterDef[] = [
  ...AGENT_CHARACTERS_CORE,
  ...AGENT_CHARACTERS_SUPPORT,
];

export const CHARACTER_BY_ID: Record<CharacterId, AgentCharacterDef> = AGENT_CHARACTERS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CharacterId, AgentCharacterDef>
);

const STORAGE_KEY = 'eay_agent_characters_v1';
export const AGENT_CHARACTER_EVENT = 'eay-agent-character-changed';

export function getCharacterFrames(
  character: AgentCharacterDef,
  mood: CharacterMood
): readonly AsciiFrame[] {
  return character.frames[mood] || character.frames.idle;
}

export function getCharacterCompactFrames(
  character: AgentCharacterDef,
  mood: CharacterMood
): readonly AsciiFrame[] {
  return character.compactFrames[mood] || character.compactFrames.idle;
}

export function getCharacterInlineFrames(
  character: AgentCharacterDef,
  mood: CharacterMood
): readonly string[] {
  return character.inlineFrames[mood] || character.inlineFrames.idle;
}

/** Normalize `'agent/architect-lead'` or `'architect-lead'` → `'architect-lead'`. */
export function extractAgentName(nameOrModel?: string | null): string | null {
  if (!nameOrModel) return null;
  const trimmed = nameOrModel.trim();
  if (!trimmed) return null;
  if (trimmed.toLowerCase().startsWith('agent/')) {
    return trimmed.slice(6).trim() || null;
  }
  return trimmed;
}

export function loadAgentCharacterMap(): Record<string, CharacterId> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, CharacterId> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v in CHARACTER_BY_ID) {
        clean[k.toLowerCase()] = v as CharacterId;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function getSavedAgentCharacterId(agentName?: string | null): CharacterId | null {
  const clean = extractAgentName(agentName);
  if (!clean) return null;
  const map = loadAgentCharacterMap();
  return map[clean.toLowerCase()] ?? null;
}

export function saveAgentCharacter(agentName: string, characterId: CharacterId | null): void {
  if (typeof window === 'undefined') return;
  const clean = extractAgentName(agentName);
  if (!clean) return;
  const key = clean.toLowerCase();
  const map = loadAgentCharacterMap();
  if (characterId && characterId in CHARACTER_BY_ID) {
    map[key] = characterId;
  } else {
    delete map[key];
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(
      new CustomEvent(AGENT_CHARACTER_EVENT, { detail: { agentName: key, characterId } })
    );
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Resolve the character for an agent by:
 * 1) explicit characterId prop,
 * 2) user-saved assignment in localStorage,
 * 3) semantic role keyword match in the agent name (longest keyword wins),
 * 4) deterministic hash across the non-default roster so every agent feels distinct.
 */
export function resolveAgentCharacter(
  nameOrModel?: string | null,
  explicitId?: CharacterId | null
): AgentCharacterDef {
  if (explicitId && explicitId in CHARACTER_BY_ID) {
    return CHARACTER_BY_ID[explicitId];
  }

  const clean = extractAgentName(nameOrModel);
  if (!clean) return CHARACTER_BY_ID.eay;

  const saved = getSavedAgentCharacterId(clean);
  if (saved) return CHARACTER_BY_ID[saved];

  const lower = clean.toLowerCase();
  let bestMatch: AgentCharacterDef | null = null;
  let bestLen = 0;
  for (const ch of AGENT_CHARACTERS) {
    for (const kw of ch.roleKeywords) {
      if (lower.includes(kw) && kw.length > bestLen) {
        bestMatch = ch;
        bestLen = kw.length;
      }
    }
  }
  if (bestMatch) return bestMatch;

  const pool = AGENT_CHARACTERS.filter((c) => c.id !== 'eay');
  return pool[stableHash(lower) % pool.length];
}

/** Map Agent Tree node state + execution phase to a live character mood. */
export function moodFromTreeNodeState(state: string, phase?: string): CharacterMood {
  if (state === 'approval') return 'approval';
  if (state === 'completed') return 'done';
  if (state === 'failed' || state === 'cancelled') return 'error';
  if (state === 'working') {
    if (phase === 'thinking') return 'thinking';
    return 'working';
  }
  return 'idle';
}
