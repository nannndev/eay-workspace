import type { GatewayEvent } from '../../types/gateway';

/** The Workspace Assistant's stored threads, kept in the gateway as workspace sessions. */

export const ASSISTANT_AGENT_MODEL = 'agent/eay-assistant';

export interface AssistantToolStep {
  id: string;
  label: string;
  detail?: string;
  status: 'running' | 'done' | 'error';
  kind: 'tool' | 'ui_action';
  rawTool?: string;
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

export type AssistantPromptCategory =
  | 'workspace'
  | 'gateway'
  | 'appearance'
  | 'capabilities'
  | 'creative';

export interface AssistantQuickPrompt {
  id: string;
  label: string;
  prompt: string;
  hint: string;
  description: string;
  category: AssistantPromptCategory;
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
      description: 'Open tasks, recent threads, and current focus.',
      category: 'workspace',
    });
  } else {
    prompts.push({
      id: 'list-projects',
      label: 'Projects & sessions overview',
      prompt: 'List my projects and most recent active workspace sessions.',
      hint: 'Workspace',
      description: 'See active projects and jump back into recent chats.',
      category: 'workspace',
    });
  }

  prompts.push({
    id: 'providers-health',
    label: 'Providers & model routing',
    prompt: 'Check which AI providers are connected, my active routing strategy, and available models.',
    hint: 'Gateway',
    description: 'Inspect connected providers and active model routes.',
    category: 'gateway',
  });

  if (altTheme) {
    prompts.push({
      id: 'switch-theme',
      label: `Switch to ${altTheme.name}`,
      prompt: `Switch the workspace theme to ${altTheme.name} (${altTheme.id}).`,
      hint: 'Appearance',
      description: 'Instant one-click workspace palette change.',
      category: 'appearance',
    });
  }

  prompts.push({
    id: 'skills-mcp',
    label: 'Enabled skills & MCP tools',
    prompt: 'Show which skills and MCP servers are currently enabled in my gateway.',
    hint: 'Capabilities',
    description: 'Review active skills, tools, and MCP servers.',
    category: 'capabilities',
  });

  return prompts.slice(0, 4);
}

/** Additional creative, brainstorming, and diagnostic prompt templates. */
export function buildAssistantExplorePrompts(ctx: UiContext): AssistantQuickPrompt[] {
  const scope = ctx.projectName ? `for "${ctx.projectName}"` : 'for my workspace';
  return [
    {
      id: 'brainstorm-idea',
      label: 'Brainstorm a fresh idea',
      prompt: `Give me 3 practical improvement ideas ${scope} based on my current setup.`,
      hint: 'Ideation',
      description: 'Spark quick next-step ideas and priorities.',
      category: 'creative',
    },
    {
      id: 'cool-theme-setup',
      label: 'Suggest a cool cozy setup',
      prompt: 'Recommend a cool theme and workspace layout combination for long focused coding sessions.',
      hint: 'Style',
      description: 'Curated palette and comfortable workspace tips.',
      category: 'appearance',
    },
    {
      id: 'diagnose-issues',
      label: 'Check recent errors & health',
      prompt: 'Check if any providers, MCP servers, or recent sessions have errors or need attention.',
      hint: 'Diagnostics',
      description: 'Spot failing tools, approvals, or stalled runs.',
      category: 'gateway',
    },
    {
      id: 'agents-teams-guide',
      label: 'Design & create an agent team',
      prompt: `Recommend a custom multi-agent team ${scope} based on my available models and skills, ask me any quick clarifying questions, and create it once I confirm.`,
      hint: 'Agents & Teams',
      description: 'Co-design specialist agents and assemble a team.',
      category: 'capabilities',
    },
  ];
}

/** Format an eay_control or eay_skills tool name into a clean human-readable label. */
export function formatAssistantToolName(rawTool: string): string {
  return rawTool.replace(/^mcp__eay_(control|skills)__/, '').replace(/_/g, ' ');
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
        id: `ui-${ev.ts ?? i}-${steps.length}`,
        label: kind.replace(/_/g, ' '),
        detail,
        status: 'done',
        kind: 'ui_action',
      });
      continue;
    }

    // eay-core emits `calling_tool` twice per call: when the model asks for it, and again once it
    // ran, carrying `meta.duration_ms` and the output preview. Errors only show in that output text.
    if (ev.phase !== 'calling_tool') continue;
    const rawTool = ev.tool || ev.meta?.tool;
    if (!rawTool) continue;
    const finished = typeof ev.meta?.duration_ms === 'number';
    const running = steps.findIndex((s) => s.kind === 'tool' && s.status === 'running' && s.rawTool === rawTool);
    if (!finished) {
      if (running === -1) {
        steps.push({ id: `tool-${ev.ts ?? i}-${steps.length}`, label: formatAssistantToolName(rawTool), status: 'running', kind: 'tool', rawTool });
      }
      continue;
    }
    const output = typeof ev.meta?.output_preview === 'string' ? ev.meta.output_preview : '';
    const status: AssistantToolStep['status'] = /^(Error|MCP error|Unknown MCP tool)/.test(output) ? 'error' : 'done';
    const detail = typeof ev.message === 'string' && ev.message ? ev.message : undefined;
    if (running !== -1) steps[running] = { ...steps[running], status, detail: detail ?? steps[running].detail };
    else steps.push({ id: `tool-${ev.ts ?? i}-${steps.length}`, label: formatAssistantToolName(rawTool), detail, status, kind: 'tool', rawTool });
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
