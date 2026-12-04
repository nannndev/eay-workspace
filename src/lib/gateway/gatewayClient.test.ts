// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { normalizeGatewayBaseUrl } from './index';
import { sectionFromPath } from '../../App';

describe('normalizeGatewayBaseUrl', () => {
  it.each([
    ['http://127.0.0.1:20129/', 'http://127.0.0.1:20129'],
    ['http://127.0.0.1:20129/v1', 'http://127.0.0.1:20129'],
    ['  http://h:1/gateway/health  ', 'http://h:1'],
    ['http://h:1/health/', 'http://h:1'],
    ['', 'http://127.0.0.1:20129'],
  ])('%j → %s', (input, out) => {
    expect(normalizeGatewayBaseUrl(input)).toBe(out);
  });
});

describe('sectionFromPath', () => {
  it.each([
    ['/agents', 'agents'],
    ['/gateway/providers', 'gateway'],
    ['/workspace/ws_1', 'workspace'],
    ['/', 'workspace'],
    ['/nope', 'workspace'],
  ])('%s → %s', (path, section) => {
    expect(sectionFromPath(path)).toBe(section);
  });
});

describe('listMcpServers', () => {
  it('reads the gateway\'s { mcp_servers } response', async () => {
    const { listMcpServers } = await import('./index');
    const server = { name: 'demo', transport: 'http', url: 'http://x', enabled: true };
    const original = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ mcp_servers: [server] }), {
        headers: { 'content-type': 'application/json' },
      })) as typeof fetch;
    try {
      const list = await listMcpServers({ baseUrl: 'http://gw', adminToken: '', virtualKey: '' });
      expect(list.map((s) => s.name)).toEqual(['demo']);
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe('createVirtualKey', () => {
  it('returns the one-time secret as a string from the gateway\'s nested response', async () => {
    const { createVirtualKey } = await import('./index');
    const original = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ key: { id: 'k1', name: 'laptop', key_prefix: 'gw-sk-0800e1...', key: 'gw-sk-0800e1secret' } }),
        { headers: { 'content-type': 'application/json' } }
      )) as typeof fetch;
    try {
      const res = await createVirtualKey({ baseUrl: 'http://gw', adminToken: '', virtualKey: '' }, { name: 'laptop' });
      expect(res.key).toBe('gw-sk-0800e1secret');
      expect(res.id).toBe('k1');
      expect(res.record?.name).toBe('laptop');
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe('probeGatewayHealth', () => {
  it('returns ok when health and admin settings both return 200', async () => {
    const { probeGatewayHealth } = await import('./index');
    const original = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/gateway/health')) {
        return new Response(JSON.stringify({ status: 'ok', version: '0.14.1' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;
    try {
      const res = await probeGatewayHealth({ baseUrl: 'http://gw', adminToken: '', virtualKey: '' });
      expect(res.status).toBe('ok');
      expect(res.version).toBe('0.14.1');
    } finally {
      globalThis.fetch = original;
    }
  });

  it('returns unauthorized with server detail when health is ok but settings returns 401', async () => {
    const { probeGatewayHealth } = await import('./index');
    const original = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/gateway/health')) {
        return new Response(JSON.stringify({ status: 'ok', version: '0.14.1' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ detail: 'Admin token required' }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;
    try {
      const res = await probeGatewayHealth({ baseUrl: 'http://gw', adminToken: '', virtualKey: '' });
      expect(res.status).toBe('unauthorized');
      expect(res.error).toBe('Admin token required');
    } finally {
      globalThis.fetch = original;
    }
  });

  it('returns cors_blocked when /gateway/health returns 403', async () => {
    const { probeGatewayHealth } = await import('./index');
    const original = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ detail: 'Origin blocked' }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      })) as typeof fetch;
    try {
      const res = await probeGatewayHealth({ baseUrl: 'http://gw', adminToken: '', virtualKey: '' });
      expect(res.status).toBe('cors_blocked');
    } finally {
      globalThis.fetch = original;
    }
  });
});
