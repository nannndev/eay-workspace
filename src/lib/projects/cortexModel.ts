import {
  GatewayProject,
  GatewayProjectDetail,
  GatewayProjectFootprint,
  WorkspaceSession,
} from '../../types/gateway';
import { ProjectChangeRecord } from '../gateway/projects';
import { ProjectTaskRecord } from '../../types/tasks';

export type CortexNodeKind =
  | 'nucleus'
  | 'decision'
  | 'convention'
  | 'fact'
  | 'constraint'
  | 'rule'
  | 'file'
  | 'task'
  | 'session';

export type CortexOrbitTier = 'core' | 'pinned' | 'working' | 'episodic';

export type CortexLayoutMode = 'constellation' | 'orbit' | 'clusters';

export interface CortexCustomMemory {
  id: string;
  kind: 'decision' | 'convention' | 'fact' | 'constraint';
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  /** 0.2 .. 1.0 activation strength */
  strength: number;
  linkedIds: string[];
  updatedAt: number;
}

export interface CortexMetadataState {
  memories: CortexCustomMemory[];
  pinnedNodeIds: string[];
  mutedNodeIds: string[];
  customLinks: Array<{ source: string; target: string; label?: string }>;
}

export interface CortexGraphNode {
  id: string;
  kind: CortexNodeKind;
  title: string;
  subtitle?: string;
  content: string;
  tags: string[];
  pinned: boolean;
  orbit: CortexOrbitTier;
  /** 0.2 .. 1.0 visual energy / recency */
  strength: number;
  tokens: number;
  updatedAt: number;
  editable: boolean;
  sourceLabel: string;
  /** Optional jump targets */
  sessionId?: string;
  taskId?: string;
  filePath?: string;
}

export interface CortexGraphEdge {
  id: string;
  source: string;
  target: string;
  kind: 'core' | 'semantic' | 'dependency' | 'manual';
  label?: string;
  weight: number;
}

export interface CortexGraphData {
  nodes: CortexGraphNode[];
  edges: CortexGraphEdge[];
  activeTokens: number;
  pinnedTokens: number;
  totalTokens: number;
  pinnedCount: number;
  countsByKind: Record<CortexNodeKind, number>;
}

export const CORTEX_KIND_META: Record<
  CortexNodeKind,
  { label: string; shortLabel: string; color: string; description: string }
> = {
  nucleus: {
    label: 'Project Core',
    shortLabel: 'Core',
    color: 'var(--accent)',
    description: 'Central project identity and active context nucleus',
  },
  decision: {
    label: 'Decision',
    shortLabel: 'Decision',
    color: '#a78bfa',
    description: 'Architectural choice or trade-off the agent must respect',
  },
  convention: {
    label: 'Convention',
    shortLabel: 'Convention',
    color: '#38bdf8',
    description: 'Coding standard, naming rule, or workflow pattern',
  },
  fact: {
    label: 'Fact & Context',
    shortLabel: 'Fact',
    color: '#34d399',
    description: 'Domain knowledge, API detail, or system behavior',
  },
  constraint: {
    label: 'Constraint',
    shortLabel: 'Constraint',
    color: '#fb7185',
    description: 'Hard boundary, security rule, or non-negotiable limit',
  },
  rule: {
    label: 'Instruction',
    shortLabel: 'Rule',
    color: '#f59e0b',
    description: 'Shared project instructions or .eay/rules.md directive',
  },
  file: {
    label: 'Active File',
    shortLabel: 'File',
    color: '#60a5fa',
    description: 'Modified or frequently referenced workspace file',
  },
  task: {
    label: 'Task',
    shortLabel: 'Task',
    color: '#c084fc',
    description: 'Active project ticket linked to workspace context',
  },
  session: {
    label: 'Session',
    shortLabel: 'Session',
    color: '#94a3b8',
    description: 'Recent episodic conversation memory',
  },
};

export function estimateTokens(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return Math.max(8, Math.ceil(clean.length / 4));
}

