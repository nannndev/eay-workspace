import type { GatewayEvent, WorkspaceMessage } from '../../types/gateway';

const REASONING_CAP = 6_000;

function toolNames(events: GatewayEvent[] | undefined): string[] {
  const names: string[] = [];
  for (const ev of events || []) {
    if (ev.phase !== 'calling_tool') continue;
    const name = ev.meta?.tool || ev.tool;
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

/** User turn that carries the empty reply's reasoning and asks for the answer with thinking off. */
export function buildFinalSummaryPrompt(msg: Pick<WorkspaceMessage, 'reasoning' | 'toolEvents'>): string {
  const reasoning = (msg.reasoning || '').trim();
  const truncated = reasoning.length > REASONING_CAP;
  const excerpt = truncated ? reasoning.slice(reasoning.length - REASONING_CAP) : reasoning;
  const tools = toolNames(msg.toolEvents);
  const lines = [
    'The previous reply did not include a final answer. Write that answer now. Do not spend this reply on more reasoning.',
  ];
  if (tools.length > 0) {
    lines.push('', `Tools already called: ${tools.join(', ')}.`);
  }
  if (excerpt) {
    lines.push('', truncated ? 'Reasoning so far (end of the trace):' : 'Reasoning so far:', excerpt);
  }
  return lines.join('\n');
}
