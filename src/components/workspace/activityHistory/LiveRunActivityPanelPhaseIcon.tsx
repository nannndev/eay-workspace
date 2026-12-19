import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  HelpCircle,
  Loader2,
  ShieldAlert,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react';

export function PhaseIcon({ phase, spinning }: { phase: string; spinning?: boolean }) {
  if (phase === 'awaiting_approval') {
    return <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
  }
  if (phase === 'awaiting_answer') {
    return <HelpCircle className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />;
  }
  if (phase === 'failover') {
    return <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
  }
  if (phase === 'thinking') {
    return (
      <Brain
        className={`w-3.5 h-3.5 text-[var(--accent)] shrink-0 ${spinning ? 'animate-pulse' : ''}`}
      />
    );
  }
  if (phase === 'calling_tool') {
    return (
      <Wrench
        className={`w-3.5 h-3.5 text-[var(--accent)] shrink-0 ${spinning ? 'animate-pulse' : ''}`}
      />
    );
  }
  if (phase === 'completed' || phase === 'approved' || phase === 'answered') {
    return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
  }
  if (phase === 'failed' || phase === 'cancelled' || phase === 'denied') {
    return <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />;
  }
  if (spinning) {
    return <Loader2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 animate-spin" />;
  }
  return <Sparkles className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />;
}
