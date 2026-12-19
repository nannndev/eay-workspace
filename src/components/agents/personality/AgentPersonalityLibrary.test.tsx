// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GatewayAgent, GatewayConfig } from '../../../types/gateway';
import { getSavedAgentCharacterId } from '../../../lib/agents/agentCharacters';
import {
  RESPONSE_TONE_BY_ID,
  resolveAgentPersonalityPrefs,
} from '../../../lib/agents/agentPersonalities';
import { AgentPersonalityLibrary } from './AgentPersonalityLibrary';

const mockConfig: GatewayConfig = {
  baseUrl: 'http://127.0.0.1:4141',
  adminToken: 'test-admin',
  virtualKey: 'test-key',
};

const sampleAgents: GatewayAgent[] = [
  {
    name: 'reviewer',
    model: 'auto/reasoning',
    description: 'Security and diff reviewer',
    personality: 'Review changes carefully.',
    temperature: 0.2,
    enabled: true,
    skills: [],
    mcp: ['*'],
  },
];

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('AgentPersonalityLibrary', () => {
  it('toggles ASCII animation styles and response tones with live stage preview updates', async () => {
    const onStatus = vi.fn();
    render(
      <AgentPersonalityLibrary
        config={mockConfig}
        isConnected={false}
        agents={sampleAgents}
        onRefresh={vi.fn().mockResolvedValue(undefined)}
        onStatus={onStatus}
      />
    );

    // Toggle ASCII animation style to Minimal / Still
    const minimalBtn = screen.getByRole('button', { name: /Minimal \/ Still/i });
    await userEvent.click(minimalBtn);
    expect(minimalBtn.getAttribute('aria-pressed')).toBe('true');
    expect(resolveAgentPersonalityPrefs().animationStyle).toBe('minimal');

    // Toggle Response Tone to Strict Auditor
    const auditorBtn = screen.getByRole('button', { name: /Strict Auditor/i });
    await userEvent.click(auditorBtn);
    expect(auditorBtn.getAttribute('aria-pressed')).toBe('true');
    expect(resolveAgentPersonalityPrefs().responseTone).toBe('auditor');
    expect(screen.getByText(RESPONSE_TONE_BY_ID.auditor.directive)).toBeTruthy();
    expect(onStatus).toHaveBeenCalled();
  });

  it('scopes preferences to a specific agent and applies a curated preset', async () => {
    const onStatus = vi.fn();
    render(
      <AgentPersonalityLibrary
        config={mockConfig}
        isConnected={true}
        agents={sampleAgents}
        onRefresh={vi.fn().mockResolvedValue(undefined)}
        onStatus={onStatus}
      />
    );

    await userEvent.click(screen.getByLabelText(/Target agent scope/i));
    await userEvent.click(screen.getByRole('option', { name: 'agent/reviewer' }));

    const applyButtons = screen.getAllByRole('button', { name: /Apply Preset/i });
    await userEvent.click(applyButtons[0]);

    expect(getSavedAgentCharacterId('reviewer')).toBe('builder');
    expect(resolveAgentPersonalityPrefs('reviewer')).toEqual({
      animationStyle: 'energetic',
      responseTone: 'concise',
    });
    // Workspace default remains untouched
    expect(resolveAgentPersonalityPrefs()).toEqual({
      animationStyle: 'expressive',
      responseTone: 'concise',
    });
  });

  it('saves compiled tone directive to a gateway agent and supports Create Agent with Tone', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ agent: sampleAgents[0] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const onStatus = vi.fn();
    const onCreateAgentWithPreset = vi.fn();

    render(
      <AgentPersonalityLibrary
        config={mockConfig}
        isConnected={true}
        agents={sampleAgents}
        onRefresh={onRefresh}
        onStatus={onStatus}
        onCreateAgentWithPreset={onCreateAgentWithPreset}
      />
    );

    await userEvent.click(screen.getByLabelText(/Target agent scope/i));
    await userEvent.click(screen.getByRole('option', { name: 'agent/reviewer' }));
    await userEvent.click(screen.getByRole('button', { name: /Terminal Hacker/i }));

    await userEvent.click(screen.getByRole('button', { name: /Save Tone to agent\/reviewer/i }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/gateway/agents/reviewer');
    expect((init as RequestInit).method).toBe('PUT');
    expect(onRefresh).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: /Create Agent with Tone/i }));
    expect(onCreateAgentWithPreset).toHaveBeenCalledWith(
      expect.objectContaining({
        personality: RESPONSE_TONE_BY_ID.terminal.directive,
        temperature: RESPONSE_TONE_BY_ID.terminal.suggestedTemperature,
      })
    );
  });
});
