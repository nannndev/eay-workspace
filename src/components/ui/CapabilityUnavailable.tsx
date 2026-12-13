import React from 'react';
import { ShieldAlert } from 'lucide-react';

/** Shared empty state when the gateway is online but a surface is explicitly unavailable. */
export const CapabilityUnavailable: React.FC<{
  title: string;
  detail?: string;
  className?: string;
}> = ({ title, detail, className = '' }) => (
  <div className={`px-4 py-8 text-center space-y-2 ${className}`.trim()}>
    <div className="w-9 h-9 mx-auto rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-center">
      <ShieldAlert className="w-4 h-4 text-amber-400" />
    </div>
    <p className="text-xs font-medium text-[var(--text-primary)] m-0">{title}</p>
    {detail ? (
      <p className="text-[11px] text-[var(--text-muted)] m-0 leading-relaxed max-w-sm mx-auto">{detail}</p>
    ) : null}
  </div>
);
