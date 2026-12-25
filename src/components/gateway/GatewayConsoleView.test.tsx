// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { GatewayConsoleView } from './GatewayConsoleView';
import { mockGateway, renderWithGateway } from '../../test/render';
import fixtures from '../../test/fixtures/gateway.json';

afterEach(cleanup);

// Responses recorded from a real (empty) gateway with one project, key, combo and MCP server.
const routes = Object.fromEntries(Object.entries(fixtures).map(([k, body]) => [k, { body }]));

const renderTab = (tab: string, extra: Parameters<typeof mockGateway>[0] = {}) => {
  mockGateway({ ...routes, ...extra });
  return renderWithGateway(
    <Routes>
      <Route path="/gateway/:tab?" element={<GatewayConsoleView onOpenProjectModal={() => {}} />} />
    </Routes>,
    { route: `/gateway/${tab}` }
  );
};

describe('GatewayConsoleView', () => {
  it.each([
    ['connection', /Daemon Connection/],
    ['providers', /DeepSeek/],
    ['keys', /ci-key/],
    ['projects', /Demo Project/],
    ['usage', /No usage in this range/],
  ])('renders the %s tab with gateway data', async (tab, text) => {
    renderTab(tab);
    expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
  });

  it('falls back to the connection tab for an unknown tab', async () => {
    renderTab('nope');
    expect(await screen.findByText(/Daemon Connection/)).toBeTruthy();
  });

  it('shows list counts in the tab bar', async () => {
    renderTab('connection');
    expect(await screen.findByRole('button', { name: 'Virtual Keys (1)' })).toBeTruthy();
  });

  it('lists usage per app and filters the charts and the log to one app', async () => {
    const apps = [
      { app: 'eay-code', requests: 3, tokens: 900, cost: 0.5 },
      { app: null, requests: 1, tokens: 100, cost: 0 },
    ];
    const tz = -new Date().getTimezoneOffset();
    const analytics = (model: string) => ({
      body: { days: [], models: [{ model, provider: 'p', tokens: 1, cost: 0 }], agents: [], teams: [], apps },
    });
    const row = { ts: 1, provider: 'p', input_tokens: 1, output_tokens: 1, duration_ms: 1, status: 'success', status_code: 200 };
    renderTab('usage', {
      'GET /gateway/analytics': analytics('every-model'),
      [`GET /gateway/analytics?days=7&tz_offset_min=${tz}&app=eay-code`]: analytics('code-model'),
      [`GET /gateway/analytics?days=7&tz_offset_min=${tz}&app=`]: analytics('unknown-model'),
      'GET /gateway/usage': {
        body: { usage: [{ ...row, id: '1', model: 'log-a', app: 'eay-code' }, { ...row, id: '2', model: 'log-b' }] },
      },
    });
    const group = within(await screen.findByRole('group', { name: 'Filter usage by app' }));
    expect(group.getByRole('button', { name: /All apps.*4.*1\.0K.*\$0\.50/ }).getAttribute('aria-pressed')).toBe('true');
    expect(await screen.findByText('Upstream Request Log (2)')).toBeTruthy();

    fireEvent.click(group.getByRole('button', { name: /eay-code/ }));
    expect(await screen.findByText('p/code-model')).toBeTruthy();
    expect(screen.queryByText('p/every-model')).toBeNull();
    expect(screen.getByText('p/log-a')).toBeTruthy();
    expect(screen.queryByText('p/log-b')).toBeNull();

    fireEvent.click(group.getByRole('button', { name: /Unknown/ }));
    expect(await screen.findByText('p/unknown-model')).toBeTruthy();
    expect(screen.getByText('p/log-b')).toBeTruthy();

    fireEvent.click(group.getByRole('button', { name: /All apps/ }));
    await waitFor(() => expect(screen.getByText('p/every-model')).toBeTruthy());
  });

  it('counts the cards from the chosen range, and asks for all history without `days`', async () => {
    const tz = -new Date().getTimezoneOffset();
    const day = (input: number) => ({
      body: { days: [{ date: '2026-01-01', requests: 2, input, output: 50_070_643, cached: 0, cost: 8610.478 }] },
    });
    renderTab('usage', {
      'GET /gateway/analytics': day(1_000_000),
      [`GET /gateway/analytics?tz_offset_min=${tz}`]: day(16_516_909_895),
    });
    expect(await screen.findByRole('button', { name: /Input tokens.*1\.00M/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(await screen.findByRole('button', { name: /Input tokens.*16\.52B/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Est\. cost.*\$8,610\.48/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Output tokens/ }));
    expect(screen.getByRole('list', { name: /^Output tokens per/ })).toBeTruthy();
  });

  it('shows the usage page without the app list on a core that does not report apps', async () => {
    renderTab('usage');
    expect(await screen.findByText(/No usage in this range/)).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Filter usage by app' })).toBeNull();
  });
});