export function readCortexFromMetadata(
  metadata?: Record<string, unknown> | null
): CortexMetadataState {
  const raw = (metadata?.cortex || {}) as Partial<CortexMetadataState>;
  return {
    memories: Array.isArray(raw.memories)
      ? raw.memories.filter(
          (m): m is CortexCustomMemory =>
            Boolean(m && typeof m.id === 'string' && typeof m.title === 'string')
        )
      : [],
    pinnedNodeIds: Array.isArray(raw.pinnedNodeIds)
      ? raw.pinnedNodeIds.filter((x): x is string => typeof x === 'string')
      : [],
    mutedNodeIds: Array.isArray(raw.mutedNodeIds)
      ? raw.mutedNodeIds.filter((x): x is string => typeof x === 'string')
      : [],
    customLinks: Array.isArray(raw.customLinks)
      ? raw.customLinks.filter(
          (l): l is { source: string; target: string; label?: string } =>
            Boolean(l && typeof l.source === 'string' && typeof l.target === 'string')
        )
      : [],
  };
}

export function mergeCortexIntoMetadata(
  metadata: Record<string, unknown> | undefined | null,
  cortex: CortexMetadataState
): Record<string, unknown> {
  return {
    ...(metadata || {}),
    cortex,
  };
}

/**
 * Parses markdown sections (`## Heading`) from `.eay/memory.md` into structured memory nodes.
 */
