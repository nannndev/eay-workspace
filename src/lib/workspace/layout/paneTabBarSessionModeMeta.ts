import type React from 'react';
import { Code2, Compass, MessageSquare, PenLine } from 'lucide-react';
import type { WorkspaceMode } from '../../../types/gateway';

export const SESSION_MODE_META: Record<
  WorkspaceMode,
  { icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; color: string }
> = {
  vibe: { icon: Code2, color: 'var(--icon-code)' },
  research: { icon: Compass, color: 'var(--icon-research)' },
  writing: { icon: PenLine, color: 'var(--icon-writing)' },
  general: { icon: MessageSquare, color: 'var(--icon-chat)' },
};
