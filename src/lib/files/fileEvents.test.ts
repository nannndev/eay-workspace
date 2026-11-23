import { describe, expect, it } from 'vitest';
import { GatewayEvent } from '../../types/gateway';
import { inferStatusFromEvent, isFileMutationEvent, normalizeEventPath } from './fileEvents';

const ev = (meta: Record<string, unknown>) =>
  ({ id: 'r', phase: 'calling_tool', message: '', ts: 0, meta }) as unknown as GatewayEvent;

describe('normalizeEventPath', () => {
  it('strips the project root and ./ and normalizes backslashes', () => {
    expect(normalizeEventPath('/home/me/app/src/a.ts', '/home/me/app/')).toBe('src/a.ts');
    expect(normalizeEventPath('./src/a.ts')).toBe('src/a.ts');
    expect(normalizeEventPath('C:\\app\\src\\a.ts', 'C:\\app')).toBe('src/a.ts');
  });

  it('leaves paths outside the root alone', () => {
    expect(normalizeEventPath('/other/a.ts', '/home/me/app')).toBe('/other/a.ts');
  });
});

describe('isFileMutationEvent', () => {
  it('needs a file', () => {
    expect(isFileMutationEvent(ev({ action: 'edit' }))).toBe(false);
  });
  it('treats writes, diffs and line counts as mutations', () => {
    expect(isFileMutationEvent(ev({ file: 'a', action: 'edit_file' }))).toBe(true);
    expect(isFileMutationEvent(ev({ file: 'a', added: 3 }))).toBe(true);
    expect(isFileMutationEvent(ev({ file: 'a', tool: 'mcp__eay_project__write_file' }))).toBe(true);
  });
  it('ignores reads', () => {
    expect(isFileMutationEvent(ev({ file: 'a', action: 'read', tool: 'read_file' }))).toBe(false);
  });
});

describe('inferStatusFromEvent', () => {
  it.each([
    [{ action: 'create' }, 'A'],
    [{ tool: 'delete_file' }, 'D'],
    [{ action: 'edit' }, 'M'],
  ])('%j → %s', (meta, status) => {
    expect(inferStatusFromEvent(ev(meta))).toBe(status);
  });
});
