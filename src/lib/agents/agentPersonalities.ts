import { CharacterId, extractAgentName } from './agentCharacters';

export type AsciiAnimationStyleId = 'expressive' | 'energetic' | 'zen' | 'minimal';

export type ResponseToneId =
  | 'concise'
  | 'mentor'
  | 'auditor'
  | 'architect'
  | 'creative'
  | 'terminal';

export interface AsciiAnimationStyleDef {
  id: AsciiAnimationStyleId;
  name: string;
  tagline: string;
  /** Multiplier applied to MOOD_FRAME_INTERVAL_MS (< 1 faster, > 1 slower, 0 static) */
  intervalMultiplier: number;
  /** Whether subtle vertical bob motion is allowed on working/approval frames */
  allowMotionBob: boolean;
  cadenceLabel: string;
}

export interface ResponseToneDef {
  id: ResponseToneId;
  name: string;
  tagline: string;
  suggestedTemperature: number;
  directive: string;
  sampleLine: string;
}

export interface AgentPersonalityPreset {
  id: string;
  name: string;
  summary: string;
  characterId: CharacterId;
  animationStyle: AsciiAnimationStyleId;
  responseTone: ResponseToneId;
}

export interface AgentPersonalityPrefs {
  animationStyle: AsciiAnimationStyleId;
  responseTone: ResponseToneId;
}

export const ASCII_ANIMATION_STYLES: readonly AsciiAnimationStyleDef[] = [
  {
    id: 'expressive',
    name: 'Expressive',
    tagline: 'Balanced blink rhythm with lively working sparks and approval bob',
    intervalMultiplier: 1,
    allowMotionBob: true,
    cadenceLabel: '1.0x cadence',
  },
  {
    id: 'energetic',
    name: 'Energetic',
    tagline: 'Snappy high-tempo sprite frames for fast execution feedback',
    intervalMultiplier: 0.6,
    allowMotionBob: true,
    cadenceLabel: '1.6x cadence',
  },
  {
    id: 'zen',
    name: 'Zen Calm',
    tagline: 'Slow meditative breathing rhythm with no vertical bounce',
    intervalMultiplier: 1.65,
    allowMotionBob: false,
    cadenceLabel: '0.6x calm',
  },
  {
    id: 'minimal',
    name: 'Minimal / Still',
    tagline: 'Holds a steady distraction-free pose until mood transitions',
    intervalMultiplier: 0,
    allowMotionBob: false,
    cadenceLabel: 'Static pose',
  },
];

export const RESPONSE_TONES: readonly ResponseToneDef[] = [
  {
    id: 'concise',
    name: 'Direct & Concise',
    tagline: 'Action-first answers with crisp bullets and zero conversational filler',
    suggestedTemperature: 0.2,
    directive:
      'Keep replies concise, structured, and execution-focused. Lead with the outcome, state exact files/commands, and avoid filler prose.',
    sampleLine: '"Updated auth guard in 2 files; all 14 checks pass."',
  },
  {
    id: 'mentor',
    name: 'Collaborative Mentor',
    tagline: 'Warm step-by-step guidance explaining the why behind decisions',
    suggestedTemperature: 0.4,
    directive:
      'Adopt a supportive engineering mentor tone. Explain the reasoning and trade-offs clearly step-by-step while keeping examples practical.',
    sampleLine: '"Here is why the hook raced on unmount, plus the cleaner fix:"',
  },
  {
    id: 'auditor',
    name: 'Strict Auditor',
    tagline: 'Skeptical verification-first posture focused on bugs and edge cases',
    suggestedTemperature: 0.1,
    directive:
      'Review every claim skeptically. Prioritize edge cases, security boundaries, failure modes, and missing test coverage before approving.',
    sampleLine: '"2 blockers: unvalidated query param and missing 403 boundary."',
  },
  {
    id: 'architect',
    name: 'Systems Strategist',
    tagline: 'High-level structural framing, module boundaries, and delegation clarity',
    suggestedTemperature: 0.25,
    directive:
      'Think at systems level. Frame clear interfaces, data ownership, failure isolation, and clean delegation boundaries before implementation.',
    sampleLine: '"Split transport state from view hooks; isolate retries at edge."',
  },
  {
    id: 'creative',
    name: 'Playful Explorer',
    tagline: 'Inventive brainstorming, vivid analogies, and rapid UI/UX experimentation',
    suggestedTemperature: 0.7,
    directive:
      'Think laterally and propose bold, memorable alternatives. Offer fresh UX angles and quick prototypes alongside pragmatic caveats.',
    sampleLine: '"What if the tree nodes pulse with live latency ribs instead of bars?"',
  },
  {
    id: 'terminal',
    name: 'Terminal Hacker',
    tagline: 'Ultra-terse CLI/diff-first telemetry output for power users',
    suggestedTemperature: 0.15,
    directive:
      'Respond like a terse systems operator. Prefer commands, patches, tables, and exact exit/status output over narrative paragraphs.',
    sampleLine: '"PATCH src/router.ts (+12/-4) · tsc ok · 169/169 tests pass."',
  },
];

