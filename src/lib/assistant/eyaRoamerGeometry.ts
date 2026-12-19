export interface Point {
  x: number;
  y: number;
}

export interface Footprint {
  id: number;
  x: number;
  y: number;
}

export const EYA_SIZE = 56;
export const SAFE_MARGIN = 22;
export const BOTTOM_SAFE = 42;
export const TOP_SAFE = 68;
export const WALK_SPEED_PX_PER_SEC = 76;
export const RETURN_MIN_SPEED = 240;
export const RETURN_MAX_DURATION_SEC = 1.25;
export const TUCK_IN_DURATION_MS = 280;
export const HOVER_LEAVE_GRACE_MS = 160;

export const STROLL_QUIPS = [
  'Just stretching my little paws~',
  'Exploring the cozy corners of your workspace!',
  'Double-click me anytime to chat!',
  'You can drag me anywhere you like~',
];

/**
 * Finds the exact screen coordinates of Eya's home slot in the workspace sidebar
 * so she can hop smoothly out of her dock and walk accurately right back into it.
 */
export function getDockAnchorPoint(): Point {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { x: 24, y: 520 };
  }
  const el = document.querySelector<HTMLElement>('[data-eya-dock-anchor="true"]');
  if (el) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: rect.left + rect.width / 2 - EYA_SIZE / 2,
        y: rect.top + rect.height / 2 - EYA_SIZE / 2,
      };
    }
  }
  return { x: 28, y: Math.max(TOP_SAFE, window.innerHeight - EYA_SIZE - 64) };
}

/**
 * Picks a cozy non-intrusive waypoint along the workspace perimeter (bottom floor,
 * left/right margins, or cozy corners) at least a noticeable distance from `current`
 * so every stroll feels visibly alive without blocking center editor content.
 */
export function pickCozyWaypoint(
  viewportW: number,
  viewportH: number,
  assistantOpen: boolean,
  rng: () => number = Math.random,
  current?: Point
): Point {
  const rightInset = assistantOpen ? 445 : SAFE_MARGIN;
  const minX = SAFE_MARGIN;
  const maxX = Math.max(minX + 40, viewportW - EYA_SIZE - rightInset);
  const minY = TOP_SAFE;
  const maxY = Math.max(minY + 40, viewportH - EYA_SIZE - BOTTOM_SAFE);

  let best: Point = { x: minX + 120, y: maxY - 12 };

  for (let attempt = 0; attempt < 5; attempt++) {
    const roll = rng();
    let candidate: Point;
    // 64% chance: stroll along the cozy bottom desk floor
    if (roll < 0.64) {
      candidate = {
        x: Math.round(minX + rng() * (maxX - minX)),
        y: Math.round(maxY - rng() * Math.min(36, maxY - minY)),
      };
    } else if (roll < 0.84) {
      // 20% chance: visit the right edge
      candidate = {
        x: Math.round(maxX - rng() * 20),
        y: Math.round(minY + 0.32 * (maxY - minY) + rng() * 0.68 * (maxY - minY)),
      };
    } else {
      // 16% chance: visit the left edge near sidebar
      candidate = {
        x: Math.round(minX + rng() * 28),
        y: Math.round(minY + 0.32 * (maxY - minY) + rng() * 0.68 * (maxY - minY)),
      };
    }

    best = candidate;
    if (!current || Math.hypot(candidate.x - current.x, candidate.y - current.y) >= 150) {
      return candidate;
    }
  }

  return best;
}

export function clampPoint(p: Point, viewportW: number, viewportH: number): Point {
  const maxX = Math.max(SAFE_MARGIN, viewportW - EYA_SIZE - SAFE_MARGIN);
  const maxY = Math.max(TOP_SAFE, viewportH - EYA_SIZE - BOTTOM_SAFE);
  return {
    x: Math.min(maxX, Math.max(SAFE_MARGIN, p.x)),
    y: Math.min(maxY, Math.max(TOP_SAFE, p.y)),
  };
}
