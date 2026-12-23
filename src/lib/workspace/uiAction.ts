import type { GatewayEvent } from '../../types/gateway';

/** Pages the gateway's `navigate` tool may name (eay-core `control::PAGES`). */
const PAGES = new Set(['workspace', 'projects', 'tasks', 'agents', 'activity', 'skills', 'mcp', 'github', 'gateway']);
const SAFE_SEGMENT = /^[A-Za-z0-9_-]{1,128}$/;

export type UiAction =
  | { kind: 'set_theme'; theme: string }
  | { kind: 'navigate'; path: string }
  | { kind: 'open_project'; projectId: string }
  | { kind: 'open_session'; sessionId: string }
  | { kind: 'reload_prefs' }
  | { kind: 'reload_data'; what: 'projects' | 'sessions' | 'agents' | 'teams' | 'skills' };

/**
 * The action a gateway `ui_action` event asks for, or null when the event is not one or carries
 * something unexpected. Ids become URL segments, so anything but plain id characters is dropped.
 */
export function parseUiAction(ev: GatewayEvent): UiAction | null {
  if (ev.phase !== 'ui_action') return null;
  const ui = ev.meta?.ui as Record<string, unknown> | undefined;
  if (!ui || typeof ui !== 'object') return null;
  const id = (v: unknown) => (typeof v === 'string' && SAFE_SEGMENT.test(v) ? v : null);
  switch (ui.kind) {
    case 'set_theme': {
      const theme = id(ui.theme);
      return theme ? { kind: 'set_theme', theme } : null;
    }
    case 'navigate': {
      const page = typeof ui.page === 'string' && PAGES.has(ui.page) ? ui.page : null;
      if (!page) return null;
      const projectId = id(ui.project_id);
      const tab = id(ui.tab);
      if (page === 'projects') {
        if (!projectId) return { kind: 'navigate', path: '/workspace' };
        return { kind: 'navigate', path: tab ? `/projects/${projectId}/${tab}` : `/projects/${projectId}` };
      }
      if (page === 'tasks') return { kind: 'navigate', path: projectId ? `/tasks/${projectId}` : '/tasks' };
      if (page === 'gateway') return { kind: 'navigate', path: tab ? `/gateway/${tab}` : '/gateway' };
      return { kind: 'navigate', path: `/${page}` };
    }
    case 'open_project': {
      const projectId = id(ui.project_id);
      return projectId ? { kind: 'open_project', projectId } : null;
    }
    case 'open_session': {
      const sessionId = id(ui.session_id);
      return sessionId ? { kind: 'open_session', sessionId } : null;
    }
    case 'reload_prefs':
      return { kind: 'reload_prefs' };
    case 'reload_data':
      return ui.what === 'projects' || ui.what === 'sessions' || ui.what === 'agents' || ui.what === 'teams' || ui.what === 'skills'
        ? { kind: 'reload_data', what: ui.what }
        : null;
    default:
      return null;
  }
}

/**
 * `ui_action` events in `events` (newest first, as the live feed keeps them) newer than `afterTs`
 * (gateway seconds), oldest first, so a chain of actions runs in the order the assistant sent it.
 */
export function newUiActions(events: GatewayEvent[], afterTs: number): { actions: UiAction[]; lastTs: number } {
  let lastTs = afterTs;
  const actions: UiAction[] = [];
  for (const ev of [...events].reverse()) {
    const ts = ev.ts ?? 0;
    if (ev.phase !== 'ui_action' || ts <= afterTs) continue;
    lastTs = Math.max(lastTs, ts);
    const action = parseUiAction(ev);
    if (action) actions.push(action);
  }
  return { actions, lastTs };
}
