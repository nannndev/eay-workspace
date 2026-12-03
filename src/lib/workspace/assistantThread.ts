/** The Workspace Assistant's single rolling thread, kept in the gateway as a workspace session. */

export const ASSISTANT_AGENT_MODEL = 'agent/eay-assistant';

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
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

export function newAssistantThread(now = Date.now()): AssistantThread {
  return { id: `assistant-${now}`, kind: 'assistant', title: 'Workspace Assistant', projectId: null, messages: [], updatedAt: now };
}

/** The newest stored assistant thread, if any. */
export function latestAssistantThread(sessions: Array<Record<string, unknown>>): AssistantThread | null {
  const threads = sessions.filter((s) => s.kind === 'assistant' && Array.isArray(s.messages)) as unknown as AssistantThread[];
  return threads.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0] || null;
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
