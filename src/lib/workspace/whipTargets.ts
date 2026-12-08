/**
 * Declarative `[data-whip-target]` discovery, stand-point geometry, and GPU-composited
 * physical recoil reactions for the roaming StickmanWhipStage.
 */

export interface WhipStandPoint {
  /** Viewport X (px) for the stickman SVG top-left corner */
  x: number;
  /** Viewport Y (px) for the stickman SVG top-left corner */
  y: number;
  /** +1 = stickman stands on the left and whips right; -1 = stands on the right and whips left */
  facing: 1 | -1;
}

const STICKMAN_W = 78;
const STICKMAN_H = 38;
const VIEWPORT_PAD = 8;

function isElementVisibleInViewport(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 16 || rect.height < 12) return false;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (rect.right < 12 || rect.left > vw - 12 || rect.bottom < 12 || rect.top > vh - 12) {
    return false;
  }
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
    return false;
  }
  return true;
}

/**
 * Returns all currently visible `[data-whip-target]` elements, optionally scoped to a
 * container (e.g. the composer toolbar). When a scope is provided, discovery stays strictly
 * inside that scope.
 */
export function findVisibleWhipTargets(scope?: HTMLElement | null): HTMLElement[] {
  const root: ParentNode = scope ?? document;
  const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-whip-target]'));
  return nodes.filter(isElementVisibleInViewport);
}

/**
 * Computes where the stickman should stand so its whip tip (`x ≈ 72px` when facing right,
 * `x ≈ 6px` when flipped left) lands right on the target element's edge, staying inside
 * `bounds` (e.g. the composer toolbar) when provided and never jumping above into the
 * message text box.
 */
export function computeWhipStandPoint(
  el: HTMLElement,
  bounds?: DOMRect | null
): WhipStandPoint | null {
  if (!isElementVisibleInViewport(el)) return null;
  const rect = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const minX = bounds ? Math.max(VIEWPORT_PAD, bounds.left + 2) : VIEWPORT_PAD;
  const maxX = bounds
    ? Math.min(vw - STICKMAN_W - VIEWPORT_PAD, bounds.right - STICKMAN_W - 2)
    : vw - STICKMAN_W - VIEWPORT_PAD;

  const targetMidY = rect.top + rect.height / 2;
  // Stickman whip contact sits at ~52% height of the 38px SVG
  const rawY = targetMidY - STICKMAN_H * 0.54;
  const minY = bounds ? Math.max(VIEWPORT_PAD, bounds.top - 6) : VIEWPORT_PAD;
  const maxY = bounds
    ? Math.min(vh - STICKMAN_H - VIEWPORT_PAD, bounds.bottom - STICKMAN_H + 4)
    : vh - STICKMAN_H - VIEWPORT_PAD;
  const y =
    minY <= maxY
      ? Math.min(Math.max(rawY, minY), maxY)
      : Math.min(Math.max(rawY, VIEWPORT_PAD), vh - STICKMAN_H - VIEWPORT_PAD);

  const leftStandX = rect.left - (STICKMAN_W - 8);
  const rightStandX = rect.right - 8;

  const canStandLeft = leftStandX >= minX;
  const canStandRight = rightStandX <= maxX;

  if (canStandLeft && canStandRight) {
    const leftRoom = rect.left - minX;
    const rightRoom = (bounds ? bounds.right : vw) - rect.right;
    if (leftRoom >= rightRoom) {
      return { x: leftStandX, y, facing: 1 };
    }
    return { x: rightStandX, y, facing: -1 };
  }
  if (canStandLeft) {
    return { x: leftStandX, y, facing: 1 };
  }
  if (canStandRight) {
    return { x: rightStandX, y, facing: -1 };
  }
  // Tight edge fallback: stay horizontally inside bounds on the same row
  const clampedX =
    minX <= maxX
      ? Math.min(Math.max(rect.left - 16, minX), maxX)
      : Math.max(VIEWPORT_PAD, Math.min(rect.left - 16, vw - STICKMAN_W - VIEWPORT_PAD));
  return {
    x: clampedX,
    y,
    facing: 1,
  };
}

/**
 * Picks the next visible target to walk over and whip, avoiding the current target when
 * other targets are available.
 */
