import {
  ChatWidth,
  FontScale,
  MotionPreset,
  SurfacePattern,
  ThemeTransitionPattern,
} from '../../../types/theme';
import { ReasoningEffort } from '../../../types/gateway';
import { TRANSITION_PATTERN_LABELS } from '../../theme/themeTransition';

export const SURFACE_CYCLE: SurfacePattern[] = [
  'none',
  'dots',
  'grid',
  'ascii-grid',
  'mesh',
  'aurora',
  'scanlines',
];
export const SURFACE_LABELS: Record<SurfacePattern, string> = {
  none: 'Clean',
  dots: 'Dot Matrix',
  grid: 'Tech Grid',
  'ascii-grid': 'ASCII Matrix',
  mesh: 'Ambient Mesh',
  aurora: 'Chromatic Aura',
  scanlines: 'Scanlines',
};

export const TRANSITION_CYCLE: ThemeTransitionPattern[] = [
  'random',
  'cross-fade',
  'diamond-burst',
  'hex-portal',
  'star-burst',
  'stepped-cascade',
  'split-curtain',
  'diagonal-weave',
  'pixel-curtain',
  'iris-grid',
  'radial-ripple',
  'none',
];
export const TRANSITION_LABELS = TRANSITION_PATTERN_LABELS;

export const WIDTH_CYCLE: ChatWidth[] = ['narrow', 'standard', 'wide'];
export const SCALE_CYCLE: FontScale[] = ['sm', 'md', 'lg'];
export const MOTION_CYCLE: MotionPreset[] = ['fluid', 'snappy', 'reduced'];
export const REASONING_CYCLE: ReasoningEffort[] = ['off', 'minimal', 'low', 'medium', 'high'];
