import type { GatewayEvent } from '../../types/gateway';

const GLOBAL_CAP = 300;
const PER_RUN_CAP = 100;

/**
 * Merge a new SSE batch (oldest→newest in `batch`) onto the live ring.
 * Keeps up to PER_RUN_CAP events per run_id so long agent/Cortex floods don't
 * wipe history other panels still need, while bounding total memory.
 */
export function appendLiveEvents(prev: GatewayEvent[], batch: GatewayEvent[]): GatewayEvent[] {
  if (batch.length === 0) return prev;
  const merged = [...batch.slice().reverse(), ...prev];
  const counts = new Map<string, number>();
  const out: GatewayEvent[] = [];
  for (const evt of merged) {
    const key = String(evt.run_id || evt.id || '_');
    const n = counts.get(key) ?? 0;
    if (n >= PER_RUN_CAP) continue;
    counts.set(key, n + 1);
    out.push(evt);
    if (out.length >= GLOBAL_CAP) break;
  }
  return out;
}

/**
 * Changes with every new event whose phase matches (`events` is newest first). The event `id` alone does not:
 * task and Cortex events carry the project id there.
 */
export function latestEventKey(
  events: GatewayEvent[],
  matches: (phase: string) => boolean
): string | null {
  const ev = events.find((e) => e.phase && matches(e.phase));
  return ev ? `${ev.ts}-${ev.phase}-${ev.target || ev.id || ''}` : null;
}
