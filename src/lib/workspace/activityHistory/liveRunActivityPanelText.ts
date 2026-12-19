import { GatewayEvent, GatewaySubagentRun } from '../../../types/gateway';

/** Converts verbose internal MCP/gateway tool identifiers into clean human labels. */
export function humanizeToolName(raw: string): string {
  const cleaned = raw
    .replace(/^`+|`+$/g, '')
    .replace(/^mcp__[^_]+__/i, '')
    .replace(/^mcp__/i, '')
    .replace(/^eay_/i, '')
    .trim();

  const known: Record<string, string> = {
    read_skill: 'Reading skill',
    update_steps: 'Updating plan',
    run_command: 'Running command',
    ask_user: 'Asking follow-up question',
    read_file: 'Reading file',
    write_file: 'Writing file',
    edit_file: 'Editing file',
    list_files: 'Listing files',
    search_files: 'Searching files',
    web_search: 'Searching web',
    fetch_url: 'Fetching page',
  };
  if (known[cleaned]) return known[cleaned];

  const readable = cleaned.replace(/[_-]+/g, ' ').trim();
  return readable ? readable.charAt(0).toUpperCase() + readable.slice(1) : raw;
}

export function summarizeMessage(ev: GatewayEvent): string {
  const toolName = ev.meta?.tool || ev.tool;
  if (ev.phase === 'awaiting_answer') {
    return 'Waiting for your answer…';
  }
  if (ev.phase === 'answered') {
    return ev.message && /skipped/i.test(ev.message)
      ? 'Follow-up skipped (continuing with defaults)'
      : 'Answers received · click to view';
  }
  if (ev.phase === 'failover' && ev.message) {
    const firstLine = ev.message.split('\n')[0].trim();
    return firstLine.length > 96 ? `${firstLine.slice(0, 96)}…` : firstLine;
  }
  if (ev.meta?.action && ev.meta?.file) {
    return `${ev.meta.action} ${ev.meta.file}`;
  }
  if (ev.meta?.command) {
    const cmd =
      ev.meta.command.length > 72 ? `${ev.meta.command.slice(0, 72)}…` : ev.meta.command;
    return `Run: ${cmd}`;
  }
  if (toolName) {
    const label = humanizeToolName(toolName);
    return ev.meta?.file ? `${label} · ${ev.meta.file}` : label;
  }
  if (ev.message) {
    const clean = ev.message.split('\n')[0].trim();
    // Clean raw "Calling tool `mcp__eay_project__run_command`..." strings
    const callingMatch = clean.match(/^Calling tool\s+`?([^`\s.]+)`?/i);
    if (callingMatch) {
      return humanizeToolName(callingMatch[1]);
    }
    const analyzedMatch = clean.match(/^Analyzed\s+`?([^`\s]+)`?/i);
    if (analyzedMatch) {
      return `Reviewed ${humanizeToolName(analyzedMatch[1]).toLowerCase()}`;
    }
    // Strip internal ask_xxxx IDs from waiting messages
    if (/waiting for user answer/i.test(clean)) {
      return 'Waiting for your answer…';
    }
    return clean.length > 96 ? `${clean.slice(0, 96)}…` : clean;
  }
  if (ev.model || ev.target) {
    return `${phaseLabel(ev.phase)} · ${ev.model || ev.target}`;
  }
  return phaseLabel(ev.phase);
}

export function phaseLabel(phase: string): string {
  switch (phase) {
    case 'queued':
      return 'Queued';
    case 'preparing':
      return 'Preparing';
    case 'routing':
      return 'Routing';
    case 'waiting_upstream':
      return 'Connecting';
    case 'thinking':
      return 'Thinking';
    case 'calling_tool':
      return 'Running tool';
    case 'awaiting_approval':
      return 'Needs approval';
    case 'awaiting_answer':
      return 'Awaiting answer';
    case 'answered':
      return 'Answered';
    case 'approved':
      return 'Approved';
    case 'denied':
      return 'Denied';
    case 'generating':
      return 'Writing';
    case 'failover':
      return 'Failover';
    case 'completed':
      return 'Done';
    case 'failed':
      return 'Failed';
    case 'cancelled':
      return 'Stopped';
    default:
      return phase.replace(/_/g, ' ');
  }
}

export function flattenSubagents(
  runs: GatewaySubagentRun[],
  depth = 0
): Array<{ run: GatewaySubagentRun; depth: number }> {
  const out: Array<{ run: GatewaySubagentRun; depth: number }> = [];
  for (const r of runs) {
    out.push({ run: r, depth });
    if (r.children && r.children.length > 0) {
      out.push(...flattenSubagents(r.children, depth + 1));
    }
  }
  return out;
}

export const LOW_SIGNAL_PHASES = new Set([
  'preparing',
  'routing',
  'waiting_upstream',
  'generating',
  'plan_steps',
  'answered',
]);
