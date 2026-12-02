import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import {
  DEFAULT_TOAST_PREFERENCES,
  InterfaceMode,
  ToastAnimationStyle,
  ToastPosition,
  ToastPreferences,
} from '../../types/theme';

export type ToastKind = 'success' | 'info' | 'error';

interface ToastItem {
  id: string;
  message: string;
  kind: ToastKind;
  durationMs: number;
}

interface ToastContextValue {
  toast: (message: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => {},
});

type ToastListener = (message: string, kind: ToastKind) => void;
const listeners = new Set<ToastListener>();

const ERROR_BONUS_MS = 1200;
const MAX_VISIBLE_TOASTS = 3;

/** Imperative helper so any panel or hook can fire a global toast. */
export function emitToast(message: string, kind: ToastKind = 'info') {
  if (!message.trim()) return;
  listeners.forEach((fn) => fn(message, kind));
}

export function useToast() {
  return useContext(ToastContext);
}

const POSITION_CLASSES: Record<ToastPosition, string> = {
  'top-left': 'top-3.5 left-4 items-start',
  'top-center': 'top-3.5 left-1/2 -translate-x-1/2 items-center',
  'top-right': 'top-3.5 right-4 items-end',
  'bottom-left': 'bottom-4 left-4 items-start',
  'bottom-center': 'bottom-4 left-1/2 -translate-x-1/2 items-center',
  'bottom-right': 'bottom-4 right-4 items-end',
};

function getMotionSpec(animation: ToastAnimationStyle, isTop: boolean) {
  const slideOffset = isTop ? -28 : 28;
  const exitOffset = isTop ? -18 : 18;

  if (animation === 'spring-drop') {
    return {
      initial: { opacity: 0, y: slideOffset, scale: 0.94 },
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 0, y: exitOffset, scale: 0.95 },
      transition: { type: 'spring' as const, stiffness: 420, damping: 28, mass: 0.8 },
    };
  }

  if (animation === 'scale-fade') {
    return {
      initial: { opacity: 0, scale: 0.94 },
      animate: { opacity: 1, scale: 1 },
      exit: { opacity: 0, scale: 0.95 },
      transition: { duration: 0.2, ease: 'easeOut' as const },
    };
  }

  // Default: crisp slide-in, ease-out from edge
  return {
    initial: { opacity: 0, y: slideOffset },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: exitOffset },
    transition: { duration: 0.26, ease: [0.16, 1, 0.3, 1] as const },
  };
}

interface ToastCardProps {
  item: ToastItem;
  prefs: ToastPreferences;
  isTop: boolean;
  isAscii: boolean;
  onDismiss: (id: string) => void;
}