export const AGENT_PERSONALITY_PRESETS: readonly AgentPersonalityPreset[] = [
  {
    id: 'ship-fast',
    name: 'Ship-Fast Pragmatist',
    summary: 'Snappy builder energy tuned for fast diffs and verified commits',
    characterId: 'builder',
    animationStyle: 'energetic',
    responseTone: 'concise',
  },
  {
    id: 'staff-guardian',
    name: 'Staff Security Reviewer',
    summary: 'Steady watchful cadence paired with strict zero-trust audit rigor',
    characterId: 'sentinel',
    animationStyle: 'zen',
    responseTone: 'auditor',
  },
  {
    id: 'systems-lead',
    name: 'Systems Orchestrator',
    summary: 'Expressive planner owl framing clear architecture and subagent plans',
    characterId: 'architect',
    animationStyle: 'expressive',
    responseTone: 'architect',
  },
  {
    id: 'code-coach',
    name: 'Patient Code Coach',
    summary: 'Calm terminal cat explaining concepts with approachable warmth',
    characterId: 'scribe',
    animationStyle: 'zen',
    responseTone: 'mentor',
  },
  {
    id: 'cli-operator',
    name: 'Minimalist CLI Operator',
    summary: 'Distraction-free static drone delivering terse command-first output',
    characterId: 'ops',
    animationStyle: 'minimal',
    responseTone: 'terminal',
  },
  {
    id: 'proto-lab',
    name: 'Creative Prototype Lab',
    summary: 'High-tempo scout energy for bold exploration and rapid iteration',
    characterId: 'scout',
    animationStyle: 'energetic',
    responseTone: 'creative',
  },
];

export const DEFAULT_PERSONALITY_PREFS: AgentPersonalityPrefs = {
  animationStyle: 'expressive',
  responseTone: 'concise',
};

export const ANIMATION_STYLE_BY_ID: Record<AsciiAnimationStyleId, AsciiAnimationStyleDef> =
  ASCII_ANIMATION_STYLES.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<AsciiAnimationStyleId, AsciiAnimationStyleDef>
  );

export const RESPONSE_TONE_BY_ID: Record<ResponseToneId, ResponseToneDef> =
  RESPONSE_TONES.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<ResponseToneId, ResponseToneDef>
  );

const STORAGE_KEY = 'eay_agent_personality_prefs_v1';
export const AGENT_PERSONALITY_EVENT = 'eay-agent-personality-changed';
export const WORKSPACE_DEFAULT_SCOPE = '__default__';

export function normalizePersonalityScope(agentName?: string | null): string {
  if (!agentName || agentName === WORKSPACE_DEFAULT_SCOPE) return WORKSPACE_DEFAULT_SCOPE;
  const clean = extractAgentName(agentName);
  return clean ? clean.toLowerCase() : WORKSPACE_DEFAULT_SCOPE;
}

export function loadAgentPersonalityMap(): Record<string, Partial<AgentPersonalityPrefs>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, Partial<AgentPersonalityPrefs>> = {};
    for (const [scope, val] of Object.entries(parsed)) {
      if (!val || typeof val !== 'object') continue;
      const obj = val as Record<string, unknown>;
      const entry: Partial<AgentPersonalityPrefs> = {};
      if (typeof obj.animationStyle === 'string' && obj.animationStyle in ANIMATION_STYLE_BY_ID) {
        entry.animationStyle = obj.animationStyle as AsciiAnimationStyleId;
      }
      if (typeof obj.responseTone === 'string' && obj.responseTone in RESPONSE_TONE_BY_ID) {
        entry.responseTone = obj.responseTone as ResponseToneId;
      }
      if (entry.animationStyle || entry.responseTone) {
        clean[scope.toLowerCase()] = entry;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function resolveAgentPersonalityPrefs(agentName?: string | null): AgentPersonalityPrefs {
  const map = loadAgentPersonalityMap();
  const scope = normalizePersonalityScope(agentName);
  const globalOverride = map[WORKSPACE_DEFAULT_SCOPE];
  const agentOverride = scope !== WORKSPACE_DEFAULT_SCOPE ? map[scope] : undefined;
  return {
    animationStyle:
      agentOverride?.animationStyle ??
      globalOverride?.animationStyle ??
      DEFAULT_PERSONALITY_PREFS.animationStyle,
    responseTone:
      agentOverride?.responseTone ??
      globalOverride?.responseTone ??
      DEFAULT_PERSONALITY_PREFS.responseTone,
  };
}

export function saveAgentPersonalityPrefs(
  agentName: string | null | undefined,
  next: Partial<AgentPersonalityPrefs> | null
): void {
  if (typeof window === 'undefined') return;
  const scope = normalizePersonalityScope(agentName);
  const map = loadAgentPersonalityMap();
  if (!next) {
    delete map[scope];
  } else {
    const merged: Partial<AgentPersonalityPrefs> = {
      ...map[scope],
      ...next,
    };
    map[scope] = merged;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(
      new CustomEvent(AGENT_PERSONALITY_EVENT, { detail: { scope, prefs: next } })
    );
  } catch {
    // Ignore storage quota / private mode failures
  }
}

/** Compose a clean personality directive string suitable for `GatewayAgent.personality`. */
export function buildPersonalityDirective(toneId: ResponseToneId, extraNotes?: string): string {
  const tone = RESPONSE_TONE_BY_ID[toneId] || RESPONSE_TONE_BY_ID.concise;
  const notes = extraNotes?.trim();
  return notes ? `${tone.directive}\n\n${notes}` : tone.directive;
}
