import {
  CanvasArtifact,
  WorkspaceMessage,
  WorkspaceSession,
} from '../../types/gateway';
import { sanitizeAssistantOutput } from './text/sanitizeAssistantOutput';
import { createSession } from './workspaceStore';

export interface ForkSessionOptions {
  /** Fork up to and including this message ID. Takes precedence over upToCount. */
  upToMessageId?: string | null;
  /** Fork keeping the first N messages (used by the snapshot scrubber). */
  upToCount?: number;
  /** Optional explicit branch label (defaults to "Branch N"). */
  branchLabel?: string;
  /** Number of existing sibling branches already forked from the source session. */
  existingBranchCount?: number;
}

export interface MarkdownExportOptions {
  includeReasoning?: boolean;
  includeToolEvents?: boolean;
  includeArtifacts?: boolean;
  parentTitle?: string | null;
  projectName?: string | null;
}

export interface JsonExportOptions {
  parentTitle?: string | null;
  projectName?: string | null;
  childBranches?: Array<{
    id: string;
    title: string;
    branchLabel?: string;
    forkedFromMessageId?: string | null;
    forkedAtMessageCount?: number;
    messageCount: number;
  }>;
}

export interface SessionExportEnvelope {
  schema: 'eay-workspace/session@v2';
  exportedAt: string;
  projectName?: string | null;
  stats: {
    messageCount: number;
    userTurns: number;
    assistantTurns: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    artifactCount: number;
  };
  lineage: {
    parentSessionId: string | null;
    parentSessionTitle: string | null;
    forkedFromMessageId: string | null;
    forkedAtMessageCount: number | null;
    branchLabel: string | null;
    childBranches: Array<{
      id: string;
      title: string;
      branchLabel?: string;
      forkedFromMessageId?: string | null;
      forkedAtMessageCount?: number;
      messageCount: number;
    }>;
  };
  session: WorkspaceSession;
}

function stripBranchSuffix(title: string): string {
  return title.replace(/\s*\(Branch\s+\d+\)\s*$/i, '').trim() || 'Untitled Chat';
}

function cloneMessage(msg: WorkspaceMessage): WorkspaceMessage {
  return {
    ...msg,
    usage: msg.usage ? { ...msg.usage } : undefined,
    attachments: msg.attachments ? msg.attachments.map((att) => ({ ...att })) : undefined,
    toolEvents: msg.toolEvents
      ? msg.toolEvents.map((ev) => ({
          ...ev,
          meta: ev.meta ? { ...ev.meta } : undefined,
        }))
      : undefined,
  };
}

/**
 * Create a new independent branched session cloned from `source` up to a specific
 * message or message count, preserving settings and artifacts created up to that point.
 */
