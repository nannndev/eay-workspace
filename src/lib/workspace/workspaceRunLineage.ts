import { GatewayEvent, GatewaySubagentRun, WorkspaceMessage } from '../../types/gateway';

export const LOCAL_CANVAS_DEMO_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <style>
      * { box-sizing: border-box; }
      body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #09090b; color: #f4f4f5; display: grid; place-items: center; min-height: 100vh; }
      .panel { width: 320px; padding: 24px; border: 1px solid #27272a; border-radius: 10px; background: #111114; }
      .label { font-size: 12px; color: #a1a1aa; margin-bottom: 8px; }
      .clock { font-family: ui-monospace, monospace; font-size: 48px; font-weight: 600; letter-spacing: -0.02em; margin: 8px 0 20px; }
      .row { display: flex; gap: 8px; }
      button { flex: 1; padding: 10px; border-radius: 6px; border: 1px solid #2e2e38; background: #18181c; color: #f4f4f5; font-weight: 500; cursor: pointer; }
      button.primary { background: #f4f4f5; color: #09090b; border-color: #f4f4f5; }
    </style>
  </head>
  <body>
    <div class="panel">
      <div class="label">Focus Session · 25 min</div>
      <div class="clock" id="t">25:00</div>
      <div class="row">
        <button class="primary" id="toggle">Start</button>
        <button id="reset">Reset</button>
      </div>
    </div>
    <script>
      let sec = 1500, timer = null;
      const el = document.getElementById('t');
      const btn = document.getElementById('toggle');
      const render = () => {
        const m = String(Math.floor(sec / 60)).padStart(2, '0');
        const s = String(sec % 60).padStart(2, '0');
        el.textContent = m + ':' + s;
      };
      btn.onclick = () => {
        if (timer) { clearInterval(timer); timer = null; btn.textContent = 'Start'; }
        else { timer = setInterval(() => { if (sec > 0) { sec--; render(); } }, 1000); btn.textContent = 'Pause'; }
      };
      document.getElementById('reset').onclick = () => { clearInterval(timer); timer = null; sec = 1500; btn.textContent = 'Start'; render(); };
    </script>
  </body>
</html>`;

export interface RunLineageResult {
  eventsByRunId: Map<string, GatewayEvent[]>;
  subagentsByRunId: Map<string, GatewaySubagentRun[]>;
  activeLineageIds: Set<string>;
}

/**
 * Group live gateway events & subagent trees by each assistant message's runId (including child subagents).
 */
export function computeRunLineageMaps(
  liveEvents: GatewayEvent[],
  subagentTree: GatewaySubagentRun[],
  messages: WorkspaceMessage[],
  activeRunId: string | null
): RunLineageResult {
  const evMap = new Map<string, GatewayEvent[]>();
  const subMap = new Map<string, GatewaySubagentRun[]>();

  // Collect runIds present in this session + activeRunId
  const rootRunIds = new Set<string>();
  if (activeRunId) rootRunIds.add(activeRunId);
  for (const m of messages) {
    if (m.runId) rootRunIds.add(m.runId);
  }

  // Build parent -> children map from both subagentTree and liveEvents
  const childrenByParent = new Map<string, Set<string>>();
  const addLink = (parent: string | null | undefined, child: string | null | undefined) => {
    if (!parent || !child) return;
    const s = childrenByParent.get(parent) || new Set<string>();
    s.add(child);
    childrenByParent.set(parent, s);
  };

  const walkSub = (runs: GatewaySubagentRun[]) => {
    for (const r of runs) {
      addLink(r.parent_id, r.id);
      if (r.children?.length) {
        for (const c of r.children) addLink(r.id, c.id);
        walkSub(r.children);
      }
    }
  };
  walkSub(subagentTree);

  for (const ev of liveEvents) {
    const rid = ev.run_id || ev.id;
    addLink(ev.parent_id, rid);
  }

  const collectLineage = (rootId: string): Set<string> => {
    const ids = new Set<string>([rootId]);
    const queue = [rootId];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const kids = childrenByParent.get(cur);
      if (!kids) continue;
      for (const k of kids) {
        if (!ids.has(k)) {
          ids.add(k);
          queue.push(k);
        }
      }
    }
    return ids;
  };

  // Index subagent tree nodes by parent_id or root id
  const findSubagentsFor = (lineage: Set<string>): GatewaySubagentRun[] => {
    const matched: GatewaySubagentRun[] = [];
    const seen = new Set<string>();
    const walk = (runs: GatewaySubagentRun[]) => {
      for (const r of runs) {
        if (seen.has(r.id)) continue;
        if (lineage.has(r.id) || (r.parent_id && lineage.has(r.parent_id))) {
          // If r itself is the root chat run, include its children as workers; otherwise include r
          if (r.id === activeRunId || rootRunIds.has(r.id)) {
            if (r.children?.length) {
              for (const c of r.children) {
                if (!seen.has(c.id)) {
                  seen.add(c.id);
                  matched.push(c);
                }
              }
            }
          } else {
            seen.add(r.id);
            matched.push(r);
          }
        } else if (r.children?.length) {
          walk(r.children);
        }
      }
    };
    walk(subagentTree);
    return matched;
  };

  let activeLineage = new Set<string>();

  for (const rootId of rootRunIds) {
    const lineage = collectLineage(rootId);
    if (rootId === activeRunId) activeLineage = lineage;

    // Chronological order (oldest -> newest)
    const matchedEvents = liveEvents
      .filter((ev) => {
        const rid = ev.run_id || ev.id;
        return Boolean(rid && lineage.has(rid));
      })
      .slice()
      .sort((a, b) => (a.ts || 0) - (b.ts || 0));

    if (matchedEvents.length > 0) evMap.set(rootId, matchedEvents);
    const subs = findSubagentsFor(lineage);
    if (subs.length > 0) subMap.set(rootId, subs);
  }

  return {
    eventsByRunId: evMap,
    subagentsByRunId: subMap,
    activeLineageIds: activeLineage,
  };
}
