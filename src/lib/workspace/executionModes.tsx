import React from 'react';
import {
  Code2,
  Compass,
  Hand,
  MessageSquare,
  MessageSquareOff,
  PenLine,
  ScrollText,
  Zap,
} from 'lucide-react';
import { ExecutionMode, WorkspaceMode } from '../../types/gateway';

export interface ExecutionModeMeta {
  value: ExecutionMode;
  label: string;
  short: string;
  triggerLabel: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const EXECUTION_MODE_OPTIONS: readonly ExecutionModeMeta[] = [
  {
    value: 'manual',
    label: 'Manual',
    short: 'Manual',
    triggerLabel: 'Manual',
    description: 'Ask for approval before every tool call',
    icon: Hand,
  },
  {
    value: 'ask_writes',
    label: 'Ask on Writes',
    short: 'Ask',
    triggerLabel: 'Ask on Writes',
    description: 'Auto-approve reads, confirm edits, deletes & shell',
    icon: Code2,
  },
  {
    value: 'read_only',
    label: 'Read-Only',
    short: 'Read-Only',
    triggerLabel: 'Read-Only',
    description: 'Explore files & git without modifying anything',
    icon: ScrollText,
  },
  {
    value: 'full_auto',
    label: 'Full Auto',
    short: 'Auto',
    triggerLabel: 'Auto',
    description: 'Run all workspace tools automatically',
    icon: Zap,
  },
  {
    value: 'no_tools',
    label: 'Chat Only',
    short: 'Chat Only',
    triggerLabel: 'Chat Only',
    description: 'Disable all workspace tools for pure chat',
    icon: MessageSquareOff,
  },
] as const;

export function getExecutionModeMeta(mode?: ExecutionMode): ExecutionModeMeta {
  return (
    EXECUTION_MODE_OPTIONS.find((m) => m.value === (mode || 'full_auto')) ||
    EXECUTION_MODE_OPTIONS[3]
  );
}

const CYCLE_ORDER: readonly ExecutionMode[] = [
  'manual',
  'ask_writes',
  'read_only',
  'full_auto',
];

export function getNextExecutionMode(current?: ExecutionMode): ExecutionMode {
  const idx = CYCLE_ORDER.indexOf(current || 'full_auto');
  if (idx === -1) return CYCLE_ORDER[0];
  return CYCLE_ORDER[(idx + 1) % CYCLE_ORDER.length];
}

export interface WorkspaceModeMeta {
  value: WorkspaceMode;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const WORKSPACE_MODE_OPTIONS: readonly WorkspaceModeMeta[] = [
  {
    value: 'vibe',
    label: 'Code',
    description: 'Build, refactor, debug, and run tools',
    icon: Code2,
  },
  {
    value: 'research',
    label: 'Research',
    description: 'Deep web search, synthesis, and citations',
    icon: Compass,
  },
  {
    value: 'writing',
    label: 'Writing',
    description: 'Draft, edit, and structure documents',
    icon: PenLine,
  },
  {
    value: 'general',
    label: 'Chat',
    description: 'General assistant conversation',
    icon: MessageSquare,
  },
] as const;
