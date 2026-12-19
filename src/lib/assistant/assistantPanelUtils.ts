export const WIDTH_STORAGE_KEY = 'eay_assistant_width_v1';
export const DEFAULT_WIDTH = 420;
export const MIN_WIDTH = 340;
export const MAX_WIDTH = 680;

export const MODE_LABELS: Record<string, string> = {
  read_only: 'Read only',
  standard: 'Standard',
  god: 'God mode',
};

export const PAGE_LABELS: Record<string, string> = {
  workspace: 'Workspace',
  projects: 'Project Details',
  tasks: 'Tasks',
  agents: 'Agents & Teams',
  activity: 'Agent Tree',
  skills: 'Skills',
  mcp: 'MCP Servers',
  github: 'GitHub',
  gateway: 'Gateway',
};

export const msgId = () => `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export function loadSavedWidth(): number {
  try {
    const raw = Number(localStorage.getItem(WIDTH_STORAGE_KEY));
    if (Number.isFinite(raw) && raw >= MIN_WIDTH && raw <= MAX_WIDTH) return raw;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_WIDTH;
}

export function formatMessageTime(ts: number): string {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDuration(ms?: number): string {
  if (!ms || ms < 100) return '';
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}