export function buildBranchSession(
  source: WorkspaceSession,
  options: ForkSessionOptions = {}
): WorkspaceSession {
  const { upToMessageId, upToCount, branchLabel, existingBranchCount = 0 } = options;

  let sliceCount = source.messages.length;
  let resolvedForkMsgId: string | null = null;

  if (upToMessageId) {
    const idx = source.messages.findIndex((m) => m.id === upToMessageId);
    if (idx !== -1) {
      sliceCount = idx + 1;
      resolvedForkMsgId = source.messages[idx].id;
    }
  } else if (typeof upToCount === 'number' && Number.isFinite(upToCount)) {
    sliceCount = Math.max(0, Math.min(source.messages.length, Math.floor(upToCount)));
    resolvedForkMsgId = sliceCount > 0 ? source.messages[sliceCount - 1].id : null;
  } else if (source.messages.length > 0) {
    resolvedForkMsgId = source.messages[source.messages.length - 1].id;
  }

  const keptMessages = source.messages.slice(0, sliceCount).map(cloneMessage);

  // Preserve artifacts created up to the fork timestamp (with small tolerance)
  const cutoffTs =
    keptMessages.length > 0 ? keptMessages[keptMessages.length - 1].createdAt + 2000 : 0;
  const keptSourceArtifacts =
    sliceCount === 0
      ? []
      : sliceCount === source.messages.length
      ? source.artifacts
      : source.artifacts.filter((a) => !a.updatedAt || a.updatedAt <= cutoffTs);

  const idMap = new Map<string, string>();
  const clonedArtifacts: CanvasArtifact[] = keptSourceArtifacts.map((art, i) => {
    const nextId = `art_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 6)}`;
    idMap.set(art.id, nextId);
    return { ...art, id: nextId };
  });

  const nextActiveArtifactId =
    (source.activeArtifactId && idMap.get(source.activeArtifactId)) ||
    clonedArtifacts[0]?.id ||
    null;

  const branchNum = existingBranchCount + 1;
  const resolvedLabel = (branchLabel || `Branch ${branchNum}`).trim();
  const baseTitle = stripBranchSuffix(source.title || 'Chat');
  const title = `${baseTitle} (${resolvedLabel})`;

  return createSession(source.mode, source.projectId, {
    title,
    model: source.model,
    teamId: source.teamId,
    skills: [...source.skills],
    mcpServers: [...source.mcpServers],
    reasoningEffort: source.reasoningEffort,
    executionMode: source.executionMode,
    redactSecrets: source.redactSecrets,
    maxContextChars: source.maxContextChars,
    temperature: source.temperature,
    protocol: source.protocol,
    messages: keptMessages,
    artifacts: clonedArtifacts,
    activeArtifactId: nextActiveArtifactId,
    parentSessionId: source.id,
    parentSessionTitle: source.title,
    forkedFromMessageId: resolvedForkMsgId,
    forkedAtMessageCount: keptMessages.length,
    branchLabel: resolvedLabel,
  });
}

export function computeSessionStats(session: WorkspaceSession) {
  let promptTokens = 0;
  let completionTokens = 0;
  let totalTokens = 0;
  let userTurns = 0;
  let assistantTurns = 0;

  for (const m of session.messages) {
    if (m.role === 'user') userTurns += 1;
    if (m.role === 'assistant') assistantTurns += 1;
    if (m.usage) {
      const p = m.usage.prompt_tokens || 0;
      const c = m.usage.completion_tokens || 0;
      const t = m.usage.total_tokens || p + c;
      promptTokens += p;
      completionTokens += c;
      totalTokens += t;
    }
  }

  return {
    messageCount: session.messages.length,
    userTurns,
    assistantTurns,
    promptTokens,
    completionTokens,
    totalTokens,
    artifactCount: session.artifacts.length,
  };
}

function formatIsoTimestamp(ts?: number): string {
  if (!ts) return '';
  try {
    return new Date(ts).toISOString();
  } catch {
    return '';
  }
}

