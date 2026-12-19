import { describe, expect, it } from 'vitest';
import { buildPtyUrl, makeTab } from './integratedTerminalDrawerPty';

describe('integratedTerminalDrawerPty', () => {
  it('builds a ws pty url with size and trimmed token', () => {
    const url = buildPtyUrl({ baseUrl: 'http://localhost:1/', adminToken: ' t ', virtualKey: '' }, 'a/b', 10, 5);
    expect(url).toBe('ws://localhost:1/gateway/projects/a%2Fb/pty?cols=10&rows=5&admin_token=t');
  });

  it('makes connecting tabs with unique ids and increasing shell numbers', () => {
    const a = makeTab();
    const b = makeTab();
    expect(a.status).toBe('connecting');
    expect(a.nonce).toBe(0);
    expect(a.id).not.toBe(b.id);
    expect(Number(b.title.split(' ')[1])).toBe(Number(a.title.split(' ')[1]) + 1);
  });
});
