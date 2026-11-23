import React, { useEffect, useId, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';

export type HeartbeatScale = 'gateway' | 'agent';
export type HeartbeatTier = 'optimal' | 'elevated' | 'degraded' | 'offline' | 'standby';

export interface LatencyClassification {
  tier: HeartbeatTier;
  label: string;
  color: string;
  textClass: string;
  cycleSec: number;
  bpm: number;
}

export interface LatencyHeartbeatProps {
  /** Latest real-time latency in milliseconds (null when unavailable/standby) */
  latencyMs: number | null;
  /** Recent chronological latency samples in ms */
  samples?: number[];
  /** Explicit connectivity or activity state */
  status?: 'ok' | 'offline' | 'cors_blocked' | 'unauthorized' | 'standby';
  /** Threshold scale: 'gateway' (HTTP ping ms) vs 'agent' (LLM/tool turn ms) */
  scale?: HeartbeatScale;
  /** Visual density variant */
  variant?: 'inline' | 'compact' | 'panel';
  /** Optional descriptive label for panel/inline headers */
  label?: string;
  /** Timestamp or counter that flashes the indicator on each fresh gateway pulse */
  pulseTimestamp?: number;
  /** Optional interactive handler to trigger an immediate gateway latency ping */
  onPing?: () => Promise<void> | void;
  className?: string;
}

export function formatHeartbeatLatency(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${Math.round(ms)}ms`;
}

export function classifyLatencyHealth(
  latencyMs: number | null,
  status: 'ok' | 'offline' | 'cors_blocked' | 'unauthorized' | 'standby' = 'ok',
  scale: HeartbeatScale = 'gateway'
): LatencyClassification {
  if (status === 'offline' || status === 'cors_blocked' || status === 'unauthorized') {
    return {
      tier: 'offline',
      label: status === 'cors_blocked' ? 'CORS' : status === 'unauthorized' ? 'Auth' : 'Offline',
      color: 'var(--status-err)',
      textClass: 'text-red-400',
      cycleSec: 0,
      bpm: 0,
    };
  }

  if (status === 'standby' || latencyMs === null || !Number.isFinite(latencyMs)) {
    return {
      tier: 'standby',
      label: 'Standby',
      color: 'var(--text-muted)',
      textClass: 'text-[var(--text-muted)]',
      cycleSec: 0,
      bpm: 0,
    };
  }

  const fastMax = scale === 'gateway' ? 200 : 1500;
  const warnMax = scale === 'gateway' ? 750 : 4500;

  if (latencyMs <= fastMax) {
    const ratio = Math.min(1, Math.max(0, latencyMs / fastMax));
    const cycleSec = Number((1.0 + ratio * 0.45).toFixed(2));
    return {
      tier: 'optimal',
      label: 'Fast',
      color: 'var(--status-ok)',
      textClass: 'text-emerald-400',
      cycleSec,
      bpm: Math.round(60 / cycleSec),
    };
  }

  if (latencyMs <= warnMax) {
    const ratio = Math.min(1, Math.max(0, (latencyMs - fastMax) / (warnMax - fastMax)));
    const cycleSec = Number((1.65 + ratio * 0.85).toFixed(2));
    return {
      tier: 'elevated',
      label: 'Elevated',
      color: 'var(--status-warn)',
      textClass: 'text-amber-400',
      cycleSec,
      bpm: Math.round(60 / cycleSec),
    };
  }

  const overRatio = Math.min(1, (latencyMs - warnMax) / warnMax);
  const cycleSec = Number((2.7 + overRatio * 1.3).toFixed(2));
  return {
    tier: 'degraded',
    label: 'Slow',
    color: 'var(--status-err)',
    textClass: 'text-red-400',
    cycleSec,
    bpm: Math.round(60 / cycleSec),
  };
}

/**
 * Generates an ECG-inspired waveform SVG path whose beat amplitude and complexity
 * dynamically respond to real-time latency readings.
 */
function buildEcgPath(
  width: number,
  height: number,
  samples: number[],
  latencyMs: number | null,
  scale: HeartbeatScale,
  beats: number,
  flatline: boolean
): string {
  const midY = height * 0.56;
  if (flatline) {
    return `M 0 ${midY.toFixed(1)} L ${width} ${midY.toFixed(1)}`;
  }

  const ceiling = scale === 'gateway' ? 900 : 5000;
  const recent = samples.length > 0 ? samples.slice(-beats) : latencyMs !== null ? [latencyMs] : [];
  const segW = width / beats;
  const maxUp = height * 0.44;
  const maxDown = height * 0.28;

  const parts: string[] = [`M 0 ${midY.toFixed(1)}`];

  for (let i = 0; i < beats; i++) {
    const x0 = i * segW;
    const sampleVal =
      recent.length > 0
        ? recent[Math.min(recent.length - 1, Math.floor((i / beats) * recent.length))]
        : latencyMs ?? 120;

    // Normalize intensity: lower latency => crisp, sharp high-amplitude spike; higher latency => broader, heavier wave
    const norm = Math.min(1, Math.max(0.08, sampleVal / ceiling));
    const peakAmp = maxUp * (0.58 + (1 - norm * 0.35) * 0.42);
    const dipAmp = maxDown * (0.55 + norm * 0.45);
    const pWave = peakAmp * 0.22;
    const tWave = peakAmp * 0.28;

    const p1 = x0 + segW * 0.14;
    const p2 = x0 + segW * 0.22;
    const p3 = x0 + segW * 0.28;
    const q = x0 + segW * 0.36;
    const r = x0 + segW * (0.43 + norm * 0.04);
    const s = x0 + segW * (0.52 + norm * 0.06);
    const st = x0 + segW * 0.62;
    const t1 = x0 + segW * 0.72;
    const t2 = x0 + segW * 0.82;
    const end = x0 + segW;

    parts.push(
      `L ${p1.toFixed(1)} ${midY.toFixed(1)}`,
      `L ${p2.toFixed(1)} ${(midY - pWave).toFixed(1)}`,
      `L ${p3.toFixed(1)} ${midY.toFixed(1)}`,
      `L ${q.toFixed(1)} ${(midY + dipAmp * 0.45).toFixed(1)}`,
      `L ${r.toFixed(1)} ${(midY - peakAmp).toFixed(1)}`,
      `L ${s.toFixed(1)} ${(midY + dipAmp).toFixed(1)}`,
      `L ${st.toFixed(1)} ${midY.toFixed(1)}`,
      `L ${t1.toFixed(1)} ${(midY - tWave).toFixed(1)}`,
      `L ${t2.toFixed(1)} ${midY.toFixed(1)}`,
      `L ${end.toFixed(1)} ${midY.toFixed(1)}`
    );
  }

  return parts.join(' ');
}

function computeJitter(samples: number[]): number | null {
  if (samples.length < 2) return null;
  let totalDiff = 0;
  for (let i = 1; i < samples.length; i++) {
    totalDiff += Math.abs(samples[i] - samples[i - 1]);
  }
  return Math.round(totalDiff / (samples.length - 1));
}

export const LatencyHeartbeat: React.FC<LatencyHeartbeatProps> = ({
  latencyMs,
  samples = [],
  status = 'ok',
  scale = 'gateway',
  variant = 'inline',
  label,
  pulseTimestamp,
  onPing,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const [pinging, setPinging] = useState(false);
  const [pulseFlash, setPulseFlash] = useState(false);

  const info = useMemo(
    () => classifyLatencyHealth(latencyMs, status, scale),
    [latencyMs, status, scale]
  );

  const isFlatline = info.tier === 'offline' || info.tier === 'standby';

  // Brief subtle flash whenever a fresh real-time heartbeat timestamp arrives
  useEffect(() => {
    if (!pulseTimestamp) return;
    setPulseFlash(true);
    const t = window.setTimeout(() => setPulseFlash(false), 360);
    return () => window.clearTimeout(t);
  }, [pulseTimestamp]);

  const handleManualPing = async (e: React.MouseEvent) => {
    if (!onPing || pinging) return;
    e.stopPropagation();
    setPinging(true);
    try {
      await onPing();
    } finally {
      setPinging(false);
    }
  };

  const validSamples = useMemo(
    () => samples.filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0),
    [samples]
  );

  const dims =
    variant === 'compact'
      ? { width: 46, height: 16, beats: 1, dashTotal: '72' }
      : variant === 'inline'
      ? { width: 64, height: 20, beats: 2, dashTotal: '116' }
      : { width: 260, height: 34, beats: 4, dashTotal: '340' };

  const pathD = useMemo(
    () =>
      buildEcgPath(
        dims.width,
        dims.height,
        validSamples,
        latencyMs,
        scale,
        dims.beats,
        isFlatline
      ),
    [dims.width, dims.height, dims.beats, validSamples, latencyMs, scale, isFlatline]
  );

  const animStyle = !isFlatline
    ? ({
        '--hb-duration': `${info.cycleSec}s`,
        '--hb-dash-total': dims.dashTotal,
      } as React.CSSProperties)
    : undefined;

  // ── COMPACT VARIANT (Agent Tree Nodes & Per-Agent Stat Cards) ──
  if (variant === 'compact') {
    return (
      <div
        className={`inline-flex items-center gap-1.5 min-w-0 select-none ${className}`}
        title={
          isFlatline
            ? `${info.label} — no live latency signal`
            : `Latency: ${formatHeartbeatLatency(latencyMs)} (${info.label} · ${info.bpm} bpm)`
        }
      >
        <svg
          width={dims.width}
          height={dims.height}
          viewBox={`0 0 ${dims.width} ${dims.height}`}
          className="shrink-0 overflow-visible"
          aria-hidden="true"
        >
          {/* Dim baseline trace */}
          <path
            d={pathD}
            fill="none"
            stroke={info.color}
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={isFlatline ? 0.35 : 0.24}
          />
          {/* Live sweeping ECG pulse */}
          {!isFlatline && (
            <path
              d={pathD}
              fill="none"
              stroke={info.color}
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="24 72"
              className="animate-heartbeat-trace"
              style={animStyle}
            />
          )}
          {/* Terminal pulse node */}
          <circle
            cx={dims.width - 2}
            cy={dims.height * 0.56}
            r={pulseFlash ? 2.4 : 1.75}
            fill={info.color}
            opacity={isFlatline ? 0.45 : 0.95}
            className={!isFlatline ? 'animate-heartbeat-beacon' : undefined}
            style={animStyle}
          />
        </svg>

        <span className="inline-flex items-center gap-1 text-[10px] font-mono tabular-nums whitespace-nowrap shrink-0">
          {!isFlatline && (
            <span className="text-[var(--text-primary)] font-medium">
              {formatHeartbeatLatency(latencyMs)}
            </span>
          )}
          <span className={info.textClass}>{info.label}</span>
        </span>
      </div>
    );
  }

  // ── INLINE VARIANT (Agent Tree Floating Bar & Fleet Overview Header) ──
  if (variant === 'inline') {
    const inner = (
      <>
        <svg
          width={dims.width}
          height={dims.height}
          viewBox={`0 0 ${dims.width} ${dims.height}`}
          className="shrink-0 overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`hb-grad-${uid}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={info.color} stopOpacity="0.15" />
              <stop offset="70%" stopColor={info.color} stopOpacity="0.95" />
              <stop offset="100%" stopColor={info.color} stopOpacity="1" />
            </linearGradient>
          </defs>
          <path
            d={pathD}
            fill="none"
            stroke={info.color}
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={isFlatline ? 0.38 : 0.22}
          />
          {!isFlatline && (
            <path
              d={pathD}
              fill="none"
              stroke={`url(#hb-grad-${uid})`}
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="36 116"
              className="animate-heartbeat-trace"
              style={animStyle}
            />
          )}
          <circle
            cx={dims.width - 2}
            cy={dims.height * 0.56}
            r={pulseFlash ? 2.7 : 2}
            fill={info.color}
            opacity={isFlatline ? 0.45 : 1}
            className={!isFlatline ? 'animate-heartbeat-beacon' : undefined}
            style={animStyle}
          />
        </svg>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums whitespace-nowrap">
          {label && <span className="text-[var(--text-muted)]">{label}</span>}
          <span className="text-[var(--text-primary)] font-medium">
            {isFlatline ? '—' : formatHeartbeatLatency(latencyMs)}
          </span>
          <span className="text-[var(--text-muted)]" aria-hidden="true">
            ·
          </span>
          <span className={info.textClass}>{info.label}</span>
        </span>
      </>
    );

    if (onPing) {
      return (
        <button
          type="button"
          onClick={handleManualPing}
          disabled={pinging}
          title={
            isFlatline
              ? 'Gateway unreachable — click to ping again'
              : `Live gateway heartbeat (${formatHeartbeatLatency(latencyMs)} · ${info.bpm} bpm) — click to ping now`
          }
          className={`inline-flex items-center gap-2 text-left transition-opacity hover:opacity-85 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0 ${className}`}
        >
          {inner}
          <RefreshCw
            className={`w-3 h-3 text-[var(--text-muted)] ${pinging ? 'animate-spin' : ''}`}
          />
        </button>
      );
    }

    return (
      <div
        className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${className}`}
        title={
          isFlatline
            ? `${info.label} — no live latency signal`
            : `Live latency: ${formatHeartbeatLatency(latencyMs)} (${info.label})`
        }
      >
        {inner}
      </div>
    );
  }

  // ── PANEL VARIANT (Telemetry Strip in Overview & Node Inspector) ──
  const avgMs =
    validSamples.length > 0
      ? validSamples.reduce((s, v) => s + v, 0) / validSamples.length
      : latencyMs;
  const jitterMs = computeJitter(validSamples);

  return (
    <div
      className={`rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 space-y-2 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-medium text-[var(--text-secondary)] truncate">
            {label || 'Live Latency Heartbeat'}
          </span>
          <span className="text-[var(--text-muted)]" aria-hidden="true">
            ·
          </span>
          <span className={`font-mono font-medium tabular-nums ${info.textClass}`}>
            {info.label}
          </span>
          {!isFlatline && (
            <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
              ({info.bpm} bpm)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums shrink-0">
          <span className="text-[var(--text-primary)] font-semibold">
            {isFlatline ? '—' : formatHeartbeatLatency(latencyMs)}
          </span>
          {avgMs !== null && !isFlatline && validSamples.length >= 2 && (
            <span className="text-[var(--text-muted)]">
              avg {formatHeartbeatLatency(avgMs)}
            </span>
          )}
          {jitterMs !== null && !isFlatline && (
            <span className="text-[var(--text-muted)]">±{jitterMs}ms</span>
          )}
          {onPing && (
            <button
              type="button"
              onClick={handleManualPing}
              disabled={pinging}
              title="Ping gateway now"
              className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${pinging ? 'animate-spin' : ''}`} />
              <span>Ping</span>
            </button>
          )}
        </div>
      </div>

      {/* Oscilloscope ECG Trace */}
      <div className="relative h-[34px] w-full overflow-hidden">
        <svg
          width="100%"
          height={dims.height}
          viewBox={`0 0 ${dims.width} ${dims.height}`}
          preserveAspectRatio="none"
          className="block w-full h-full"
          aria-label={
            isFlatline
              ? `${label || 'Latency heartbeat'}: ${info.label}`
              : `${label || 'Latency heartbeat'}: ${formatHeartbeatLatency(latencyMs)} (${info.label})`
          }
        >
          <defs>
            <linearGradient id={`hb-panel-grad-${uid}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={info.color} stopOpacity="0.12" />
              <stop offset="65%" stopColor={info.color} stopOpacity="0.92" />
              <stop offset="100%" stopColor={info.color} stopOpacity="1" />
            </linearGradient>
          </defs>

          {/* Subtle instrument baseline grid */}
          <line
            x1="0"
            y1={dims.height * 0.56}
            x2={dims.width}
            y2={dims.height * 0.56}
            stroke="var(--border-subtle)"
            strokeWidth="0.75"
            strokeDasharray="2 4"
          />

          {/* Persistent trace ghost */}
          <path
            d={pathD}
            fill="none"
            stroke={info.color}
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            opacity={isFlatline ? 0.35 : 0.24}
          />

          {/* Active sweeping heartbeat */}
          {!isFlatline && (
            <path
              d={pathD}
              fill="none"
              stroke={`url(#hb-panel-grad-${uid})`}
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              strokeDasharray="88 340"
              className="animate-heartbeat-trace"
              style={animStyle}
            />
          )}
        </svg>
      </div>
    </div>
  );
};