export function pickNextWhipTarget(
  current: HTMLElement | null,
  scope?: HTMLElement | null
): HTMLElement | null {
  const candidates = findVisibleWhipTargets(scope);
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];
  const others = candidates.filter((el) => el !== current);
  if (others.length === 0) return candidates[0];
  return others[Math.floor(Math.random() * others.length)];
}

const hitTimers = new WeakMap<HTMLElement, number>();

/**
 * Spawns a lightweight, GPU-composited kinetic spark + shockwave ripple at the exact whip
 * contact point on the target's edge (replaces the old blinking border rim).
 */
function spawnWhipImpactBurst(el: HTMLElement, facing: 1 | -1, isTurbo: boolean): void {
  if (typeof document === 'undefined' || !document.body) return;
  const rect = el.getBoundingClientRect();
  if (rect.width < 8 || rect.height < 8) return;

  const contactX = facing === 1 ? rect.left + 4 : rect.right - 4;
  const contactY = rect.top + rect.height * 0.5;
  const size = isTurbo ? 40 : 32;

  const burst = document.createElement('div');
  burst.setAttribute('aria-hidden', 'true');
  burst.style.position = 'fixed';
  burst.style.left = `${(contactX - size / 2).toFixed(1)}px`;
  burst.style.top = `${(contactY - size / 2).toFixed(1)}px`;
  burst.style.width = `${size}px`;
  burst.style.height = `${size}px`;
  burst.style.pointerEvents = 'none';
  burst.style.zIndex = '9999';
  burst.style.color = 'var(--accent)';
  burst.innerHTML = `<svg viewBox="0 0 40 40" width="${size}" height="${size}" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="20" cy="20" r="10" stroke="currentColor" stroke-width="2" stroke-opacity="0.75"/>
    <path d="M20 3L20 10M20 30L20 37M3 20L10 20M30 20L37 20M8 8L13 13M27 27L32 32M32 8L27 13M13 27L8 32" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;

  document.body.appendChild(burst);

  if (typeof burst.animate === 'function') {
    const anim = burst.animate(
      [
        { transform: 'scale(0.35) rotate(0deg)', opacity: 0.95 },
        { transform: `scale(${isTurbo ? 1.35 : 1.15}) rotate(${facing * 24}deg)`, opacity: 0.85, offset: 0.45 },
        { transform: `scale(${isTurbo ? 1.65 : 1.4}) rotate(${facing * 40}deg)`, opacity: 0 },
      ],
      { duration: isTurbo ? 260 : 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
    );
    anim.onfinish = () => burst.remove();
    window.setTimeout(() => {
      if (burst.isConnected) burst.remove();
    }, 420);
  } else {
    window.setTimeout(() => burst.remove(), 300);
  }
}

/**
 * Fires a GPU-composited damped recoil + kinetic spark shockwave directly at the whip
 * contact point on the UI element (no border blinking, zero React re-renders).
 */
export function triggerWhipTargetImpact(
  el: HTMLElement,
  facing: 1 | -1,
  isTurbo = false
): void {
  if (!el.isConnected) return;

  // 1. Directional physical jolt via Web Animations API
  if (typeof el.animate === 'function') {
    const dir = facing;
    const dx = (isTurbo ? 6.5 : 4.5) * dir;
    const dy = isTurbo ? -2 : -1.2;
    const rot = (isTurbo ? 1.8 : 1.15) * dir;
    try {
      el.animate(
        [
          { transform: 'translate3d(0, 0, 0) scale(1, 1) rotate(0deg)' },
          {
            transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(0.975, 1.035) rotate(${rot.toFixed(2)}deg)`,
            offset: 0.22,
          },
          {
            transform: `translate3d(${(-dx * 0.35).toFixed(1)}px, 0.5px, 0) scale(1.01, 0.99) rotate(${(-rot * 0.35).toFixed(2)}deg)`,
            offset: 0.58,
          },
          { transform: 'translate3d(0, 0, 0) scale(1, 1) rotate(0deg)' },
        ],
        {
          duration: isTurbo ? 240 : 320,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        }
      );
    } catch {
      // ignore animation errors in non-supporting environments
    }
  }

  // 2. Kinetic spark starburst + shockwave ripple at the exact contact edge
  spawnWhipImpactBurst(el, facing, isTurbo);

  // Keep hitTimers cleanup compatibility without adding any blinking border
  const prevTimer = hitTimers.get(el);
  if (prevTimer !== undefined) {
    window.clearTimeout(prevTimer);
    hitTimers.delete(el);
  }
}
