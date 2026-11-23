// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockGateway, renderWithGateway } from '../../test/render';
import fixtures from '../../test/fixtures/gateway.json';
import { AgentsTeamsView } from './AgentsTeamsView';

const routes = Object.fromEntries(Object.entries(fixtures).map(([k, body]) => [k, { body }]));

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('AgentsTeamsView Agent Personality tab', () => {
  it('switches to the Agent Personality tab and renders style & tone toggles', async () => {
    mockGateway(routes);
    renderWithGateway(<AgentsTeamsView onLaunchAgentSession={vi.fn()} />);

    const personalityTab = await screen.findByRole('button', { name: 'Agent Personality' });
    await userEvent.click(personalityTab);

    expect(screen.getByText('Agent Personality Library')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Expressive/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Direct & Concise/i })).toBeTruthy();
    expect(screen.getByText('Curated Personality Presets')).toBeTruthy();
  });
});