export function formatSessionAsMarkdown(
  session: WorkspaceSession,
  options: MarkdownExportOptions = {}
): string {
  const {
    includeReasoning = true,
    includeToolEvents = true,
    includeArtifacts = true,
    parentTitle,
    projectName,
  } = options;

  const stats = computeSessionStats(session);
  const resolvedParentTitle = parentTitle ?? session.parentSessionTitle;

  const lines: string[] = [
    `# ${session.title || 'Eay Workspace Chat'}`,
    '',
    `- **Mode**: ${session.mode}`,
    `- **Model**: \`${session.model}\``,
    ...(projectName ? [`- **Project**: ${projectName}`] : []),
    ...(session.parentSessionId
      ? [
          `- **Branch Lineage**: Forked from *${resolvedParentTitle || session.parentSessionId}*${
            typeof session.forkedAtMessageCount === 'number'
              ? ` at message #${session.forkedAtMessageCount}`
              : ''
          }`,
        ]
      : []),
    ...(session.skills.length > 0 ? [`- **Skills**: ${session.skills.join(', ')}`] : []),
    ...(stats.totalTokens > 0
      ? [
          `- **Tokens**: ${stats.totalTokens.toLocaleString()} (prompt ${stats.promptTokens.toLocaleString()} / completion ${stats.completionTokens.toLocaleString()})`,
        ]
      : []),
    `- **Messages**: ${stats.messageCount}`,
    `- **Exported**: ${new Date().toISOString()}`,
    '',
    '---',
    '',
  ];

  session.messages.forEach((m, index) => {
    const ts = formatIsoTimestamp(m.createdAt);
    const metaParts: string[] = [];
    if (ts) metaParts.push(ts);
    if (m.durationMs) metaParts.push(`${(m.durationMs / 1000).toFixed(2)}s`);
    if (m.usage?.total_tokens) metaParts.push(`${m.usage.total_tokens.toLocaleString()} tok`);

    const heading =
      m.role === 'user'
        ? `## ${index + 1}. User`
        : m.role === 'system'
        ? `## ${index + 1}. System`
        : `## ${index + 1}. Assistant (\`${m.model || session.model}\`)`;

    lines.push(heading);
    if (metaParts.length > 0) {
      lines.push(`*${metaParts.join(' · ')}*`);
    }
    lines.push('');

    if (m.attachments && m.attachments.length > 0) {
      lines.push(
        `> **Attachments**: ${m.attachments.map((a) => `\`${a.name}\``).join(', ')}`,
        ''
      );
    }

    if (includeReasoning && m.reasoning && m.reasoning.trim()) {
      lines.push(
        '<details>',
        '<summary>Reasoning trace</summary>',
        '',
        '```text',
        m.reasoning.trim(),
        '```',
        '</details>',
        ''
      );
    }

    if (includeToolEvents && m.toolEvents && m.toolEvents.length > 0) {
      const toolSummaries = m.toolEvents
        .filter((ev) => ev.tool || ev.meta?.command || ev.meta?.file || ev.message)
        .map((ev) => {
          const toolName = ev.tool || ev.meta?.tool || ev.phase;
          const detail = ev.meta?.file || ev.meta?.command || ev.message || '';
          return `- \`${toolName}\`${detail ? `: ${detail}` : ''}`;
        });
      if (toolSummaries.length > 0) {
        lines.push(
          '<details>',
          `<summary>Tool activity (${toolSummaries.length} events)</summary>`,
          '',
          ...toolSummaries,
          '</details>',
          ''
        );
      }
    }

    const body =
      m.role === 'assistant' && m.content ? sanitizeAssistantOutput(m.content) : m.content;
    if (body) {
      lines.push(body, '');
    } else if (m.error) {
      lines.push(`> **Error**: ${m.error}`, '');
    }

    lines.push('---', '');
  });

  if (includeArtifacts && session.artifacts.length > 0) {
    lines.push('## Canvas Artifacts', '');
    for (const art of session.artifacts) {
      lines.push(`### ${art.title} (\`${art.kind}\`)`, '');
      if (art.content) {
        const fence = art.content.includes('```') ? '~~~~' : '```';
        lines.push(`${fence}${art.language || ''}`, art.content, fence, '');
      } else if (art.dataUrl) {
        lines.push(`*(Binary ${art.mimeType || art.kind} artifact omitted from Markdown)*`, '');
      }
    }
  }

  return lines.join('\n');
}

export function formatSessionAsJson(
  session: WorkspaceSession,
  options: JsonExportOptions = {}
): string {
  const stats = computeSessionStats(session);
  const envelope: SessionExportEnvelope = {
    schema: 'eay-workspace/session@v2',
    exportedAt: new Date().toISOString(),
    projectName: options.projectName ?? null,
    stats,
    lineage: {
      parentSessionId: session.parentSessionId ?? null,
      parentSessionTitle: options.parentTitle ?? session.parentSessionTitle ?? null,
      forkedFromMessageId: session.forkedFromMessageId ?? null,
      forkedAtMessageCount:
        typeof session.forkedAtMessageCount === 'number'
          ? session.forkedAtMessageCount
          : null,
      branchLabel: session.branchLabel ?? null,
      childBranches: options.childBranches ?? [],
    },
    session,
  };
  return JSON.stringify(envelope, null, 2);
}

