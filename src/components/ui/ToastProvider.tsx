import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastKind = 'success' | 'info' | 'error';

interface ToastItem {
  id: string;
  message: string;
  kind: ToastKind;
}

interface ToastContextValue {
  toast: (message: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => {},
});

type ToastListener = (message: string, kind: ToastKind) => void;
const listeners = new Set<ToastListener>();

/** Imperative helper so any panel or hook can fire a global toast. */
export function emitToast(message: string, kind: ToastKind = 'info') {
  if (!message.trim()) return;
  listeners.forEach((fn) => fn(message, kind));
}

export function useToast() {
  return useContext(ToastContext);
}

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((message: string, kind: ToastKind = 'info') => {
    const clean = message.trim();
    if (!clean) return;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setItems((prev) => [...prev.slice(-3), { id, message: clean, kind }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  useEffect(() => {
    listeners.add(toast);
    return () => {
      listeners.delete(toast);
    };
  }, [toast]);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-2 sm:px-0"
      >
        <AnimatePresence initial={false}>
          {items.map((item) => {
            const Icon =
              item.kind === 'success'
                ? CheckCircle2
                : item.kind === 'error'
                ? AlertCircle
                : Info;
            const accentCls =
              item.kind === 'success'
                ? 'border-emerald-500/45 text-emerald-300'
                : item.kind === 'error'
                ? 'border-red-500/45 text-red-300'
                : 'border-[var(--border-strong)] text-[var(--accent)]';
            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.97 }}
                transition={{ duration: 0.18 }}
                className={`pointer-events-auto flex items-start gap-2.5 px-3.5 py-2.5 rounded-[var(--radius-base)] border bg-[var(--bg-surface)]/95 backdrop-blur-md shadow-lg text-xs ${accentCls}`}
              >
                <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="flex-1 text-[var(--text-primary)] leading-snug break-words">
                  {item.message}
                </span>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer"
                  aria-label="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};
