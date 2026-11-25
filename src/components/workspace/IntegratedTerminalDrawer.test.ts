import { describe, expect, it } from 'vitest';
import { buildPtyUrl } from './IntegratedTerminalDrawer';

describe('buildPtyUrl', () => {
  it('turns the gateway base into a ws url with size and token', () => {
    const url = buildPtyUrl({ baseUrl: 'http://127.0.0.1:20129/v1/', adminToken: ' tok ', virtualKey: '' }, 'p 1', 120, 30);
    expect(url).toBe('ws://127.0.0.1:20129/gateway/projects/p%201/pty?cols=120&rows=30&admin_token=tok');
  });
  it('uses wss for https and omits an empty token', () => {
    const url = buildPtyUrl({ baseUrl: 'https://gw.example', adminToken: '', virtualKey: '' }, 'x', 80, 24);
    expect(url).toBe('wss://gw.example/gateway/projects/x/pty?cols=80&rows=24');
  });
});
