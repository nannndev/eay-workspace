import type { EyaGesture, EyaReaction } from '../workspace/eyaReactions';

export type EyaMood =
  | 'idle'
  | 'sleeping'
  | 'listening'
  | 'thinking'
  | 'approval'
  | 'happy'
  | 'error'
  | 'offline';

export const ASCII_FACES: Record<EyaMood, string> = {
  idle: '[^‿^]',
  sleeping: '[-‿-]z',
  listening: '[•_•]',
  thinking: '[◉_◉]',
  approval: '[!_!]',
  happy: '[^◡^]',
  error: '[>_<]',
  offline: '[-_-]',
};

export const ASCII_REACTION_FACES: Record<EyaReaction, string> = {
  nod: '[^_~]✓',
  wince: '[>﹏<]',
  celebrate: '[*◡*]',
  curious: '[o_o]?',
};

export const REACTION_CLASS: Record<EyaReaction, string> = {
  nod: 'eya-react-nod',
  wince: 'eya-react-wince',
  celebrate: 'eya-react-celebrate',
  curious: 'eya-react-curious',
};

export const ASCII_GESTURE_BADGES: Record<EyaGesture, string> = {
  idea: '(!)',
  cool: '[B-)]',
  love: '<3',
  music: '♪',
  spark: '✦',
  coffee: 'c[_]',
};

export function pickReactionQuip(
  mood: EyaMood,
  tapCount: number,
  projectName?: string
): string {
  if (mood === 'offline') {
    return tapCount % 2 === 0
      ? 'Zzz… wake up eay-gateway first!'
      : 'Gateway is napping. Configure it to wake me up.';
  }
  if (mood === 'sleeping') {
    return 'Yawn~ I’m awake! What are we building next?';
  }
  if (mood === 'approval') {
    return 'Waiting on your green light below!';
  }
  if (mood === 'thinking') {
    return 'Brewing tools & context for you…';
  }
  if (mood === 'error') {
    return 'Oof, hit a little snag—want me to retry?';
  }
  if (tapCount >= 4) {
    return 'Hehe okay okay, I am fully charged now!';
  }
  const quips = [
    projectName ? `Keeping a cozy eye on ${projectName}.` : 'Ready whenever you are!',
    'Headpat received! Want to switch themes or inspect providers?',
    'Grab a coffee—need a quick tour of your open tasks?',
    'Boop! Cozy mode on, standing by at your service.',
  ];
  return quips[(tapCount - 1) % quips.length];
}
