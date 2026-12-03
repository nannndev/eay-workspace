import type { GatewayEvent } from '../../types/gateway';

/** The Workspace Assistant's stored threads, kept in the gateway as workspace sessions. */

export const ASSISTANT_AGENT_MODEL = 'agent/eay-assistant';

export interface AssistantToolStep {
  id: string;
  label: string;
  detail?: string;
  status: 'running' | 'done' | 'error';
  kind: 'tool' | 'ui_action';
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  durationMs?: number;
  toolSteps?: AssistantToolStep[];
}

export interface AssistantThread {
  id: string;
  kind: 'assistant';
  title: string;
  projectId: null;
  messages: AssistantMessage[];
  updatedAt: number;
}

export interface UiContext {
  page: string;
  projectId: string | null;
  projectName?: string;
  theme: string;
  themes: Array<{ id: string; name: string }>;
}

export interface AssistantQuickPrompt {
  id: string;
  label: string;
  prompt: string;
  hint: string;
}

export function newAssistantThread(now = Date.now()): AssistantThread {
  return {
    id: `assistant-${now}`,
    kind: 'assistant',
    title: 'Workspace Assistant',
    projectId: null,
    messages: [],
    updatedAt: now,
  };
}

/** Derive a concise thread title from the first user prompt. */
export function deriveAssistantTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Workspace Assistant';
  return cleaned.length > 52 ? `${cleaned.slice(0, 51).trimEnd()}…` : cleaned;
}

