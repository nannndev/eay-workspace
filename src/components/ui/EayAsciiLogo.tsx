import React from 'react';

export const EAY_ASCII_LOGO_LINES = [
  ' _____      _     __   __',
  '| ____|    / \\    \\ \\ / /',
  '|  _|     / _ \\    \\ V / ',
  '| |___   / ___ \\    | |  ',
  '|_____| /_/   \\_\\   |_|  ',
] as const;

export const EAY_ASCII_LOGO = EAY_ASCII_LOGO_LINES.join('\n');

export const EAY_ASCII_LOGO_FRAMED = [
  '+---[ EAY WORKSPACE ]---+',
  '',
  ...EAY_ASCII_LOGO_LINES,
  '',
  '+-----------------------+',
].join('\n');

interface EayAsciiLogoProps {
  /** Compact inline banner without outer dashed border box */
  compact?: boolean;
  /** Optional status label shown under the ASCII art */
  statusText?: string;
  /** Visual state for the ASCII indicator */
  state?: 'loading' | 'ready' | 'idle';
  className?: string;
}

/**
 * Pure monospace, 0px-radius ASCII text version of the Eay Workspace logo.
 * Mirrors the 0ms pre-boot ASCII loader in index.html for seamless handoff.
 */
export const EayAsciiLogo: React.FC<EayAsciiLogoProps> = ({
  compact = false,
  statusText,
  state = 'idle',
  className = '',
}) => {
  return (
    <div
      data-eay-ascii-logo="true"
      className={`inline-flex flex-col items-center rounded-none font-mono select-none ${
        compact
          ? ''
          : 'border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-4'
      } ${className}`}
      style={{ borderRadius: 0 }}
    >
      <pre
        aria-label="EAY Workspace ASCII Logo"
        className="m-0 font-mono text-[11px] sm:text-[12px] leading-[1.18] tracking-normal text-[var(--accent)] whitespace-pre text-left rounded-none"
        style={{ borderRadius: 0 }}
      >
        {compact ? EAY_ASCII_LOGO : EAY_ASCII_LOGO_FRAMED}
      </pre>
      {statusText && (
        <div
          className="mt-3 pt-2.5 w-full border-t border-dashed border-[var(--border-subtle)] flex items-center justify-center gap-2 text-[11px] font-mono text-[var(--text-muted)] rounded-none"
          style={{ borderRadius: 0 }}
        >
          <span
            aria-hidden="true"
            className={`font-bold ${
              state === 'ready' ? 'text-[var(--accent)]' : 'text-[var(--accent)]'
            }`}
          >
            {state === 'ready' ? '[OK]' : state === 'loading' ? '[..]' : '[--]'}
          </span>
          <span className="text-[var(--text-secondary)]">{statusText}</span>
          {state === 'loading' && (
            <span
              aria-hidden="true"
              className="inline-block w-1.5 h-3 bg-[var(--accent)] animate-terminal-caret rounded-none"
              style={{ borderRadius: 0 }}
            />
          )}
        </div>
      )}
    </div>
  );
};
