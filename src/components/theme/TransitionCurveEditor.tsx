import React, { useEffect, useRef, useState } from 'react';
import { Check, Play, RotateCcw, Sliders } from 'lucide-react';
import {
  AppearancePreferences,
  CubicBezierTuple,
  DEFAULT_APPEARANCE,
  ThemeTransitionCurvePreset,
  ThemeTransitionPattern,
  TRANSITION_CURVE_PRESETS,
} from '../../types/theme';
import {
  DEFAULT_TRANSITION_DURATION_MS,
  formatCubicBezier,
  MAX_TRANSITION_DURATION_MS,
  MIN_TRANSITION_DURATION_MS,
  parseCubicBezierInput,
  resolveTransitionBezierTuple,
  resolveTransitionEasing,
  sanitizeBezierTuple,
} from '../../lib/theme/themeTransition';

interface TransitionCurveEditorProps {
  appearance: AppearancePreferences;
  onUpdateAppearance: (
    patch: Partial<AppearancePreferences>,
    origin?: { x: number; y: number },
    triggerPattern?: boolean
  ) => void;
  onPreviewTransition: (
    pattern: ThemeTransitionPattern,
    origin?: { x: number; y: number },
    overrides?: Partial<
      Pick<
        AppearancePreferences,
        'transitionDurationMs' | 'transitionCurve' | 'customTransitionBezier'
      >
    >
  ) => void;
}

const DURATION_QUICK_MARKS: Array<{ label: string; ms: number }> = [
  { label: 'Fast', ms: 650 },
  { label: 'Balanced', ms: 1250 },
  { label: 'Unrushed', ms: 1700 },
  { label: 'Cinema', ms: 2200 },
];

// Graph coordinate mapping inside viewBox="0 0 140 190"
// X spans [20..120] for [0..1]; Y puts 0 at y=140 and 1 at y=60 (leaves room for overshoot [-0.6..1.6])
const GRAPH_X0 = 20;
const GRAPH_W = 100;
const GRAPH_Y0 = 140;
const GRAPH_H = 80;

function toSvgX(x: number): number {
  return GRAPH_X0 + x * GRAPH_W;
}

function toSvgY(y: number): number {
  return GRAPH_Y0 - y * GRAPH_H;
}

