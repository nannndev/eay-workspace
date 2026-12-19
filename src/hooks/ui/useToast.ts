import { createContext, useContext } from 'react';

export type ToastKind = 'success' | 'info' | 'error';


interface ToastContextValue {
  toast: (message: string, kind?: ToastKind) => void;
}

export const ToastContext = createContext<ToastContextValue>({
  toast: () => {},
});

export type ToastListener = (message: string, kind: ToastKind) => void;
export const listeners = new Set<ToastListener>();


/** Imperative helper so any panel or hook can fire a global toast. */
export function emitToast(message: string, kind: ToastKind = 'info') {
  if (!message.trim()) return;
  listeners.forEach((fn) => fn(message, kind));
}

export function useToast() {
  return useContext(ToastContext);
}
