import { AgentSoundStyle, WhipSoundEffect } from '../../types/theme';

let sharedAudioCtx: AudioContext | null = null;
let idleSuspendTimer: number | null = null;

/**
 * Reuses a single AudioContext across all sound effects instead of spawning a new one per sound.
 * Creating/closing a new AudioContext on every whip crack leaks OS audio threads in macOS WKWebView.
 */
function createAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function closeLater(ctx: AudioContext, delayMs: number): void {
  if (idleSuspendTimer !== null) {
    window.clearTimeout(idleSuspendTimer);
  }
  const suspendAfter = Math.max(delayMs + 4000, 8000);
  idleSuspendTimer = window.setTimeout(() => {
    idleSuspendTimer = null;
    if (ctx.state === 'running') {
      void ctx.suspend().catch(() => {});
    }
  }, suspendAfter);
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

/**
 * Synthesizes playful, lightweight Web Audio impact sound effects for the
 * Stickman whip animation without requiring external audio assets.
 */
export function playWhipImpactSound(effect: WhipSoundEffect = 'crack'): void {
  if (effect === 'none') return;
  try {
    const ctx = createAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (effect === 'crack') {
      // Short swish followed by crisp high-frequency bullwhip snap
      const noise = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.11), ctx.sampleRate);
      const ch = buffer.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(3400, now + 0.032);
      filter.Q.setValueAtTime(1.8, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.022);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.1);
      closeLater(ctx, 220);
      return;
    }

    if (effect === 'whoosh') {
      const noise = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.17), ctx.sampleRate);
      const ch = buffer.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(2100, now + 0.07);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.16);
      filter.Q.setValueAtTime(2.6, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.085, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.165);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.17);
      closeLater(ctx, 280);
      return;
    }

    if (effect === 'thwack') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(88, now + 0.075);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
      closeLater(ctx, 220);
      return;
    }

    if (effect === 'boing') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(560, now + 0.07);
      osc.frequency.exponentialRampToValueAtTime(290, now + 0.13);
      osc.frequency.exponentialRampToValueAtTime(450, now + 0.19);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.085, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
      closeLater(ctx, 340);
      return;
    }

    if (effect === 'laser') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1480, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.11);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.115);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
      closeLater(ctx, 240);
    }
  } catch {
    // Ignore audio context restrictions in headless/locked browsers
  }
}
