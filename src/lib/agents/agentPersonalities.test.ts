// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AGENT_PERSONALITY_EVENT,
  AGENT_PERSONALITY_PRESETS,
  ASCII_ANIMATION_STYLES,
  DEFAULT_PERSONALITY_PREFS,
  RESPONSE_TONES,
  RESPONSE_TONE_BY_ID,
  WORKSPACE_DEFAULT_SCOPE,
  buildPersonalityDirective,
  loadAgentPersonalityMap,
  resolveAgentPersonalityPrefs,
  saveAgentPersonalityPrefs,
} from './agentPersonalities';

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('agentPersonalities', () => {
  it('defines unique, complete animation styles, response tones, and presets', () => {
    const styleIds = new Set(ASCII_ANIMATION_STYLES.map((s) => s.id));
    expect(styleIds.size).toBe(ASCII_ANIMATION_STYLES.length);
    expect(ASCII_ANIMATION_STYLES.length).toBeGreaterThanOrEqual(4);

    const toneIds = new Set(RESPONSE_TONES.map((t) => t.id));
    expect(toneIds.size).toBe(RESPONSE_TONES.length);
    expect(RESPONSE_TONES.length).toBeGreaterThanOrEqual(6);

    const presetIds = new Set(AGENT_PERSONALITY_PRESETS.map((p) => p.id));
    expect(presetIds.size).toBe(AGENT_PERSONALITY_PRESETS.length);
    for (const preset of AGENT_PERSONALITY_PRESETS) {
      expect(styleIds.has(preset.animationStyle)).toBe(true);
      expect(toneIds.has(preset.responseTone)).toBe(true);
    }
  });

  it('persists workspace default and per-agent personality overrides with clean fallback', () => {
    expect(resolveAgentPersonalityPrefs('builder')).toEqual(DEFAULT_PERSONALITY_PREFS);

    const listener = vi.fn();
    window.addEventListener(AGENT_PERSONALITY_EVENT, listener);

    saveAgentPersonalityPrefs(WORKSPACE_DEFAULT_SCOPE, {
      animationStyle: 'zen',
      responseTone: 'mentor',
    });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(resolveAgentPersonalityPrefs('builder')).toEqual({
      animationStyle: 'zen',
      responseTone: 'mentor',
    });

    // Per-agent override (normalizing `agent/<name>`) beats workspace default
    saveAgentPersonalityPrefs('agent/Builder', { animationStyle: 'energetic' });
    expect(resolveAgentPersonalityPrefs('builder')).toEqual({
      animationStyle: 'energetic',
      responseTone: 'mentor',
    });
    expect(resolveAgentPersonalityPrefs('reviewer')).toEqual({
      animationStyle: 'zen',
      responseTone: 'mentor',
    });

    // Resetting per-agent override falls back to workspace default
    saveAgentPersonalityPrefs('builder', null);
    expect(resolveAgentPersonalityPrefs('builder')).toEqual({
      animationStyle: 'zen',
      responseTone: 'mentor',
    });

    window.removeEventListener(AGENT_PERSONALITY_EVENT, listener);
  });

  it('handles malformed localStorage JSON gracefully', () => {
    window.localStorage.setItem('eay_agent_personality_prefs_v1', '{broken-json');
    expect(loadAgentPersonalityMap()).toEqual({});
    expect(resolveAgentPersonalityPrefs()).toEqual(DEFAULT_PERSONALITY_PREFS);
  });

  it('compiles clean directives with optional extra notes', () => {
    expect(buildPersonalityDirective('auditor')).toBe(RESPONSE_TONE_BY_ID.auditor.directive);
    expect(buildPersonalityDirective('terminal', 'Always verify exit status.')).toBe(
      `${RESPONSE_TONE_BY_ID.terminal.directive}\n\nAlways verify exit status.`
    );
  });
});
