import { describe, expect, it } from 'vitest';
import type { GatewayEvent } from '../../types/gateway';
import { latestEventKey } from './liveEvents';

describe('latestEventKey', () => {
  const phases = (phase: string) => phase.startsWith('task_');
  const event = (phase: string, ts: number) =>
    ({ id: 'prj_1', target: 'tsk_1', phase, ts }) as unknown as GatewayEvent;

  it('changes for each event although they all carry the project id', () => {
    const started = event('task_run_started', 1);
    const finished = event('task_run_finished', 2);
    const other = event('streaming', 3);
    const first = latestEventKey([started], phases);
    expect(latestEventKey([finished, started], phases)).not.toBe(first);
    expect(latestEventKey([other, started], phases)).toBe(first);
    expect(latestEventKey([other], phases)).toBeNull();
  });
});
