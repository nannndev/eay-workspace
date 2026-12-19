import type React from 'react';
import { WorkspaceMode } from '../../../types/gateway';
import { ActivityIntensity, ActivityRangeWeeks } from './sessionActivityHistory';

export type ActivityViewMode = 'split' | 'heatmap' | 'timeline';

export const RANGE_OPTIONS: Array<{ value: ActivityRangeWeeks; label: string }> = [
  { value: 4, label: '4W' },
  { value: 12, label: '12W' },
  { value: 24, label: '24W' },
  { value: 52, label: '1Y' },
];

export const VIEW_OPTIONS: Array<{ value: ActivityViewMode; label: string }> = [
  { value: 'split', label: 'Overview' },
  { value: 'heatmap', label: 'Heatmap' },
  { value: 'timeline', label: 'Timeline' },
];

export const MODE_LABELS: Record<WorkspaceMode, string> = {
  vibe: 'Code',
  research: 'Research',
  writing: 'Writing',
  general: 'Chat',
};

export const WEEKDAY_AXIS = ['Mon', '', 'Wed', '', 'Fri', '', ''];

export function cellStyleForIntensity(intensity: ActivityIntensity, inRange: boolean): React.CSSProperties {
  if (!inRange) {
    return { backgroundColor: 'transparent', borderColor: 'transparent' };
  }
  switch (intensity) {
    case 0:
      return {
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border-subtle)',
      };
    case 1:
      return {
        backgroundColor: 'color-mix(in srgb, var(--accent) 22%, var(--bg-canvas))',
        borderColor: 'color-mix(in srgb, var(--accent) 32%, var(--border-subtle))',
      };
    case 2:
      return {
        backgroundColor: 'color-mix(in srgb, var(--accent) 45%, var(--bg-canvas))',
        borderColor: 'color-mix(in srgb, var(--accent) 55%, var(--border-subtle))',
      };
    case 3:
      return {
        backgroundColor: 'color-mix(in srgb, var(--accent) 72%, var(--bg-canvas))',
        borderColor: 'color-mix(in srgb, var(--accent) 82%, var(--border-subtle))',
      };
    case 4:
      return {
        backgroundColor: 'var(--accent)',
        borderColor: 'var(--accent)',
      };
  }
}
