import type { CortexNodeKind } from './cortexModel';

export const CORTEX_KIND_META: Record<
  CortexNodeKind,
  { label: string; shortLabel: string; color: string; description: string }
> = {
  nucleus: {
    label: 'Project Core',
    shortLabel: 'Core',
    color: 'var(--accent)',
    description: 'Central project identity and active context nucleus',
  },
  decision: {
    label: 'Decision',
    shortLabel: 'Decision',
    color: '#a78bfa',
    description: 'Architectural choice or trade-off the agent must respect',
  },
  convention: {
    label: 'Convention',
    shortLabel: 'Convention',
    color: '#38bdf8',
    description: 'Coding standard, naming rule, or workflow pattern',
  },
  fact: {
    label: 'Fact & Context',
    shortLabel: 'Fact',
    color: '#34d399',
    description: 'Domain knowledge, API detail, or system behavior',
  },
  constraint: {
    label: 'Constraint',
    shortLabel: 'Constraint',
    color: '#fb7185',
    description: 'Hard boundary, security rule, or non-negotiable limit',
  },
  rule: {
    label: 'Instruction',
    shortLabel: 'Rule',
    color: '#f59e0b',
    description: 'Shared project instructions or .eay/rules.md directive',
  },
  file: {
    label: 'Active File',
    shortLabel: 'File',
    color: '#60a5fa',
    description: 'Modified or frequently referenced workspace file',
  },
  task: {
    label: 'Task',
    shortLabel: 'Task',
    color: '#c084fc',
    description: 'Active project ticket linked to workspace context',
  },
  session: {
    label: 'Session',
    shortLabel: 'Session',
    color: '#94a3b8',
    description: 'Recent episodic conversation memory',
  },
};
