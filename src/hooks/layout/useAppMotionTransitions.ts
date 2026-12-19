import { useMemo } from 'react';
import type { AppThemeState } from '../../lib/layout/appTypes';

export function useAppMotionTransitions(appearance: AppThemeState['appearance']) {
  // Use a finite, critically damped cubic-bezier tween for sidebar width so it never
  // leaves a long sub-pixel spring tail that triggers repeated layout reflows.
  const sidebarTransition = useMemo(
    () =>
      appearance.motionPreset === 'snappy'
        ? { type: 'tween' as const, duration: 0.14, ease: [0.22, 1, 0.36, 1] as const }
        : appearance.motionPreset === 'reduced'
          ? { type: 'tween' as const, duration: 0.01 }
          : { type: 'tween' as const, duration: 0.2, ease: [0.22, 1, 0.36, 1] as const },
    [appearance.motionPreset]
  );

  const viewTransition = useMemo(
    () => ({
      duration:
        appearance.motionPreset === 'snappy'
          ? 0.12
          : appearance.motionPreset === 'reduced'
            ? 0.01
            : 0.18,
      ease: [0.16, 1, 0.3, 1] as const,
    }),
    [appearance.motionPreset]
  );

  return { sidebarTransition, viewTransition };
}
