import type {
  CortexCustomMemory,
  CortexGraphNode,
  CortexMetadataState,
} from './cortexModel';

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
