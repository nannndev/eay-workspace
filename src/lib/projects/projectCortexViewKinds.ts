import { CortexCustomMemory, CortexNodeKind } from './cortexModel';

export const EDITABLE_KINDS: Array<CortexCustomMemory['kind']> = [
  'decision',
  'convention',
  'fact',
  'constraint',
];

export const FILTER_KINDS: CortexNodeKind[] = [
  'decision',
  'convention',
  'fact',
  'constraint',
  'rule',
  'file',
  'task',
  'session',
];
