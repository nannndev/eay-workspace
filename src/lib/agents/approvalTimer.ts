import { GatewayApproval } from '../../types/gateway';

export function approvalExpiresAtMs(expiresAt?: number | null): number | null {
  if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt) || expiresAt <= 0) {
    return null;
  }
  return expiresAt < 1e12 ? expiresAt * 1000 : expiresAt;
}

export function approvalRemainingSeconds(
  app: GatewayApproval,
  nowMs = Date.now()
): number | null {
  const expMs = approvalExpiresAtMs(app.expires_at);
  if (expMs === null) return null;
  return Math.max(0, Math.ceil((expMs - nowMs) / 1000));
}

export function isApprovalActive(app: GatewayApproval, nowMs = Date.now()): boolean {
  const expMs = approvalExpiresAtMs(app.expires_at);
  if (expMs === null) return true;
  return expMs > nowMs;
}

/** Gentle two-tone Web Audio API chime when a new tool approval gate triggers. */
export function playApprovalChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playNote = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.08, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    playNote(587.33, 0, 0.14); // D5
    playNote(880, 0.12, 0.22); // A5
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore audio context restrictions in headless/locked browsers
  }
}
