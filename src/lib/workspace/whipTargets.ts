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
 * container (e.g. the active chat pane) with fallback to the whole document.
 */
export function findVisibleWhipTargets(scope?: HTMLElement | null): HTMLElement[] {
  const root: ParentNode = scope ?? document;
  const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-whip-target]'));
  const visible = nodes.filter(isElementVisibleInViewport);
  if (visible.length > 0 || !scope) return visible;
  return Array.from(document.querySelectorAll<HTMLElement>('[data-whip-target]')).filter(
    isElementVisibleInViewport
  );
}

/**
 * Computes where the stickman should stand so its whip tip (`x ≈ 72px` when facing right,
 * `x ≈ 6px` when flipped left) lands right on the target element's edge.
 */
export function computeWhipStandPoint(el: HTMLElement): WhipStandPoint | null {
  if (!isElementVisibleInViewport(el)) return null;
  const rect = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const targetMidY = rect.top + rect.height / 2;
  // Stickman whip contact sits at ~52% height of the 38px SVG
  const rawY = targetMidY - STICKMAN_H * 0.54;
  const y = Math.min(Math.max(rawY, VIEWPORT_PAD), vh - STICKMAN_H - VIEWPORT_PAD);

  const canStandLeft = rect.left >= STICKMAN_W - 6;
  const canStandRight = rect.right + STICKMAN_W - 6 <= vw;

  if (canStandLeft && (!canStandRight || rect.left > vw - rect.right + 40)) {
    return {
      x: Math.max(VIEWPORT_PAD, rect.left - (STICKMAN_W - 8)),
      y,
      facing: 1,
    };
  }
  if (canStandRight) {
    return {
      x: Math.min(vw - STICKMAN_W - VIEWPORT_PAD, rect.right - 8),
      y,
      facing: -1,
    };
  }
  // Tight edge fallback: perch right at the left edge facing right
  return {
    x: Math.max(VIEWPORT_PAD, Math.min(rect.left - 24, vw - STICKMAN_W - VIEWPORT_PAD)),
    y: Math.max(VIEWPORT_PAD, rect.top - STICKMAN_H + 6),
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
 * Fires a GPU-composited damped recoil + accent rim flash directly on the whipped UI element
 * (zero React re-renders).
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

  // 2. Crisp accent rim flash class
  el.classList.remove('whip-target-hit');
  void el.offsetWidth;
  el.classList.add('whip-target-hit');

  const prevTimer = hitTimers.get(el);
  if (prevTimer !== undefined) {
    window.clearTimeout(prevTimer);
  }
  const timer = window.setTimeout(() => {
    el.classList.remove('whip-target-hit');
    hitTimers.delete(el);
  }, 260);
  hitTimers.set(el, timer);
}
