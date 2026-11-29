import {
  CanvasArtifact,
  GatewayConfig,
  WorkspaceMode,
  WorkspaceSession,
} from '../../types/gateway';

const CONFIG_KEY = 'eay_workspace_gateway_config_v1';
const SESSIONS_KEY = 'eay_workspace_sessions_v1';
const DRAFTS_KEY = 'eay_workspace_drafts_v1';
const BUSY_SEND_MODE_KEY = 'eay_workspace_busy_send_mode_v1';

export type BusySendMode = 'queue' | 'interrupt';

export function loadBusySendMode(): BusySendMode {
  try {
    return localStorage.getItem(BUSY_SEND_MODE_KEY) === 'interrupt' ? 'interrupt' : 'queue';
  } catch {
    return 'queue';
  }
}

export function saveBusySendMode(mode: BusySendMode): void {
  try {
    localStorage.setItem(BUSY_SEND_MODE_KEY, mode);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSessionDraft(sessionId: string): string {
  if (!sessionId) return '';
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    if (!raw) return '';
    const map = JSON.parse(raw) as Record<string, string>;
    return typeof map[sessionId] === 'string' ? map[sessionId] : '';
  } catch {
    return '';
  }
}

export function saveSessionDraft(sessionId: string, text: string): void {
  if (!sessionId) return;
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    if (text) {
      map[sessionId] = text;
    } else {
      delete map[sessionId];
    }
    // Keep at most 50 most-recent drafts
    const keys = Object.keys(map);
    if (keys.length > 50) {
      for (const oldKey of keys.slice(0, keys.length - 50)) {
        delete map[oldKey];
      }
    }
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export const DEFAULT_GATEWAY_CONFIG: GatewayConfig = {
  baseUrl: 'http://127.0.0.1:20129',
  adminToken: '',
  virtualKey: '',
  battleUrl: 'http://127.0.0.1:5174',
};

export function loadGatewayConfig(): GatewayConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return DEFAULT_GATEWAY_CONFIG;
    return { ...DEFAULT_GATEWAY_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_GATEWAY_CONFIG;
  }
}

export function saveGatewayConfig(config: GatewayConfig): void {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

export function createSession(
  mode: WorkspaceMode = 'vibe',
  projectId: string | null = null,
  overrides: Partial<WorkspaceSession> = {}
): WorkspaceSession {
  const now = Date.now();
  const id = `ws_${Math.random().toString(36).slice(2, 10)}`;
  const defaultTitle =
    mode === 'vibe'
      ? 'Untitled Build'
      : mode === 'research'
      ? 'Research Thread'
      : mode === 'writing'
      ? 'Untitled Draft'
      : 'New Chat';

  return {
    id,
    title: defaultTitle,
    mode,
    model: mode === 'vibe' ? 'auto' : 'auto',
    projectId,
    teamId: null,
    skills: ['*'],
    mcpServers: [],
    reasoningEffort: mode === 'research' ? 'high' : mode === 'vibe' ? 'medium' : 'off',
    redactSecrets: false,
    maxContextChars: 0,
    temperature: mode === 'vibe' ? 0.2 : mode === 'writing' ? 0.7 : 0.4,
    messages: [],
    artifacts: [],
    activeArtifactId: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function loadSessions(): WorkspaceSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [createSession('vibe')];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    return [createSession('vibe')];
  } catch {
    return [createSession('vibe')];
  }
}

export function saveSessions(sessions: WorkspaceSession[]): void {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions.slice(0, 60)));
  } catch {
    // Ignore storage quota errors
  }
}

export function getModeSystemPrompt(mode: WorkspaceMode): string {
  switch (mode) {
    case 'vibe':
      return 'You are working inside a lightweight vibe-coding workspace. Provide clean, runnable, well-structured code. When building UI prototypes, prefer self-contained HTML/CSS/JS or TypeScript React snippets so they can be inspected or previewed directly in the Canvas.';
    case 'research':
      return 'You are a rigorous research partner. Structure findings with clear hypotheses, evidence, trade-offs, comparison tables, and actionable synthesis suitable for saving into a research brief.';
    case 'writing':
      return 'You are an editorial writing collaborator. Prioritize clarity, crisp structure, natural voice, and scannable Markdown documents ready for export.';
    case 'general':
    default:
      return '';
  }
}

export function extractArtifactsFromMarkdown(markdown: string): Omit<CanvasArtifact, 'id' | 'updatedAt'>[] {
  const regex = /```([a-zA-Z0-9_-]*)(?:\s+([^\n]+))?\n([\s\S]*?)```/g;
  const results: Omit<CanvasArtifact, 'id' | 'updatedAt'>[] = [];
  let match: RegExpExecArray | null;
  let index = 1;

  while ((match = regex.exec(markdown)) !== null) {
    const lang = (match[1] || 'text').toLowerCase();
    const rawHint = (match[2] || '').trim();
    const content = match[3].trimEnd();
    if (content.length < 30) continue;

    const kind: CanvasArtifact['kind'] =
      lang === 'html'
        ? 'html'
        : lang === 'svg'
        ? 'svg'
        : lang === 'csv' || lang === 'tsv'
        ? 'csv'
        : lang === 'json' || lang === 'jsonc'
        ? 'json'
        : lang === 'md' || lang === 'markdown'
        ? 'markdown'
        : 'code';

    const extMap: Record<string, string> = {
      html: 'index.html',
      svg: 'graphic.svg',
      csv: 'data.csv',
      tsv: 'data.tsv',
      tsx: 'Component.tsx',
      ts: 'module.ts',
      jsx: 'Component.jsx',
      js: 'script.js',
      rs: 'main.rs',
      rust: 'main.rs',
      py: 'script.py',
      python: 'script.py',
      css: 'styles.css',
      json: 'config.json',
      sql: 'query.sql',
      md: 'brief.md',
      markdown: 'brief.md',
    };

    const title = rawHint || extMap[lang] || `snippet-${index}.${lang || 'txt'}`;
    results.push({ title, language: lang || 'text', content, kind });
    index += 1;
  }

  return results;
}
