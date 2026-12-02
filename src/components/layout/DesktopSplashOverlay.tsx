import React, { useEffect, useRef, useState } from 'react';
import { GatewayHealth } from '../../types/gateway';
import { EayLogo } from '../ui/EayLogo';
import { EayAsciiLogo } from '../ui/EayAsciiLogo';

interface DesktopSplashOverlayProps {
  health: GatewayHealth;
  isAscii?: boolean;
}

const MIN_DISPLAY_MS = 650;
const MAX_WAIT_MS = 2200;
const EXIT_DURATION_MS = 320;

/**
 * Seamless React splash screen that takes over from the 0ms HTML `#eay-boot-splash`,
 * showcases the animated EayLogo (or ASCII art logo in ASCII mode) while the local
 * eay-core gateway connects, and fades out smoothly once ready.
 */
export const DesktopSplashOverlay: React.FC<DesktopSplashOverlayProps> = ({
  health,
  isAscii = false,
}) => {
  const [phase, setPhase] = useState<'visible' | 'exiting' | 'gone'>('visible');
  const mountedAtRef = useRef<number>(Date.now());
  const exitingRef = useRef(false);

  // Remove the raw 0ms HTML splash immediately on mount so React takes over seamlessly
  useEffect(() => {
    const bootEl = document.getElementById('eay-boot-splash');
    if (bootEl) {
      bootEl.remove();
    }
  }, []);

  useEffect(() => {
    if (exitingRef.current) return;

    const beginExit = () => {
      if (exitingRef.current) return;
      exitingRef.current = true;
      setPhase('exiting');
      window.setTimeout(() => setPhase('gone'), EXIT_DURATION_MS);
    };

    const elapsed = Date.now() - mountedAtRef.current;

    // If gateway is already connected, finish after the minimum animation beat
    if (health.status === 'ok') {
      const remaining = Math.max(0, MIN_DISPLAY_MS - elapsed);
      const t = window.setTimeout(beginExit, remaining);
      return () => window.clearTimeout(t);
    }

    // Never block offline users indefinitely
    const maxRemaining = Math.max(0, MAX_WAIT_MS - elapsed);
    const fallbackTimer = window.setTimeout(beginExit, maxRemaining);
    return () => window.clearTimeout(fallbackTimer);
  }, [health.status]);

  if (phase === 'gone') return null;

  const isReady = health.status === 'ok';
  const statusMessage = isReady
    ? `Gateway connected${health.version ? ` · v${health.version}` : ''}`
    : 'Starting local eay-core gateway…';

  if (isAscii) {
    return (
      <div
        aria-label="EAY Workspace splash screen"
        data-ascii-splash="true"
        className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center select-none bg-[var(--bg-canvas)] font-mono rounded-none transition-opacity duration-200 ease-out ${
          phase === 'exiting' ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
        style={{ borderRadius: 0 }}
      >
        <EayAsciiLogo
          state={isReady ? 'ready' : 'loading'}
          statusText={statusMessage}
        />
      </div>
    );
  }

  return (
    <div
      aria-label="EAY Workspace splash screen"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-5 select-none bg-[var(--bg-canvas)] transition-all duration-300 ease-out ${
        phase === 'exiting'
          ? 'opacity-0 scale-[1.03] pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--accent) 12%, transparent), transparent 54%)',
      }}
    >
      <EayLogo
        size={78}
        state={isReady ? 'success' : 'loading'}
        accentRibs
        interactive={false}
      />

      <div className="text-center space-y-1.5">
        <div className="text-sm font-semibold tracking-[0.12em] uppercase text-[var(--text-primary)]">
          EAY Workspace
        </div>
        <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-[var(--text-muted)]">
          <span
            className={`w-1.5 h-1.5 rounded-full transition-colors ${
              isReady ? 'bg-emerald-400' : 'bg-[var(--accent)] animate-pulse'
            }`}
          />
          <span>{statusMessage}</span>
        </div>
      </div>
    </div>
  );
};
