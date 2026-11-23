// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import {
  AGENT_CHARACTERS,
  CharacterMood,
  MOOD_FRAME_INTERVAL_MS,
  extractAgentName,
  getCharacterCompactFrames,
  getCharacterFrames,
  getCharacterInlineFrames,
  getSavedAgentCharacterId,
  moodFromTreeNodeState,
  resolveAgentCharacter,
  saveAgentCharacter,
} from './agentCharacters';

const ALL_MOODS: readonly CharacterMood[] = [
  'idle',
  'thinking',
  'working',
  'approval',
  'done',
  'error',
];

afterEach(() => {
  window.localStorage.clear();
});

describe('agentCharacters', () => {
  it('extracts agent names from agent/<name> model prefixes', () => {
    expect(extractAgentName('agent/architect-lead')).toBe('architect-lead');
    expect(extractAgentName('security-reviewer')).toBe('security-reviewer');
    expect(extractAgentName('')).toBeNull();
  });

  it('auto-matches semantic roles to dedicated characters', () => {
    expect(resolveAgentCharacter('architect-lead').id).toBe('architect');
    expect(resolveAgentCharacter('agent/fullstack-builder').id).toBe('builder');
    expect(resolveAgentCharacter('deep-researcher').id).toBe('scout');
    expect(resolveAgentCharacter('security-reviewer').id).toBe('sentinel');
    expect(resolveAgentCharacter('docs-scribe').id).toBe('scribe');
    expect(resolveAgentCharacter('devops-release').id).toBe('ops');
    expect(resolveAgentCharacter('bug-debugger').id).toBe('spark');
  });

  it('deterministically assigns a consistent character for arbitrary custom names', () => {
    const first = resolveAgentCharacter('nebula-7');
    const second = resolveAgentCharacter('nebula-7');
    expect(first.id).toBe(second.id);
    expect(AGENT_CHARACTERS.some((c) => c.id === first.id)).toBe(true);
  });

  it('persists and restores custom character selections in localStorage', () => {
    saveAgentCharacter('custom-worker', 'scribe');
    expect(getSavedAgentCharacterId('custom-worker')).toBe('scribe');
    expect(resolveAgentCharacter('agent/custom-worker').id).toBe('scribe');

    saveAgentCharacter('custom-worker', null);
    expect(getSavedAgentCharacterId('custom-worker')).toBeNull();
  });

  it('maps Agent Tree node states and phases to live character moods', () => {
    expect(moodFromTreeNodeState('approval')).toBe('approval');
    expect(moodFromTreeNodeState('completed')).toBe('done');
    expect(moodFromTreeNodeState('failed')).toBe('error');
    expect(moodFromTreeNodeState('working', 'thinking')).toBe('thinking');
    expect(moodFromTreeNodeState('working', 'calling_tool')).toBe('working');
    expect(moodFromTreeNodeState('idle')).toBe('idle');
  });

  it('defines uniform-width multi-frame stage, compact, and inline ASCII art for every character & mood', () => {
    expect(AGENT_CHARACTERS.length).toBe(8);
    for (const ch of AGENT_CHARACTERS) {
      for (const mood of ALL_MOODS) {
        expect(MOOD_FRAME_INTERVAL_MS[mood]).toBeGreaterThan(0);

        const stageFrames = getCharacterFrames(ch, mood);
        expect(stageFrames.length).toBeGreaterThanOrEqual(2);
        for (const frame of stageFrames) {
          expect(frame.length).toBe(4);
          for (const line of frame) {
            expect(line.length).toBe(13);
          }
        }

        const compactFrames = getCharacterCompactFrames(ch, mood);
        expect(compactFrames.length).toBeGreaterThanOrEqual(2);
        for (const frame of compactFrames) {
          expect(frame.length).toBe(2);
          for (const line of frame) {
            expect(line.length).toBe(9);
          }
        }

        const inlineFrames = getCharacterInlineFrames(ch, mood);
        expect(inlineFrames.length).toBeGreaterThanOrEqual(2);
        for (const face of inlineFrames) {
          expect(face.trim().length).toBeGreaterThanOrEqual(4);
        }
      }
    }
  });
});