export function parseMemoryMarkdownSections(markdown: string): CortexCustomMemory[] {
  const clean = markdown.trim();
  if (!clean) return [];

  const lines = clean.replace(/\r\n/g, '\n').split('\n');
  const sections: Array<{ title: string; bodyLines: string[] }> = [];
  let current: { title: string; bodyLines: string[] } | null = null;

  for (const line of lines) {
    const h2 = line.match(/^#{2,3}\s+(.+)$/);
    if (h2) {
      if (current && (current.title || current.bodyLines.join('').trim())) {
        sections.push(current);
      }
      current = { title: h2[1].trim(), bodyLines: [] };
      continue;
    }
    if (line.match(/^#\s+/)) continue; // skip top-level doc title
    if (!current) {
      if (line.trim()) {
        current = { title: 'Workspace Memory', bodyLines: [line] };
      }
    } else {
      current.bodyLines.push(line);
    }
  }
  if (current && (current.title || current.bodyLines.join('').trim())) {
    sections.push(current);
  }

  return sections.map((sec, idx) => {
    const body = sec.bodyLines.join('\n').trim();
    const rawTitle = sec.title;
    const pinned = /\[pinned\]/i.test(rawTitle) || /\[pinned\]/i.test(body);
    const title = rawTitle.replace(/\s*\[(?:pinned|decision|convention|fact|constraint)\]\s*/gi, '').trim();

    let kind: CortexCustomMemory['kind'] = 'fact';
    if (/\[decision\]|decision|arch|adr/i.test(rawTitle)) kind = 'decision';
    else if (/\[convention\]|convention|style|pattern|guideline/i.test(rawTitle)) kind = 'convention';
    else if (/\[constraint\]|constraint|security|never|limit|rule/i.test(rawTitle)) kind = 'constraint';

    const tagMatches = Array.from(body.matchAll(/(?:^|\s)#([a-zA-Z0-9_-]{2,24})/g)).map((m) =>
      m[1].toLowerCase()
    );

    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 28);

    return {
      id: `mem_md_${idx}_${slug || 'note'}`,
      kind,
      title: title || `Memory ${idx + 1}`,
      content: body,
      tags: Array.from(new Set(tagMatches)),
      pinned,
      strength: pinned ? 1 : 0.82,
      linkedIds: [],
      updatedAt: Date.now(),
    };
  });
}

/**
 * Compiles Cortex memories into clean, agent-ready `.eay/memory.md` Markdown.
 */
export function compileCortexToMarkdown(
  projectName: string,
  nodes: CortexGraphNode[]
): string {
  const memoryNodes = nodes.filter(
    (n) =>
      n.kind === 'decision' ||
      n.kind === 'convention' ||
      n.kind === 'fact' ||
      n.kind === 'constraint'
  );

  const sorted = [...memoryNodes].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.strength - a.strength;
  });

  const lines: string[] = [`# ${projectName} — Project Cortex Memory`, ''];
  if (sorted.length === 0) {
    lines.push('_No curated memories yet. Capture architectural decisions, conventions, or constraints in Project Cortex._');
    return lines.join('\n');
  }

  for (const node of sorted) {
    const badges = [`[${node.kind}]`, ...(node.pinned ? ['[pinned]'] : [])].join(' ');
    lines.push(`## ${node.title} ${badges}`);
    if (node.content.trim()) {
      lines.push(node.content.trim());
    }
    if (node.tags.length > 0) {
      lines.push('');
      lines.push(node.tags.map((t) => `#${t}`).join(' '));
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

export function createStarterCortexMemories(projectName: string): CortexCustomMemory[] {
  const now = Date.now();
  return [
    {
      id: `mem_seed_arch_${now}`,
      kind: 'decision',
      title: 'Core Architecture & Boundaries',
      content: `Keep business logic and data transformations for ${projectName} inside modular TypeScript helpers, separated cleanly from presentational UI components.`,
      tags: ['architecture', 'modularity'],
      pinned: true,
      strength: 1,
      linkedIds: [],
      updatedAt: now,
    },
    {
      id: `mem_seed_conv_${now}`,
      kind: 'convention',
      title: 'Code Quality & Verification Loop',
      content: 'Prefer strict types without `any`, reuse existing design-system tokens, and verify typecheck + targeted unit tests before shipping changes.',
      tags: ['typescript', 'testing'],
      pinned: true,
      strength: 0.94,
      linkedIds: [],
      updatedAt: now,
    },
    {
      id: `mem_seed_constraint_${now}`,
      kind: 'constraint',
      title: 'Security & Secret Hygiene',
      content: 'Never hardcode API keys, tokens, or credentials in client code. Always route privileged calls through authenticated gateway endpoints.',
      tags: ['security', 'auth'],
      pinned: true,
      strength: 0.96,
      linkedIds: [],
      updatedAt: now,
    },
    {
      id: `mem_seed_fact_${now}`,
      kind: 'fact',
      title: 'Agent Context Injection Strategy',
      content: 'Pinned memories sit in the inner Cortex orbit and are compiled into `.eay/memory.md` so every new session starts with consistent project context.',
      tags: ['context', 'memory'],
      pinned: false,
      strength: 0.78,
      linkedIds: [],
      updatedAt: now,
    },
  ];
}

export interface BuildCortexGraphInput {
  project: GatewayProject;
  memoryMarkdown?: string;
  detail?: GatewayProjectDetail | null;
  footprint?: GatewayProjectFootprint | null;
  tasks?: ProjectTaskRecord[];
  localSessions?: WorkspaceSession[];
  gitChanges?: ProjectChangeRecord[];
}

/**
 * Fuses real project signals (memories, instructions, tasks, sessions, changed files)
 * into a unified semantic graph with automatic cross-entity link inference.
 */
export function buildCortexGraph(input: BuildCortexGraphInput): CortexGraphData {
  const {
    project,
    memoryMarkdown = '',
    detail,
    footprint,
    tasks = [],
    localSessions = [],
    gitChanges = [],
  } = input;

  const metaState = readCortexFromMetadata(project.metadata);
  const pinnedSet = new Set(metaState.pinnedNodeIds);
  const mutedSet = new Set(metaState.mutedNodeIds);

  const nodes: CortexGraphNode[] = [];
  const edges: CortexGraphEdge[] = [];
  const edgeKeys = new Set<string>();

  const addEdge = (
    source: string,
    target: string,
    kind: CortexGraphEdge['kind'],
    weight = 1,
    label?: string
  ) => {
    if (source === target) return;
    const key =
      kind === 'dependency' || kind === 'core'
        ? `${source}->${target}`
        : [source, target].sort().join('<->');
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ id: `${source}__${target}`, source, target, kind, weight, label });
  };

  // 1. Central Project Nucleus
  const nucleusId = `nucleus:${project.id}`;
  nodes.push({
    id: nucleusId,
    kind: 'nucleus',
    title: project.name,
    subtitle: project.root || 'Workspace Project',
    content:
      project.instructions?.trim() ||
      `Central context nucleus for ${project.name}. Pin critical memories to anchor them into active agent context.`,
    tags: [],
    pinned: true,
    orbit: 'core',
    strength: 1,
    tokens: estimateTokens(project.name + ' ' + (project.root || '')),
    updatedAt: Date.now(),
    editable: false,
    sourceLabel: 'Project Core',
  });

  // 2. Shared Project Instructions
  if (project.instructions?.trim() && !mutedSet.has('rule:instructions')) {
    const pinned = !mutedSet.has('rule:instructions');
    nodes.push({
      id: 'rule:instructions',
      kind: 'rule',
      title: 'Shared Project Instructions',
      subtitle: 'Always injected',
      content: project.instructions.trim(),
      tags: ['instructions', 'system'],
      pinned,
      orbit: 'pinned',
      strength: 0.98,
      tokens: estimateTokens(project.instructions),
      updatedAt: Date.now(),
      editable: false,
      sourceLabel: 'Project Settings',
    });
    addEdge(nucleusId, 'rule:instructions', 'core', 1.2, 'governs');
  }

  // 3. `.eay/rules.md` footprint indicator if present
  if (footprint?.has_rules && !mutedSet.has('rule:eay_rules')) {
    nodes.push({
      id: 'rule:eay_rules',
      kind: 'rule',
      title: '.eay/rules.md',
      subtitle: `${footprint.rules_bytes ?? 0} bytes on disk`,
      content: `Workspace rules file synced at ${footprint.path}/rules.md.`,
      tags: ['rules', 'workspace'],
      pinned: true,
      orbit: 'pinned',
      strength: 0.92,
      tokens: Math.max(24, Math.ceil((footprint.rules_bytes || 120) / 4)),
      updatedAt: Date.now(),
      editable: false,
      sourceLabel: '.eay/rules.md',
      filePath: '.eay/rules.md',
    });
    addEdge(nucleusId, 'rule:eay_rules', 'core', 1.1, 'rules');
  }

  // 4. Curated Cortex Memories (metadata + parsed .eay/memory.md deduplicated by title)
  const seenTitles = new Set<string>();
  const combinedMemories: Array<{ item: CortexCustomMemory; sourceLabel: string; editable: boolean }> = [];

  for (const m of metaState.memories) {
    if (mutedSet.has(m.id)) continue;
    seenTitles.add(m.title.trim().toLowerCase());
    combinedMemories.push({ item: m, sourceLabel: 'Project Cortex', editable: true });
  }

  const parsedMd = parseMemoryMarkdownSections(memoryMarkdown);
  for (const mdMem of parsedMd) {
    if (mutedSet.has(mdMem.id)) continue;
    if (seenTitles.has(mdMem.title.trim().toLowerCase())) continue;
    seenTitles.add(mdMem.title.trim().toLowerCase());
    combinedMemories.push({ item: mdMem, sourceLabel: '.eay/memory.md', editable: true });
  }

  for (const { item, sourceLabel, editable } of combinedMemories) {
    const isPinned = item.pinned || pinnedSet.has(item.id);
    nodes.push({
      id: item.id,
      kind: item.kind,
      title: item.title,
      subtitle: item.tags.length > 0 ? item.tags.slice(0, 2).map((t) => `#${t}`).join(' ') : undefined,
      content: item.content,
      tags: item.tags,
      pinned: isPinned,
      orbit: isPinned ? 'pinned' : 'working',
      strength: isPinned ? Math.max(0.9, item.strength) : Math.max(0.45, item.strength),
      tokens: estimateTokens(item.title + '\n' + item.content),
      updatedAt: item.updatedAt,
      editable,
      sourceLabel,
    });
    addEdge(nucleusId, item.id, 'core', isPinned ? 1.15 : 0.75);
  }

  // 5. Active Project Tasks (prioritize active / in_review / ready frontier up to 10 nodes)
  const activeTasks = [...tasks]
    .filter((t) => t.status !== 'cancelled' && !mutedSet.has(`task:${t.id}`))
    .sort((a, b) => {
      const score = (t: ProjectTaskRecord) =>
        t.active_run_id ? 5 : t.status === 'in_review' ? 4 : t.status === 'in_progress' ? 3 : t.status === 'ready' ? 2 : t.status === 'backlog' ? 1 : 0;
      return score(b) - score(a) || b.updated_at - a.updated_at;
    })
    .slice(0, 10);

  for (const task of activeTasks) {
    const nodeId = `task:${task.id}`;
    const isPinned = pinnedSet.has(nodeId) || Boolean(task.active_run_id);
    const isDone = task.status === 'done';
    nodes.push({
      id: nodeId,
      kind: 'task',
      title: `${task.key}: ${task.title}`,
      subtitle: task.is_blocked ? 'Blocked' : task.status.replace('_', ' '),
      content: task.description || `Status: ${task.status} · Priority: ${task.priority}`,
      tags: [...task.labels, ...(task.target_repo ? [task.target_repo] : [])],
      pinned: isPinned,
      orbit: isPinned ? 'pinned' : isDone ? 'episodic' : 'working',
      strength: isPinned ? 0.95 : isDone ? 0.42 : 0.76,
      tokens: estimateTokens(task.title + '\n' + task.description),
      updatedAt: (task.updated_at || 1) * 1000,
      editable: false,
      sourceLabel: `Task ${task.key}`,
      taskId: task.id,
    });
    addEdge(nucleusId, nodeId, 'core', 0.65);
  }

  // Link task DAG dependencies inside Cortex too
  const includedTaskIds = new Set(activeTasks.map((t) => t.id));
  for (const task of activeTasks) {
    for (const blockerId of task.blocked_by) {
      if (includedTaskIds.has(blockerId)) {
        addEdge(`task:${blockerId}`, `task:${task.id}`, 'dependency', 1.1, 'blocks');
      }
    }
  }

  // 6. Active Working Tree Files (up to 8 changed files)
  const activeFiles = (gitChanges || [])
    .filter((f) => !mutedSet.has(`file:${f.path}`))
    .slice(0, 8);

  for (const f of activeFiles) {
    const nodeId = `file:${f.path}`;
    const shortName = f.path.split('/').pop() || f.path;
    const isPinned = pinnedSet.has(nodeId);
    nodes.push({
      id: nodeId,
      kind: 'file',
      title: shortName,
      subtitle: f.path,
      content: `Modified file (${f.status}) in working tree: \`${f.path}\`${
        f.added || f.removed ? ` (+${f.added || 0} / -${f.removed || 0})` : ''
      }`,
      tags: [f.path.split('.').pop()?.toLowerCase() || 'file', ...(f.repo ? [f.repo] : [])],
      pinned: isPinned,
      orbit: isPinned ? 'pinned' : 'working',
      strength: isPinned ? 0.92 : 0.72,
      tokens: Math.max(32, Math.min(480, ((f.added || 20) + (f.removed || 10)) * 5)),
      updatedAt: f.updatedAt || Date.now(),
      editable: false,
      sourceLabel: 'Git Working Tree',
      filePath: f.path,
    });
    addEdge(nucleusId, nodeId, 'core', 0.6);
  }

  // 7. Recent Episodic Chat Sessions (up to 6 most recent)
  const sessionItems: Array<{ id: string; title: string; updatedAt: number; subtitle: string; summary: string }> = [];
  const seenSessionIds = new Set<string>();

  for (const s of [...localSessions].sort((a, b) => b.updatedAt - a.updatedAt)) {
    if (seenSessionIds.has(s.id) || mutedSet.has(`session:${s.id}`)) continue;
    seenSessionIds.add(s.id);
    const lastUserMsg = [...s.messages].reverse().find((m) => m.role === 'user')?.content || '';
    sessionItems.push({
      id: s.id,
      title: s.title || 'Untitled session',
      updatedAt: s.updatedAt,
      subtitle: `${s.mode} · ${s.messages.length} msgs`,
      summary: lastUserMsg
        ? `Latest prompt: ${lastUserMsg.slice(0, 260)}`
        : `${s.messages.length} messages in ${s.mode} mode (${s.model}).`,
    });
  }

  for (const gs of detail?.sessions || []) {
    if (seenSessionIds.has(gs.id) || mutedSet.has(`session:${gs.id}`)) continue;
    seenSessionIds.add(gs.id);
    const msgCount = gs.message_count ?? gs.messages_count ?? gs.messages ?? 0;
    sessionItems.push({
      id: gs.id,
      title: gs.title || 'Gateway session',
      updatedAt: (gs.updated_at || 0) * 1000 || Date.now(),
      subtitle: `${gs.owner || 'agent'} · ${msgCount} msgs`,
      summary: `Gateway episodic session (${msgCount} messages).`,
    });
  }

  const now = Date.now();
  for (const s of sessionItems.slice(0, 6)) {
    const nodeId = `session:${s.id}`;
    const ageHours = Math.max(0, (now - s.updatedAt) / 3_600_000);
    const recency = Math.max(0.32, Math.min(0.88, 1 - ageHours / 168));
    const isPinned = pinnedSet.has(nodeId);
    nodes.push({
      id: nodeId,
      kind: 'session',
      title: s.title,
      subtitle: s.subtitle,
      content: s.summary,
      tags: ['episodic'],
      pinned: isPinned,
      orbit: isPinned ? 'pinned' : 'episodic',
      strength: isPinned ? 0.9 : recency,
      tokens: estimateTokens(s.title + '\n' + s.summary),
      updatedAt: s.updatedAt,
      editable: false,
      sourceLabel: 'Episodic Chat',
      sessionId: s.id,
    });
    addEdge(nucleusId, nodeId, 'core', 0.45);
  }

  // 8. Automatic Semantic Cross-Links (shared tags or explicit filename/keyword references)
  const nonNucleus = nodes.filter((n) => n.kind !== 'nucleus');
  const nodeIdSet = new Set(nodes.map((n) => n.id));

  for (let i = 0; i < nonNucleus.length; i += 1) {
    const a = nonNucleus[i];
    const aText = `${a.title} ${a.content}`.toLowerCase();
    for (let j = i + 1; j < nonNucleus.length; j += 1) {
      const b = nonNucleus[j];
      // Shared non-generic tags
      const sharedTags = a.tags.filter(
        (t) => t !== 'episodic' && t !== 'file' && b.tags.includes(t)
      );
      if (sharedTags.length > 0) {
        addEdge(a.id, b.id, 'semantic', 0.9, `#${sharedTags[0]}`);
        continue;
      }
      // File mention inside memory/task/rule
      if (b.kind === 'file' && b.title.length >= 4 && aText.includes(b.title.toLowerCase())) {
        addEdge(a.id, b.id, 'semantic', 1.0, 'references');
      } else if (
        a.kind === 'file' &&
        a.title.length >= 4 &&
        `${b.title} ${b.content}`.toLowerCase().includes(a.title.toLowerCase())
      ) {
        addEdge(b.id, a.id, 'semantic', 1.0, 'references');
      }
    }
  }

  // 9. Explicit Manual Synaptic Links (from custom memories & customLinks)
  for (const m of metaState.memories) {
    if (!nodeIdSet.has(m.id)) continue;
    for (const targetId of m.linkedIds || []) {
      if (nodeIdSet.has(targetId)) {
        addEdge(m.id, targetId, 'manual', 1.25, 'linked');
      }
    }
  }
  for (const link of metaState.customLinks) {
    if (nodeIdSet.has(link.source) && nodeIdSet.has(link.target)) {
      addEdge(link.source, link.target, 'manual', 1.25, link.label || 'linked');
    }
  }

  // 10. Compute Token Budget & Kind Counts
  const countsByKind: Record<CortexNodeKind, number> = {
    nucleus: 0,
    decision: 0,
    convention: 0,
    fact: 0,
    constraint: 0,
    rule: 0,
    file: 0,
    task: 0,
    session: 0,
  };

  let pinnedTokens = 0;
  let activeTokens = 0;
  let totalTokens = 0;
  let pinnedCount = 0;

  for (const n of nodes) {
    countsByKind[n.kind] += 1;
    if (n.kind === 'nucleus') continue;
    totalTokens += n.tokens;
    if (n.pinned) {
      pinnedTokens += n.tokens;
      activeTokens += n.tokens;
      pinnedCount += 1;
    } else if (n.orbit === 'working') {
      activeTokens += n.tokens;
    }
  }

  return {
    nodes,
    edges,
    activeTokens,
    pinnedTokens,
    totalTokens,
    pinnedCount,
    countsByKind,
  };
}