/** All stored assistant threads sorted newest-first, ignoring regular workspace chat sessions. */
export function sortAssistantThreads(sessions: Array<Record<string, unknown>>): AssistantThread[] {
  const threads = sessions.filter(
    (s) => s.kind === 'assistant' && Array.isArray(s.messages)
  ) as unknown as AssistantThread[];
  return [...threads].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

/** The newest stored assistant thread, if any. */
export function latestAssistantThread(sessions: Array<Record<string, unknown>>): AssistantThread | null {
  return sortAssistantThreads(sessions)[0] || null;
}

/** Context-aware starter prompts adapted to the current page, project, and theme. */
export function buildAssistantQuickPrompts(ctx: UiContext): AssistantQuickPrompt[] {
  const altTheme =
    ctx.themes.find((t) => t.id !== ctx.theme && t.id === 'paper-studio') ||
    ctx.themes.find((t) => t.id !== ctx.theme && t.id === 'deep-obsidian') ||
    ctx.themes.find((t) => t.id !== ctx.theme);

  const prompts: AssistantQuickPrompt[] = [];

  if (ctx.projectName) {
    prompts.push({
      id: 'project-overview',
      label: `Summarize ${ctx.projectName}`,
      prompt: `Summarize the active project "${ctx.projectName}" and list any open tasks or recent sessions.`,
      hint: 'Project & Tasks',
    });
  } else {
    prompts.push({
      id: 'list-projects',
      label: 'Overview of my projects & sessions',
      prompt: 'List my projects and most recent active workspace sessions.',
      hint: 'Workspace',
    });
  }

  prompts.push({
    id: 'providers-health',
    label: 'Check providers & model routing',
    prompt: 'Check which AI providers are connected, my active routing strategy, and available models.',
    hint: 'Gateway',
  });

  if (altTheme) {
    prompts.push({
      id: 'switch-theme',
      label: `Switch theme to ${altTheme.name}`,
      prompt: `Switch the workspace theme to ${altTheme.name} (${altTheme.id}).`,
      hint: 'Appearance',
    });
  }

  prompts.push({
    id: 'skills-mcp',
    label: 'Inspect enabled skills & MCP tools',
    prompt: 'Show which skills and MCP servers are currently enabled in my gateway.',
    hint: 'Capabilities',
  });

  return prompts.slice(0, 4);
}

/** Format an eay_control tool name into a clean human-readable label. */
export function formatAssistantToolName(rawTool: string): string {
  return rawTool.replace(/^mcp__eay_control__/, '').replace(/_/g, ' ');
}

/**
 * Extract live tool calls and UI actions for an assistant run from the gateway event stream
 * (newest-first in `events`, returned oldest-first for timeline display).
 */
export function extractAssistantRunSteps(
  events: GatewayEvent[],
  runId: string | null
): AssistantToolStep[] {
  if (!runId) return [];
  const chronological = [...events].reverse();
  const steps: AssistantToolStep[] = [];
  const toolIndexByKey = new Map<string, number>();

  for (let i = 0; i < chronological.length; i++) {
    const ev = chronological[i];
    const matchesRun = ev.run_id === runId || (ev.agent === 'eay-assistant' && ev.phase === 'ui_action' && !ev.run_id);
    if (!matchesRun) continue;

    if (ev.phase === 'ui_action') {
      const ui = ev.meta?.ui as Record<string, unknown> | undefined;
      const kind = typeof ui?.kind === 'string' ? ui.kind : 'action';
      const detail =
        typeof ui?.theme === 'string'
          ? ui.theme
          : typeof ui?.page === 'string'
          ? `/${ui.page}`
          : typeof ui?.project_id === 'string'
          ? ui.project_id
          : undefined;
      steps.push({
        id: ev.id || `ui-${ev.ts ?? i}-${steps.length}`,
        label: kind.replace(/_/g, ' '),
        detail,
        status: 'done',
        kind: 'ui_action',
      });
      continue;
    }

    const rawTool = ev.tool || ev.meta?.tool;
    if (!rawTool) continue;
    const cleanName = formatAssistantToolName(rawTool);
    const key = `${rawTool}:${ev.id ?? ''}`;

    if (ev.phase === 'tool_start' || ev.phase === 'tool_call' || ev.phase === 'calling_tool') {
      const idx = steps.length;
      steps.push({
        id: ev.id || `tool-${ev.ts ?? i}-${idx}`,
        label: cleanName,
        detail: typeof ev.message === 'string' ? ev.message : undefined,
        status: 'running',
        kind: 'tool',
      });
      toolIndexByKey.set(rawTool, idx);
      toolIndexByKey.set(key, idx);
    } else if (ev.phase === 'tool_done' || ev.phase === 'tool_result' || ev.phase === 'tool_error') {
      const existingIdx = toolIndexByKey.get(key) ?? toolIndexByKey.get(rawTool);
      const nextStatus: AssistantToolStep['status'] = ev.phase === 'tool_error' ? 'error' : 'done';
      if (existingIdx !== undefined && steps[existingIdx]) {
        steps[existingIdx] = {
          ...steps[existingIdx],
          status: nextStatus,
          detail: typeof ev.message === 'string' && ev.message ? ev.message : steps[existingIdx].detail,
        };
      } else {
        steps.push({
          id: ev.id || `tool-done-${ev.ts ?? i}-${steps.length}`,
          label: cleanName,
          detail: typeof ev.message === 'string' ? ev.message : undefined,
          status: nextStatus,
          kind: 'tool',
        });
      }
    }
  }

  return steps;
}

/** System message telling the assistant what the user is looking at; sent with every turn. */
export function uiContextMessage(ctx: UiContext): string {
  const themes = ctx.themes.map((t) => `${t.id} (${t.name})`).join(', ');
  return [
    '[Workspace UI context]',
    `Page: ${ctx.page}`,
    `Active project: ${ctx.projectId ? `${ctx.projectName || ''} (${ctx.projectId})` : 'none'}`,
    `Current theme: ${ctx.theme}`,
    `Available themes: ${themes}`,
  ].join('\n');
}

/** Chat messages for one turn: the UI context, then the last `maxTurns` messages of the thread. */
export function buildAssistantMessages(thread: AssistantThread, ctx: UiContext, maxTurns = 30) {
  return [
    { role: 'system' as const, content: uiContextMessage(ctx) },
    ...thread.messages.slice(-maxTurns).map((m) => ({ role: m.role, content: m.content })),
  ];
}
