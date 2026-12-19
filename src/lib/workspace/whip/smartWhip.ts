import { GatewayEvent } from '../../../types/gateway';
import {
  DEFAULT_WHIP_SETTINGS,
  StickmanWhipSettings,
  WhipContextMode,
  WhipFrequency,
} from '../../../types/theme';

export interface SmartWhipProfile {
  /** True when Smart Context mode is actively driving behavior */
  smartActive: boolean;
  /** Active context when smart mode is driving */
  activeContext: WhipContextMode | null;
  /** Final speed multiplier after applying user base speed + context urgency */
  effectiveSpeed: number;
  /** Final whip cadence */
  effectiveFrequency: WhipFrequency;
  /** When true (e.g. waiting for user tool approval), stickman rests politely instead of whipping */
  paused: boolean;
  /** Context-aware comic callout text (e.g. THINK!, RUN IT!, WAKE UP!) */
  callout: string;
  /** Human-readable status label for the worker capsule */
  statusLabel: string;
  /** Short badge summary shown in Settings Live Preview */
  badgeLabel: string;
}

interface ContextPreset {
  frequency: WhipFrequency;
  speedMul: number;
  paused: boolean;
  callout: string;
  statusLabel: string;
  badgeLabel: string;
}

const CONTEXT_PRESETS: Record<WhipContextMode, ContextPreset> = {
  waiting_approval: {
    frequency: 'chill',
    speedMul: 0.75,
    paused: true,
    callout: 'APPROVE?',
    statusLabel: 'Waiting for you…',
    badgeLabel: 'Paused · approval',
  },
  thinking: {
    frequency: 'chill',
    speedMul: 0.85,
    paused: false,
    callout: 'THINK!',
    statusLabel: 'Thinking…',
    badgeLabel: 'Chill · thinking',
  },
  calling_tool: {
    frequency: 'burst',
    speedMul: 1.25,
    paused: false,
    callout: 'RUN IT!',
    statusLabel: 'Running tool…',
    badgeLabel: 'Burst · tool',
  },
  streaming: {
    frequency: 'steady',
    speedMul: 1.0,
    paused: false,
    callout: 'TYPE!',
    statusLabel: 'Streaming…',
    badgeLabel: 'Steady · streaming',
  },
  stalled: {
    frequency: 'rapid',
    speedMul: 1.55,
    paused: false,
    callout: 'WAKE UP!',
    statusLabel: 'Stalled! Waking…',
    badgeLabel: 'Rapid · stalled!',
  },
  error_retry: {
    frequency: 'burst',
    speedMul: 1.35,
    paused: false,
    callout: 'FIX IT!',
    statusLabel: 'Retrying…',
    badgeLabel: 'Burst · retry',
  },
};

export function detectWhipContext({
  activeRunEvents,
  hasPendingApprovals,
  isStalled,
}: {
  activeRunEvents: readonly GatewayEvent[];
  hasPendingApprovals: boolean;
  isStalled: boolean;
}): WhipContextMode {
  if (hasPendingApprovals) return 'waiting_approval';

  const latest = activeRunEvents[0];
  if (latest) {
    const phase = (latest.phase || '').toLowerCase();
    const exitCode = latest.meta?.exit_code;
    if (
      phase.includes('error') ||
      phase.includes('fail') ||
      phase.includes('retry') ||
      (typeof exitCode === 'number' && exitCode !== 0)
    ) {
      return 'error_retry';
    }
    if (isStalled) return 'stalled';
    if (phase === 'calling_tool' || phase.includes('tool')) {
      return 'calling_tool';
    }
    if (phase === 'thinking' || phase === 'routing' || phase.includes('plan')) {
      return 'thinking';
    }
  }

  if (isStalled) return 'stalled';
  return 'streaming';
}

export function resolveSmartWhipProfile({
  settings = DEFAULT_WHIP_SETTINGS,
  contextMode,
  queuedCount = 0,
  fallbackPhaseLabel = 'Working…',
}: {
  settings?: StickmanWhipSettings;
  contextMode?: WhipContextMode;
  queuedCount?: number;
  fallbackPhaseLabel?: string;
}): SmartWhipProfile {
  const baseSpeed = Math.max(0.5, Math.min(2, settings.speed || DEFAULT_WHIP_SETTINGS.speed));
  const baseFrequency = settings.frequency || DEFAULT_WHIP_SETTINGS.frequency;
  const smartEnabled = settings.smartMode !== false && Boolean(contextMode);

  if (!smartEnabled || !contextMode) {
    return {
      smartActive: false,
      activeContext: null,
      effectiveSpeed: baseSpeed,
      effectiveFrequency: baseFrequency,
      paused: false,
      callout: 'CRACK!',
      statusLabel: fallbackPhaseLabel,
      badgeLabel: `Manual · ${baseFrequency}`,
    };
  }

  const preset = CONTEXT_PRESETS[contextMode];
  const hasQueuePressure = queuedCount > 0 && !preset.paused;

  let effectiveSpeed = Math.round(baseSpeed * preset.speedMul * 100) / 100;
  let effectiveFrequency = preset.frequency;
  let callout = preset.callout;
  let badgeLabel = preset.badgeLabel;
  let statusLabel = preset.statusLabel;

  if (hasQueuePressure) {
    effectiveSpeed = Math.round((effectiveSpeed + 0.25) * 100) / 100;
    if (effectiveFrequency === 'chill' || effectiveFrequency === 'steady') {
      effectiveFrequency = 'rapid';
    }
    callout = 'HURRY!';
    badgeLabel = `Rapid · ${queuedCount} queued`;
    statusLabel = `${preset.statusLabel.replace(/…$/, '')} (${queuedCount} queued)`;
  }

  effectiveSpeed = Math.max(0.5, Math.min(2.4, effectiveSpeed));

  return {
    smartActive: true,
    activeContext: contextMode,
    effectiveSpeed,
    effectiveFrequency,
    paused: preset.paused,
    callout,
    statusLabel,
    badgeLabel,
  };
}