/**
 * Parse a previously exported Eay Workspace JSON session (either v2 envelope or raw WorkspaceSession)
 * and return a sanitized, fresh-ID WorkspaceSession safe to insert into local storage.
 */
export function parseImportedSessionJson(
  raw: string,
  fallbackProjectId: string | null = null
): WorkspaceSession | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;

    const candidate =
      'schema' in parsed &&
      'session' in parsed &&
      typeof (parsed as { session?: unknown }).session === 'object' &&
      (parsed as { session?: unknown }).session !== null
        ? (parsed as { session: Partial<WorkspaceSession> }).session
        : (parsed as Partial<WorkspaceSession>);

    if (!Array.isArray(candidate.messages)) return null;

    const validMode =
      candidate.mode === 'vibe' ||
      candidate.mode === 'research' ||
      candidate.mode === 'writing' ||
      candidate.mode === 'general'
        ? candidate.mode
        : 'general';

    const messages: WorkspaceMessage[] = candidate.messages
      .filter(
        (m): m is WorkspaceMessage =>
          Boolean(m) &&
          typeof m === 'object' &&
          (m.role === 'user' || m.role === 'assistant' || m.role === 'system') &&
          typeof m.content === 'string'
      )
      .map((m, idx) => ({
        ...cloneMessage(m),
        id: m.id || `imp_msg_${Date.now()}_${idx}`,
        createdAt: typeof m.createdAt === 'number' ? m.createdAt : Date.now(),
      }));

    const artifacts: CanvasArtifact[] = Array.isArray(candidate.artifacts)
      ? candidate.artifacts
          .filter(
            (a): a is CanvasArtifact =>
              Boolean(a) &&
              typeof a === 'object' &&
              typeof a.title === 'string' &&
              typeof a.content === 'string'
          )
          .map((a, idx) => ({
            ...a,
            id: `art_imp_${Date.now().toString(36)}_${idx}`,
            updatedAt: typeof a.updatedAt === 'number' ? a.updatedAt : Date.now(),
          }))
      : [];

    return createSession(validMode, candidate.projectId ?? fallbackProjectId, {
      title:
        typeof candidate.title === 'string' && candidate.title.trim()
          ? candidate.title.trim()
          : 'Imported Session',
      model: typeof candidate.model === 'string' && candidate.model ? candidate.model : 'auto',
      teamId: typeof candidate.teamId === 'string' ? candidate.teamId : null,
      skills: Array.isArray(candidate.skills)
        ? candidate.skills.filter((s): s is string => typeof s === 'string')
        : [],
      mcpServers: Array.isArray(candidate.mcpServers)
        ? candidate.mcpServers.filter((s): s is string => typeof s === 'string')
        : [],
      reasoningEffort: candidate.reasoningEffort || 'off',
      executionMode: candidate.executionMode,
      redactSecrets: Boolean(candidate.redactSecrets),
      maxContextChars: typeof candidate.maxContextChars === 'number' ? candidate.maxContextChars : 0,
      temperature: typeof candidate.temperature === 'number' ? candidate.temperature : 0.4,
      protocol: candidate.protocol,
      messages,
      artifacts,
      activeArtifactId: artifacts[0]?.id ?? null,
      parentSessionId: candidate.parentSessionId ?? null,
      parentSessionTitle: candidate.parentSessionTitle ?? null,
      forkedFromMessageId: candidate.forkedFromMessageId ?? null,
      forkedAtMessageCount: candidate.forkedAtMessageCount,
      branchLabel: candidate.branchLabel,
    });
  } catch {
    return null;
  }
}

export function buildExportFilename(title: string, ext: 'md' | 'json'): string {
  const slug = (title || 'chat')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return `${slug || 'chat'}.${ext}`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
