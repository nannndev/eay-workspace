// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AssistantSettingsPanel } from './AssistantSettingsPanel';
import { mockGateway, renderWithGateway } from '../../test/render';

afterEach(cleanup);

const current = { agent: 'eay-assistant', mode: 'standard', approval: 'manual_for_writes', model: 'auto' };

const setup = () => {
  const calls = mockGateway({
    'GET /gateway/assistant': { body: current },
    'PUT /gateway/assistant': (body) => ({ body: { ...current, ...(body as object) } }),
    'GET /v1/models': { body: { data: [] } },
    'GET /gateway/models': { body: { models: [] } },
    'GET /gateway/combos': { body: { combos: {} } },
  });
  renderWithGateway(<AssistantSettingsPanel />);
  return calls;
};

const pick = async (label: string, option: RegExp) => {
  await userEvent.click(await screen.findByRole('button', { name: label }));
  await userEvent.click(screen.getByRole('option', { name: option }));
};

describe('AssistantSettingsPanel', () => {
  it('saves mode and approval to /gateway/assistant', async () => {
    const calls = setup();
    await pick('Assistant access mode', /Read only/);
    await pick('Assistant approval', /Ask every time/);
    await waitFor(() => {
      const puts = calls.filter((c) => c.method === 'PUT').map((c) => c.body);
      expect(puts).toEqual([{ mode: 'read_only' }, { approval: 'manual' }]);
    });
  });

  it('needs an explicit confirm before god mode', async () => {
    const calls = setup();
    await pick('Assistant access mode', /God mode/);
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Enable god mode' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ mode: 'god' }));
  });
});
