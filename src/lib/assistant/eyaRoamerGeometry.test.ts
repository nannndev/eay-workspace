import { describe, expect, it } from 'vitest';
import { EYA_SIZE, SAFE_MARGIN, TOP_SAFE, BOTTOM_SAFE, clampPoint, pickCozyWaypoint } from './eyaRoamerGeometry';

describe('eyaRoamerGeometry', () => {
  it('clamps a point inside the safe viewport box', () => {
    expect(clampPoint({ x: -50, y: -50 }, 1000, 800)).toEqual({ x: SAFE_MARGIN, y: TOP_SAFE });
    expect(clampPoint({ x: 5000, y: 5000 }, 1000, 800)).toEqual({
      x: 1000 - EYA_SIZE - SAFE_MARGIN,
      y: 800 - EYA_SIZE - BOTTOM_SAFE,
    });
  });

  it('prefers a waypoint at least 150px away from the current spot', () => {
    const rolls = [0.1, 0, 0, 0.1, 1, 0];
    let i = 0;
    const rng = () => rolls[i++ % rolls.length];
    const current = { x: SAFE_MARGIN, y: 800 - EYA_SIZE - BOTTOM_SAFE };
    const next = pickCozyWaypoint(1000, 800, false, rng, current);
    expect(Math.hypot(next.x - current.x, next.y - current.y)).toBeGreaterThanOrEqual(150);
  });
});
