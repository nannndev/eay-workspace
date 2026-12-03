import React from 'react';
import { Dices, Lock, Sparkles, Unlock } from 'lucide-react';
import type { ThemeFx } from '../../types/theme';
import {
  FX_BORDER_STYLES,
  FX_FOCUS_RINGS,
  FX_GRADIENTS,
  FX_ICON_STROKES,
  FX_ICON_STYLES,
  FX_PATTERNS,
  FX_SCROLLBARS,
  FX_SHADOWS,
} from '../../lib/theme/themeFx';
import type { RandomizeLocks } from '../../lib/theme/themeRandom';

interface ThemeFxSectionProps {
  fx: ThemeFx;
  onChange: (patch: Partial<ThemeFx>) => void;
  onReset: () => void;
  locks: RandomizeLocks;
  onToggleLock: (key: keyof RandomizeLocks) => void;
  onRandomize: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

const label = (v: string | number) => String(v).replace(/-/g, ' ');

function Chips<T extends string | number>({
  name,
  options,
  value,
  onPick,
}: {
  name: string;
  options: readonly T[];
  value: T | undefined;
  onPick: (v: T) => void;
}) {
  return (
    <div>
      <div className="text-[11px] font-medium text-[var(--text-secondary)] mb-1.5">{name}</div>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={name}>
        {options.map((o) => {
          const active = value === o;
          return (
            <button
              key={String(o)}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onPick(o)}
              className={`px-2.5 py-1 text-[11.5px] capitalize rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              {label(o)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Slider({ name, value, min, max, unit, onChange }: { name: string; value: number; min: number; max: number; unit: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <div className="flex justify-between text-[11px] font-medium text-[var(--text-secondary)] mb-1.5">
        <span>{name}</span>
        <span className="font-mono text-[var(--text-muted)]">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        aria-label={name}
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--accent)]"
      />
    </label>
  );
}

/** Builder controls for `theme.fx`, plus the randomizer and its locks. */
export const ThemeFxSection: React.FC<ThemeFxSectionProps> = ({ fx, onChange, onReset, locks, onToggleLock, onRandomize }) => (
  <section className="pt-5 border-t border-[var(--border-subtle)] space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
          <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Effects</span>
        </div>
        <div className="text-xs text-[var(--text-muted)]">Pattern, gradient, borders, depth and icons saved with this preset.</div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {(['palette', 'fx', 'fonts'] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={locks[k]}
            onClick={() => onToggleLock(k)}
            title={locks[k] ? `Unlock ${k}` : `Lock ${k} while randomizing`}
            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] capitalize rounded-[var(--radius-sm)] border cursor-pointer ${
              locks[k] ? 'border-[var(--accent)] text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
            }`}
          >
            {locks[k] ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            {k === 'fx' ? 'Effects' : k}
          </button>
        ))}
        <button
          type="button"
          onClick={onRandomize}
          disabled={locks.palette && locks.fx && locks.fonts}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
        >
          <Dices className="w-3.5 h-3.5" />
          Randomize
        </button>
        <button type="button" onClick={onReset} className="text-[11.5px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] px-1 cursor-pointer">
          Clear effects
        </button>
      </div>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Chips name="Pattern" options={FX_PATTERNS} value={fx.pattern} onPick={(pattern) => onChange({ pattern })} />
      <Chips name="Background gradient" options={FX_GRADIENTS} value={fx.gradient} onPick={(gradient) => onChange({ gradient })} />
      <Slider name="Pattern size" value={fx.patternSize ?? 22} min={8} max={96} unit="px" onChange={(patternSize) => onChange({ patternSize })} />
      <Slider name="Pattern opacity" value={fx.patternOpacity ?? 35} min={0} max={100} unit="%" onChange={(patternOpacity) => onChange({ patternOpacity })} />
      <Chips name="Pattern color" options={['border', 'accent'] as const} value={fx.patternColor as 'border' | 'accent' | undefined} onPick={(patternColor) => onChange({ patternColor })} />
      <Slider name="Gradient angle" value={fx.gradientAngle ?? 135} min={0} max={360} unit="°" onChange={(gradientAngle) => onChange({ gradientAngle })} />
      <Slider name="Gradient intensity" value={fx.gradientIntensity ?? 40} min={0} max={100} unit="%" onChange={(gradientIntensity) => onChange({ gradientIntensity })} />
      <Chips name="Border width" options={[0, 1, 2] as const} value={fx.borderWidth} onPick={(borderWidth) => onChange({ borderWidth })} />
      <Chips name="Border style" options={FX_BORDER_STYLES} value={fx.borderStyle} onPick={(borderStyle) => onChange({ borderStyle })} />
      <Chips name="Shadow" options={FX_SHADOWS} value={fx.shadow} onPick={(shadow) => onChange({ shadow })} />
      <Chips name="Icon color" options={FX_ICON_STYLES} value={fx.iconStyle} onPick={(iconStyle) => onChange({ iconStyle })} />
      <Chips name="Icon stroke" options={FX_ICON_STROKES} value={fx.iconStroke} onPick={(iconStroke) => onChange({ iconStroke })} />
      <Chips name="Scrollbar" options={FX_SCROLLBARS} value={fx.scrollbar} onPick={(scrollbar) => onChange({ scrollbar })} />
      <Chips name="Focus ring" options={FX_FOCUS_RINGS} value={fx.focusRing} onPick={(focusRing) => onChange({ focusRing })} />
      <Chips name="Selection & caret" options={['accent', 'border'] as const} value={fx.selection as 'accent' | 'border' | undefined} onPick={(c) => onChange({ selection: c, caret: c })} />
    </div>
  </section>
);