export const TransitionCurveEditor: React.FC<TransitionCurveEditorProps> = ({
  appearance,
  onUpdateAppearance,
  onPreviewTransition,
}) => {
  const durationMs = appearance.transitionDurationMs ?? DEFAULT_TRANSITION_DURATION_MS;
  const activeCurve = appearance.transitionCurve ?? DEFAULT_APPEARANCE.transitionCurve;
  const activeTuple = resolveTransitionBezierTuple(
    activeCurve,
    appearance.customTransitionBezier
  );
  const activeEasingCss = resolveTransitionEasing(
    activeCurve,
    appearance.customTransitionBezier
  );

  const [bezierText, setBezierText] = useState<string>(activeEasingCss);
  const [bezierInputError, setBezierInputError] = useState<boolean>(false);
  const [draggingHandle, setDraggingHandle] = useState<'p1' | 'p2' | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    setBezierText(formatCubicBezier(activeTuple));
    setBezierInputError(false);
  }, [activeTuple[0], activeTuple[1], activeTuple[2], activeTuple[3], activeCurve]);

  const triggerPreview = (
    origin: { x: number; y: number } | undefined,
    overrides: Partial<
      Pick<
        AppearancePreferences,
        'transitionDurationMs' | 'transitionCurve' | 'customTransitionBezier'
      >
    >
  ) => {
    if (appearance.themeTransition === 'none') return;
    onPreviewTransition(appearance.themeTransition, origin, overrides);
  };

  const handleSelectCurve = (
    presetId: ThemeTransitionCurvePreset,
    presetBezier: CubicBezierTuple,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    const patch: Partial<AppearancePreferences> =
      presetId === 'custom'
        ? {
            transitionCurve: 'custom',
            customTransitionBezier:
              appearance.customTransitionBezier || [...presetBezier],
          }
        : { transitionCurve: presetId };

    onUpdateAppearance(patch);
    triggerPreview(
      { x: e.clientX, y: e.clientY },
      {
        transitionCurve: presetId,
        ...(patch.customTransitionBezier
          ? { customTransitionBezier: patch.customTransitionBezier }
          : {}),
      }
    );
  };

  const updateCustomPoint = (index: 0 | 1 | 2 | 3, value: number) => {
    const base = [...activeTuple] as CubicBezierTuple;
    base[index] = value;
    const nextTuple = sanitizeBezierTuple(base);
    onUpdateAppearance({
      transitionCurve: 'custom',
      customTransitionBezier: nextTuple,
    });
  };

  const handleBezierTextChange = (raw: string) => {
    setBezierText(raw);
    const parsed = parseCubicBezierInput(raw);
    if (parsed) {
      setBezierInputError(false);
      onUpdateAppearance({
        transitionCurve: 'custom',
        customTransitionBezier: parsed,
      });
    } else {
      setBezierInputError(true);
    }
  };

  const updateHandleFromPointer = (clientX: number, clientY: number, handle: 'p1' | 'p2') => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const svgX = ((clientX - rect.left) / rect.width) * 140;
    const svgY = ((clientY - rect.top) / rect.height) * 190;
    const normX = (svgX - GRAPH_X0) / GRAPH_W;
    const normY = (GRAPH_Y0 - svgY) / GRAPH_H;

    const next = [...activeTuple] as CubicBezierTuple;
    if (handle === 'p1') {
      next[0] = normX;
      next[1] = normY;
    } else {
      next[2] = normX;
      next[3] = normY;
    }
    onUpdateAppearance({
      transitionCurve: 'custom',
      customTransitionBezier: sanitizeBezierTuple(next),
    });
  };

  useEffect(() => {
    if (!draggingHandle) return;
    const onMove = (e: PointerEvent) => {
      updateHandleFromPointer(e.clientX, e.clientY, draggingHandle);
    };
    const onUp = () => setDraggingHandle(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingHandle, activeTuple]);

  const effectiveDuration =
    appearance.motionPreset === 'snappy'
      ? Math.max(320, Math.round(durationMs * 0.78))
      : durationMs;

  const p1x = toSvgX(activeTuple[0]);
  const p1y = toSvgY(activeTuple[1]);
  const p2x = toSvgX(activeTuple[2]);
  const p2y = toSvgY(activeTuple[3]);

  return (
    <div className="pt-3 space-y-4">
      {/* Duration / Pacing Slider */}
      <div className="p-3.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Transition Speed & Duration
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Slow down transitions for unhurried reveals or tighten for snappy feedback.
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
            <span className="font-semibold text-[var(--accent)]">
              {durationMs}ms
            </span>
            <span className="text-[var(--text-muted)]">
              · {(durationMs / 1000).toFixed(2)}s
              {appearance.motionPreset === 'snappy' ? ` (${effectiveDuration}ms snappy)` : ''}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[10px] font-mono tabular-nums text-[var(--text-muted)] shrink-0">
            {MIN_TRANSITION_DURATION_MS}ms
          </span>
          <input
            type="range"
            aria-label="Transition Duration Milliseconds"
            min={MIN_TRANSITION_DURATION_MS}
            max={MAX_TRANSITION_DURATION_MS}
            step={50}
            value={durationMs}
            onChange={(e) =>
              onUpdateAppearance({ transitionDurationMs: Number(e.target.value) })
            }
            className="snapshot-range-slider flex-1 bg-[var(--border-strong)] cursor-pointer"
          />
          <span className="text-[10px] font-mono tabular-nums text-[var(--text-muted)] shrink-0">
            {MAX_TRANSITION_DURATION_MS}ms
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {DURATION_QUICK_MARKS.map((mark) => {
              const selected = durationMs === mark.ms;
              return (
                <button
                  key={mark.ms}
                  type="button"
                  onClick={(e) => {
                    onUpdateAppearance({ transitionDurationMs: mark.ms });
                    triggerPreview(
                      { x: e.clientX, y: e.clientY },
                      { transitionDurationMs: mark.ms }
                    );
                  }}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border transition-colors tabular-nums ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {mark.label} · {mark.ms}ms
                </button>
              );
            })}
          </div>
          {durationMs !== DEFAULT_TRANSITION_DURATION_MS && (
            <button
              type="button"
              onClick={() =>
                onUpdateAppearance({ transitionDurationMs: DEFAULT_TRANSITION_DURATION_MS })
              }
              className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Easing Curve Presets & Custom Bezier Graph */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Easing Curve Preference
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Pick a motion feel curve or tune your own <code className="font-mono">cubic-bezier()</code>.
            </div>
          </div>
          <code className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-code)] text-[var(--accent)]">
            {activeEasingCss}
          </code>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {TRANSITION_CURVE_PRESETS.map((preset) => {
            const active = activeCurve === preset.id;
            const b =
              preset.id === 'custom'
                ? sanitizeBezierTuple(appearance.customTransitionBezier)
                : preset.bezier;
            // Mini 28x28 SVG curve preview: plot [0..1] in [4..24]
            const mx1 = 4 + b[0] * 20;
            const my1 = 24 - b[1] * 18;
            const mx2 = 4 + b[2] * 20;
            const my2 = 24 - b[3] * 18;

            return (
              <button
                key={preset.id}
                type="button"
                onClick={(e) => handleSelectCurve(preset.id, preset.bezier, e)}
                className={`text-left p-2.5 rounded-[var(--radius-sm)] border transition-colors flex items-center gap-2.5 ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                }`}
              >
                <svg
                  width="28"
                  height="28"
                  viewBox="0 0 28 28"
                  aria-hidden="true"
                  className="shrink-0 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <line
                    x1="4"
                    y1="24"
                    x2="24"
                    y2="4"
                    stroke="var(--border-strong)"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                  <path
                    d={`M 4 24 C ${mx1} ${my1}, ${mx2} ${my2}, 24 6`}
                    fill="none"
                    stroke={active ? 'var(--accent)' : 'var(--text-secondary)'}
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                </svg>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between gap-1">
                    <span className="truncate">{preset.label}</span>
                    {active && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                  </div>
                  <div className="text-[10.5px] text-[var(--text-muted)] truncate mt-0.5">
                    {preset.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Interactive Cubic-Bezier Curve Studio */}
        <div className="p-3.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          <div className="flex flex-col md:flex-row gap-4 items-stretch">
            {/* Draggable SVG Curve Graph */}
            <div className="flex flex-col items-center gap-2 shrink-0">
              <svg
                ref={svgRef}
                width="154"
                height="208"
                viewBox="0 0 140 190"
                role="img"
                aria-label={`Cubic bezier curve graph for ${activeEasingCss}`}
                className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] select-none touch-none"
              >
                {/* Bounding unit square (0..1 x 0..1) */}
                <rect
                  x={GRAPH_X0}
                  y={toSvgY(1)}
                  width={GRAPH_W}
                  height={GRAPH_H}
                  fill="none"
                  stroke="var(--border-subtle)"
                  strokeWidth="1"
                />
                {/* Diagonal linear baseline */}
                <line
                  x1={toSvgX(0)}
                  y1={toSvgY(0)}
                  x2={toSvgX(1)}
                  y2={toSvgY(1)}
                  stroke="var(--border-strong)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                {/* Control handle arms */}
                <line
                  x1={toSvgX(0)}
                  y1={toSvgY(0)}
                  x2={p1x}
                  y2={p1y}
                  stroke="var(--accent-secondary, var(--accent))"
                  strokeWidth="1.25"
                  strokeOpacity="0.7"
                />
                <line
                  x1={toSvgX(1)}
                  y1={toSvgY(1)}
                  x2={p2x}
                  y2={p2y}
                  stroke="var(--accent-tertiary, var(--accent))"
                  strokeWidth="1.25"
                  strokeOpacity="0.7"
                />
                {/* Bezier curve path */}
                <path
                  d={`M ${toSvgX(0)} ${toSvgY(0)} C ${p1x} ${p1y}, ${p2x} ${p2y}, ${toSvgX(1)} ${toSvgY(1)}`}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                {/* Start / End anchors */}
                <circle
                  cx={toSvgX(0)}
                  cy={toSvgY(0)}
                  r="3.2"
                  fill="var(--text-secondary)"
                />
                <circle
                  cx={toSvgX(1)}
                  cy={toSvgY(1)}
                  r="3.2"
                  fill="var(--text-secondary)"
                />
                {/* Interactive P1 handle */}
                <circle
                  cx={p1x}
                  cy={p1y}
                  r="6"
                  fill="var(--accent)"
                  stroke="var(--bg-canvas)"
                  strokeWidth="2"
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setDraggingHandle('p1');
                  }}
                />
                {/* Interactive P2 handle */}
                <circle
                  cx={p2x}
                  cy={p2y}
                  r="6"
                  fill="var(--accent-secondary, var(--accent))"
                  stroke="var(--bg-canvas)"
                  strokeWidth="2"
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setDraggingHandle('p2');
                  }}
                />
              </svg>
              <span className="text-[10px] text-[var(--text-muted)]">
                Drag handles P1 / P2 to shape curve
              </span>
            </div>

            {/* Control Sliders & CSS String Input */}
            <div className="flex-1 flex flex-col justify-between gap-3 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <Sliders className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>
                    {activeCurve === 'custom'
                      ? 'Custom Control Points'
                      : 'Fine-Tune Curve Points'}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={appearance.themeTransition === 'none'}
                  onClick={(e) => triggerPreview({ x: e.clientX, y: e.clientY }, {})}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40"
                >
                  <Play className="w-3 h-3" />
                  <span>Test Curve</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
                {(
                  [
                    { label: 'P1 · X1 (Launch time)', idx: 0, min: 0, max: 1 },
                    { label: 'P1 · Y1 (Launch slope)', idx: 1, min: -0.5, max: 1.5 },
                    { label: 'P2 · X2 (Settle time)', idx: 2, min: 0, max: 1 },
                    { label: 'P2 · Y2 (Settle overshoot)', idx: 3, min: -0.5, max: 1.5 },
                  ] as const
                ).map((axis) => (
                  <label key={axis.idx} className="space-y-1 block">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--text-secondary)]">{axis.label}</span>
                      <span className="font-mono tabular-nums text-[var(--text-primary)]">
                        {activeTuple[axis.idx].toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label={axis.label}
                      min={axis.min}
                      max={axis.max}
                      step={0.01}
                      value={activeTuple[axis.idx]}
                      onChange={(e) =>
                        updateCustomPoint(axis.idx, Number(e.target.value))
                      }
                      className="snapshot-range-slider w-full bg-[var(--border-strong)] cursor-pointer"
                    />
                  </label>
                ))}
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="custom-cubic-bezier-input"
                    className="text-[11px] font-medium text-[var(--text-secondary)]"
                  >
                    CSS <code className="font-mono">cubic-bezier()</code> value
                  </label>
                  {bezierInputError && (
                    <span className="text-[10.5px] text-[var(--status-err)]">
                      Enter 4 numbers, e.g. cubic-bezier(0.32, 0.72, 0.18, 1)
                    </span>
                  )}
                </div>
                <input
                  id="custom-cubic-bezier-input"
                  type="text"
                  value={bezierText}
                  onChange={(e) => handleBezierTextChange(e.target.value)}
                  placeholder="cubic-bezier(0.32, 0.72, 0.18, 1)"
                  className={`w-full px-3 py-1.5 text-xs font-mono tabular-nums rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border text-[var(--text-primary)] outline-none transition-colors ${
                    bezierInputError
                      ? 'border-[var(--status-err)]'
                      : 'border-[var(--border-subtle)] focus:border-[var(--accent)]'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
