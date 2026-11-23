// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { GatewayConsoleView } from './GatewayConsoleView';
import { mockGateway, renderWithGateway } from '../../test/render';
import fixtures from '../../test/fixtures/gateway.json';

afterEach(cleanup);

// Responses recorded from a real (empty) gateway with one project, key, combo and MCP server.
const routes = Object.fromEntries(Object.entries(fixtures).map(([k, body]) => [k, { body }]));

const renderTab = (tab: string) => {
  mockGateway(routes);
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
    ['mcp', /^demo$/],
    ['projects', /Demo Project/],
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
    expect(await screen.findByRole('button', { name: 'MCP (1)' })).toBeTruthy();
  });
});
