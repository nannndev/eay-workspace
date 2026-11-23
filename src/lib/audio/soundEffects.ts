import { AgentSoundStyle } from '../../types/theme';

function createAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    return new AudioCtx();
  } catch {
    return null;
  }
}

function closeLater(ctx: AudioContext, delayMs: number): void {
  window.setTimeout(() => {
    void ctx.close().catch(() => {});
  }, delayMs);
}

/** Gentle two-tone Web Audio API chime when a new tool approval gate triggers. */
export function playApprovalChime(): void {
  try {
    const ctx = createAudioContext();
    if (!ctx) return;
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
    closeLater(ctx, 600);
  } catch {
    // Ignore audio context restrictions in headless/locked browsers
  }
}

/** Subtle tactile click for chat message / agent action cues. */
export function playAgentClick(): void {
  try {
    const ctx = createAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(360, now + 0.032);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
    closeLater(ctx, 180);
  } catch {
    // Ignore audio context restrictions in headless/locked browsers
  }
}

/** Subtle, soft harmonic ping when an agent response arrives in chat. */
export function playAgentPing(): void {
  try {
    const ctx = createAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(783.99, now); // G5
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
    closeLater(ctx, 350);
  } catch {
    // Ignore audio context restrictions in headless/locked browsers
  }
}

export function playAgentSound(style: AgentSoundStyle = 'ping'): void {
  if (style === 'click') {
    playAgentClick();
  } else {
    playAgentPing();
  }
}
