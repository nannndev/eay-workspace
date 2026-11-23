import React from 'react';
import {
  Bot,
  Brain,
  CheckCircle2,
  Cpu,
  PauseCircle,
  ShieldAlert,
  Wrench,
  XCircle,
} from 'lucide-react';
import { NodeState } from '../../lib/agentTree/layout';

export const NodeGlyph: React.FC<{ state: NodeState; phase: string }> = ({ state, phase }) => {
  if (state === 'root') return <Cpu className="w-4 h-4 text-[var(--accent)] shrink-0" />;
  if (state === 'approval') return <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />;
  if (state === 'completed') return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />;
  if (state === 'failed' || state === 'cancelled') {
    return <XCircle className="w-4 h-4 text-red-400 shrink-0" />;
  }
  if (state === 'working') {
    if (phase === 'thinking') return <Brain className="w-4 h-4 text-[var(--accent)] shrink-0" />;
    if (phase === 'calling_tool') {
      return <Wrench className="w-4 h-4 text-[var(--accent)] shrink-0" />;
    }
    return <Bot className="w-4 h-4 text-[var(--accent)] shrink-0" />;
  }
  return <PauseCircle className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
};