const ToastCard = React.forwardRef<HTMLDivElement, ToastCardProps>(
  ({ item, prefs, isTop, isAscii, onDismiss }, ref) => {
    const [paused, setPaused] = useState(false);
    const [progress, setProgress] = useState(1);
    const remainingRef = useRef(item.durationMs);
    const startedAtRef = useRef<number | null>(null);
    const timerRef = useRef<number | null>(null);

    useEffect(() => {
      remainingRef.current = item.durationMs;
      setProgress(1);
    }, [item.id, item.durationMs]);

    useEffect(() => {
      if (paused) {
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        if (startedAtRef.current !== null) {
          const elapsed = Date.now() - startedAtRef.current;
          remainingRef.current = Math.max(200, remainingRef.current - elapsed);
          setProgress(Math.max(0, remainingRef.current / item.durationMs));
          startedAtRef.current = null;
        }
        return;
      }

      startedAtRef.current = Date.now();
      timerRef.current = window.setTimeout(() => {
        onDismiss(item.id);
      }, remainingRef.current);

      return () => {
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
          timerRef.current = null;
        }
      };
    }, [paused, item.id, item.durationMs, onDismiss]);

    const Icon =
      item.kind === 'success'
        ? CheckCircle2
        : item.kind === 'error'
        ? AlertCircle
        : Info;

    const toneColor =
      item.kind === 'success'
        ? 'var(--status-ok)'
        : item.kind === 'error'
        ? 'var(--status-err)'
        : 'var(--accent)';

    const motionSpec = getMotionSpec(prefs.animation, isTop);
    const effectiveBlur =
      prefs.surface === 'solid'
        ? 0
        : prefs.surface === 'minimal'
        ? Math.min(prefs.blurPx, 8)
        : prefs.blurPx;

    const surfaceStyle: React.CSSProperties =
      prefs.surface === 'glass'
        ? {
            backgroundColor:
              'color-mix(in srgb, var(--bg-popover, var(--bg-surface)) 74%, transparent)',
            backdropFilter: effectiveBlur > 0 ? `blur(${effectiveBlur}px) saturate(145%)` : undefined,
            WebkitBackdropFilter:
              effectiveBlur > 0 ? `blur(${effectiveBlur}px) saturate(145%)` : undefined,
            boxShadow:
              '0 14px 36px -10px rgba(0,0,0,0.42), inset 0 1px 0 rgba(255,255,255,0.14)',
            willChange: 'transform, opacity',
          }
        : prefs.surface === 'minimal'
        ? {
            backgroundColor:
              'color-mix(in srgb, var(--bg-surface) 88%, transparent)',
            backdropFilter: effectiveBlur > 0 ? `blur(${effectiveBlur}px)` : undefined,
            WebkitBackdropFilter: effectiveBlur > 0 ? `blur(${effectiveBlur}px)` : undefined,
            boxShadow: '0 8px 24px -8px rgba(0,0,0,0.34)',
            willChange: 'transform, opacity',
          }
        : {
            backgroundColor: 'var(--bg-popover, var(--bg-elevated))',
            boxShadow: '0 14px 34px -10px rgba(0,0,0,0.42)',
            willChange: 'transform, opacity',
          };

    const paddingCls = prefs.surface === 'minimal' ? 'px-3 py-2 gap-2' : 'px-3.5 py-2.5 gap-2.5';

    return (
      <motion.div
        ref={ref}
        layout="position"
        role={item.kind === 'error' ? 'alert' : 'status'}
        data-toast-surface={prefs.surface}
        data-toast-animation={prefs.animation}
        initial={motionSpec.initial}
        animate={motionSpec.animate}
        exit={motionSpec.exit}
        transition={motionSpec.transition}
        style={surfaceStyle}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        className="pointer-events-auto relative w-full overflow-hidden rounded-[var(--radius-base)] border border-[var(--border-strong)] text-[var(--text-primary)]"
      >
        <div className={`flex items-center ${paddingCls}`}>
          {isAscii ? (
            <span
              className="font-mono text-[11px] font-bold shrink-0"
              style={{ color: toneColor }}
            >
              {item.kind === 'success' ? '[OK]' : item.kind === 'error' ? '[ERR]' : '[INF]'}
            </span>
          ) : prefs.surface === 'minimal' ? (
            <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: toneColor }} />
          ) : (
            <span
              className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: `color-mix(in srgb, ${toneColor} 16%, transparent)`,
                color: toneColor,
              }}
            >
              <Icon className="w-3.5 h-3.5" />
            </span>
          )}

          <span className="flex-1 min-w-0 text-xs font-medium leading-snug text-[var(--text-primary)] break-words">
            {item.message}
          </span>

          <button
            type="button"
            onClick={() => onDismiss(item.id)}
            className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0 cursor-pointer font-mono text-[11px]"
            aria-label="Dismiss notification"
          >
            {isAscii ? '[x]' : <X className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Subtle lifetime progress hairline */}
        {prefs.showProgressBar && (
          <div className="h-[2px] w-full bg-transparent overflow-hidden">
            <motion.div
              key={`${item.id}-${paused ? 'paused' : 'running'}`}
              initial={{ scaleX: progress }}
              animate={{ scaleX: paused ? progress : 0 }}
              transition={
                paused
                  ? { duration: 0 }
                  : { duration: remainingRef.current / 1000, ease: 'linear' }
              }
              style={{
                transformOrigin: 'left center',
                backgroundColor: toneColor,
                opacity: 0.72,
              }}
              className="h-full w-full"
            />
          </div>
        )}
      </motion.div>
    );
  }
);
ToastCard.displayName = 'ToastCard';

interface ToastProviderProps {
  children: React.ReactNode;
  preferences?: ToastPreferences;
  interfaceMode?: InterfaceMode;
}

export const ToastProvider: React.FC<ToastProviderProps> = ({
  children,
  preferences,
  interfaceMode,
}) => {
  const isAscii = interfaceMode === 'ascii';
  const prefs: ToastPreferences = {
    ...DEFAULT_TOAST_PREFERENCES,
    ...(preferences || {}),
  };
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((message: string, kind: ToastKind = 'info') => {
    const clean = message.trim();
    if (!clean) return;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const baseMs = prefsRef.current.durationMs || DEFAULT_TOAST_PREFERENCES.durationMs;
    const durationMs = kind === 'error' ? baseMs + ERROR_BONUS_MS : baseMs;

    setItems((prev) => {
      const deduped = prev.filter((t) => !(t.message === clean && t.kind === kind));
      return [{ id, message: clean, kind, durationMs }, ...deduped].slice(0, MAX_VISIBLE_TOASTS);
    });
  }, []);

  useEffect(() => {
    listeners.add(toast);
    return () => {
      listeners.delete(toast);
    };
  }, [toast]);

  const isTop = prefs.position.startsWith('top-');
  const positionCls = POSITION_CLASSES[prefs.position] || POSITION_CLASSES['top-center'];

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        data-testid="toast-viewport"
        data-toast-position={prefs.position}
        className={`fixed ${positionCls} z-[90] flex ${
          isTop ? 'flex-col' : 'flex-col-reverse'
        } gap-2 w-[min(420px,calc(100vw-24px))] pointer-events-none`}
      >
        <AnimatePresence initial={false} mode="popLayout">
          {items.map((item) => (
            <ToastCard
              key={item.id}
              item={item}
              prefs={prefs}
              isTop={isTop}
              isAscii={isAscii}
              onDismiss={dismiss}
            />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};
