// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { McpPanel } from './McpPanel';
import { mockGateway, renderWithGateway } from '../../../test/render';

afterEach(cleanup);

const demo = { name: 'demo', transport: 'http', url: 'http://mcp.test/mcp', enabled: true };

describe('McpPanel', () => {
  it('lists the servers the gateway returns', async () => {
    mockGateway({ 'GET /gateway/mcp': { body: { mcp_servers: [demo] } } });
    renderWithGateway(<McpPanel onNotice={() => {}} />);
    expect(await screen.findByText('demo')).toBeTruthy();
    expect(screen.getByText(/http · http:\/\/mcp\.test\/mcp/)).toBeTruthy();
  });

  it('registers an HTTP server and refetches the list', async () => {
    let servers: unknown[] = [];
    const calls = mockGateway({
      'GET /gateway/mcp': () => ({ body: { mcp_servers: servers } }),
      'POST /gateway/mcp': (body) => {
        servers = [{ ...(body as object), enabled: true }];
        return { body: { mcp_server: body } };
      },
    });
    const notices: string[] = [];
    renderWithGateway(<McpPanel onNotice={(m) => notices.push(m)} />);

    await userEvent.type(screen.getByLabelText('Name'), 'files');
    await userEvent.type(screen.getByLabelText('URL'), 'http://files.test/mcp');
    await userEvent.click(screen.getByRole('button', { name: /save mcp server/i }));

    expect(await screen.findByText('files')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      name: 'files',
      transport: 'http',
      url: 'http://files.test/mcp',
    });
    expect(notices).toContain('MCP server registered.');
  });

  it('deletes a server', async () => {
    let servers: unknown[] = [demo];
    const calls = mockGateway({
      'GET /gateway/mcp': () => ({ body: { mcp_servers: servers } }),
      'DELETE /gateway/mcp/demo': () => {
        servers = [];
        return { body: { deleted: true } };
      },
    });
    renderWithGateway(<McpPanel onNotice={() => {}} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Delete MCP server demo' }));
    await waitFor(() => expect(screen.queryByText('demo')).toBeNull());
    expect(calls.some((c) => c.method === 'DELETE' && c.path === '/gateway/mcp/demo')).toBe(true);
  });

  it('reports invalid import JSON instead of calling the gateway', async () => {
    const calls = mockGateway({ 'GET /gateway/mcp': { body: { mcp_servers: [] } } });
    const notices: string[] = [];
    renderWithGateway(<McpPanel onNotice={(m) => notices.push(m)} />);

    await userEvent.type(screen.getByPlaceholderText(/mcpServers/), 'not json');
    await userEvent.click(screen.getByRole('button', { name: /import json/i }));

    await waitFor(() => expect(notices.length).toBe(1));
    expect(calls.some((c) => c.path === '/gateway/mcp/import')).toBe(false);
  });

  it('parses OpenAI-shaped MCP tools from /gateway/mcp/:name/tools and displays unprefixed tool names', async () => {
    mockGateway({
      'GET /gateway/mcp': { body: { mcp_servers: [demo] } },
      'POST /gateway/mcp/demo/tools': {
        body: {
          tools: [
            {
              type: 'function',
              function: {
                name: 'mcp__demo__list_issues',
                description: 'List issues from demo',
                parameters: { type: 'object', properties: {} },
              },
            },
            {
              type: 'function',
              function: {
                name: 'mcp__demo__create_issue',
                description: 'Create an issue',
                parameters: { type: 'object', properties: {} },
              },
            },
          ],
        },
      },
    });
    renderWithGateway(<McpPanel onNotice={() => {}} />);

    await userEvent.click(await screen.findByRole('button', { name: /^Tools$/i }));
    expect(await screen.findByText('Discovered tools (2) — Direct Tool Runner (POST /gateway/mcp/demo/call)')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'list_issues' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: 'create_issue' })).toBeTruthy();
  });

  it('displays built-in MCP servers and expandable tools even when no external servers are installed', async () => {
    mockGateway({
      'GET /gateway/mcp': {
        body: {
          mcp_servers: [],
          builtin_servers: [
            {
              name: 'eay_media',
              label: 'Media & Documents',
              description: 'Generate images, TTS audio, and documents.',
              status: 'active',
              intent_gated: true,
              tools: [
                { name: 'generate_image', description: 'Generate image' },
                { name: 'generate_document', description: 'Generate PDF/DOCX' },
              ],
            },
          ],
        },
      },
    });
    renderWithGateway(<McpPanel onNotice={() => {}} />);

    expect(await screen.findByText('Built-in MCP Servers')).toBeTruthy();
    expect(await screen.findByText('Media & Documents')).toBeTruthy();
    expect(screen.getByText('eay_media')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /2 tools/i }));
    expect(await screen.findByText('generate_image')).toBeTruthy();
    expect(screen.getByText('generate_document')).toBeTruthy();
  });
});
