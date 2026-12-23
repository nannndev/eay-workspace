import { describe, expect, it } from 'vitest';
import { newUiActions, parseUiAction } from './uiAction';

const ev = (ui: unknown, phase = 'ui_action') => ({ phase, meta: { ui } }) as never;

describe('parseUiAction', () => {
  it('maps every action kind the gateway sends', () => {
    expect(parseUiAction(ev({ kind: 'set_theme', theme: 'paper-studio' }))).toEqual({ kind: 'set_theme', theme: 'paper-studio' });
    expect(parseUiAction(ev({ kind: 'navigate', page: 'skills', project_id: null, tab: null }))).toEqual({ kind: 'navigate', path: '/skills' });
    expect(parseUiAction(ev({ kind: 'navigate', page: 'projects', project_id: 'prj_1', tab: 'usage' }))).toEqual({
      kind: 'navigate',
      path: '/projects/prj_1/usage',
    });
    expect(parseUiAction(ev({ kind: 'navigate', page: 'tasks', project_id: 'prj_1' }))).toEqual({ kind: 'navigate', path: '/tasks/prj_1' });
    expect(parseUiAction(ev({ kind: 'navigate', page: 'gateway', tab: 'providers' }))).toEqual({ kind: 'navigate', path: '/gateway/providers' });
    expect(parseUiAction(ev({ kind: 'open_project', project_id: 'prj_1', new_session: true }))).toEqual({ kind: 'open_project', projectId: 'prj_1' });
    expect(parseUiAction(ev({ kind: 'open_session', session_id: 's1' }))).toEqual({ kind: 'open_session', sessionId: 's1' });
    expect(parseUiAction(ev({ kind: 'reload_prefs', keys: ['x'] }))).toEqual({ kind: 'reload_prefs' });
    expect(parseUiAction(ev({ kind: 'reload_data', what: 'projects' }))).toEqual({ kind: 'reload_data', what: 'projects' });
    expect(parseUiAction(ev({ kind: 'reload_data', what: 'agents' }))).toEqual({ kind: 'reload_data', what: 'agents' });
    expect(parseUiAction(ev({ kind: 'reload_data', what: 'teams' }))).toEqual({ kind: 'reload_data', what: 'teams' });
    expect(parseUiAction(ev({ kind: 'reload_data', what: 'skills' }))).toEqual({ kind: 'reload_data', what: 'skills' });
  });

  it('ignores other events, unknown kinds and unsafe values', () => {
    expect(parseUiAction(ev({ kind: 'set_theme', theme: 'x' }, 'calling_tool'))).toBeNull();
    expect(parseUiAction({ phase: 'ui_action' } as never)).toBeNull();
    expect(parseUiAction(ev({ kind: 'format_disk' }))).toBeNull();
    expect(parseUiAction(ev({ kind: 'navigate', page: 'evil' }))).toBeNull();
    expect(parseUiAction(ev({ kind: 'open_session', session_id: '../../x' }))).toBeNull();
    expect(parseUiAction(ev({ kind: 'navigate', page: 'projects', project_id: 'a/b' }))).toEqual({ kind: 'navigate', path: '/workspace' });
    expect(parseUiAction(ev({ kind: 'reload_data', what: 'everything' }))).toBeNull();
  });
});

describe('newUiActions', () => {
  it('returns only actions after the cursor, oldest first, and skips replayed history', () => {
    const at = (ts: number, theme: string) => ({ phase: 'ui_action', ts, meta: { ui: { kind: 'set_theme', theme } } }) as never;
    const feed = [at(30, 'c'), { phase: 'generating', ts: 25 } as never, at(20, 'b'), at(10, 'a')];
    const first = newUiActions(feed, 15);
    expect(first.actions.map((a) => (a as { theme: string }).theme)).toEqual(['b', 'c']);
    expect(first.lastTs).toBe(30);
    expect(newUiActions(feed, first.lastTs).actions).toEqual([]);
  });
});
