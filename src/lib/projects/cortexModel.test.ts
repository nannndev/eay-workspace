import { describe, expect, it } from 'vitest';
import {
  buildCortexGraph,
  compileCortexToMarkdown,
  createStarterCortexMemories,
  estimateTokens,
  mergeCortexIntoMetadata,
  parseMemoryMarkdownSections,
  readCortexFromMetadata,
} from './cortexModel';
import type { GatewayProject, WorkspaceSession } from '../../types/gateway';
import type { ProjectTaskRecord } from '../../types/tasks';

function makeProject(overrides: Partial<GatewayProject> = {}): GatewayProject {
  return {
    id: 'proj_alpha',
    name: 'Alpha Engine',
    root: '/workspace/alpha',
    instructions: 'Always run strict TypeScript checks before merging.',
    metadata: {},
    ...overrides,
  };
}

describe('cortexModel', () => {
  it('estimates tokens cleanly for empty and non-empty text', () => {
    expect(estimateTokens('   ')).toBe(0);
    expect(estimateTokens('hi')).toBe(8);
    expect(estimateTokens('a'.repeat(100))).toBe(25);
  });

  it('round-trips cortex metadata without clobbering sibling keys', () => {
    const starter = createStarterCortexMemories('Alpha Engine');
    const merged = mergeCortexIntoMetadata(
      { defaults: { model: 'claude' } },
      {
        memories: starter,
        pinnedNodeIds: ['file:src/App.tsx'],
        mutedNodeIds: ['session:s_old'],
        customLinks: [{ source: starter[0].id, target: starter[1].id, label: 'enforces' }],
      }
    );

    expect(merged.defaults).toEqual({ model: 'claude' });
    const parsed = readCortexFromMetadata(merged);
    expect(parsed.memories).toHaveLength(4);
    expect(parsed.pinnedNodeIds).toEqual(['file:src/App.tsx']);
    expect(parsed.mutedNodeIds).toEqual(['session:s_old']);
    expect(parsed.customLinks).toHaveLength(1);
  });

  it('parses markdown sections with kinds, pinned flag, and semantic #tags', () => {
    const md = [
      '# Alpha Engine — Project Cortex Memory',
      '',
      '## Use PKCE Auth [decision] [pinned]',
      'All OAuth flows use PKCE and HttpOnly cookies. #auth #security',
      '',
      '## Naming Convention [convention]',
      'Keep hooks under src/hooks with camelCase names. #react',
      '',
      '## Never commit secrets [constraint]',
      'Do not store raw tokens in localStorage. #security',
    ].join('\n');

    const parsed = parseMemoryMarkdownSections(md);
    expect(parsed).toHaveLength(3);
    expect(parsed[0]).toMatchObject({
      title: 'Use PKCE Auth',
      kind: 'decision',
      pinned: true,
      tags: ['auth', 'security'],
    });
    expect(parsed[1]).toMatchObject({
      title: 'Naming Convention',
      kind: 'convention',
      pinned: false,
      tags: ['react'],
    });
    expect(parsed[2]).toMatchObject({
      title: 'Never commit secrets',
      kind: 'constraint',
      tags: ['security'],
    });
  });

  it('compiles curated memories to markdown with pinned memories ordered first', () => {
    const project = makeProject({
      metadata: {
        cortex: {
          memories: [
            {
              id: 'm1',
              kind: 'fact',
              title: 'Secondary Fact',
              content: 'Background context.',
              tags: ['notes'],
              pinned: false,
              strength: 0.7,
              linkedIds: [],
              updatedAt: 1000,
            },
            {
              id: 'm2',
              kind: 'constraint',
              title: 'Zero Plaintext Secrets',
              content: 'Route secrets through server env.',
              tags: ['security'],
              pinned: true,
              strength: 1,
              linkedIds: [],
              updatedAt: 2000,
            },
          ],
          pinnedNodeIds: [],
          mutedNodeIds: [],
          customLinks: [],
        },
      },
    });

    const graph = buildCortexGraph({ project });
    const compiled = compileCortexToMarkdown(project.name, graph.nodes);

    const pinnedIdx = compiled.indexOf('## Zero Plaintext Secrets [constraint] [pinned]');
    const unpinnedIdx = compiled.indexOf('## Secondary Fact [fact]');
    expect(pinnedIdx).toBeGreaterThan(-1);
    expect(unpinnedIdx).toBeGreaterThan(pinnedIdx);
    expect(compiled).toContain('#security');
  });

  it('fuses memories, tasks, files, and sessions with automatic semantic + DAG edges', () => {
    const tasks: ProjectTaskRecord[] = [
      {
        id: 't1',
        project_id: 'proj_alpha',
        seq_num: 1,
        key: 'ALP-1',
        title: 'Harden auth middleware',
        description: 'Touch authClient.ts before release.',
        acceptance_criteria: [],
        status: 'in_progress',
        priority: 'high',
        labels: ['auth'],
        assignee_kind: 'none',
        skills: [],
        position: 1,
        created_by: 'user',
        blocked_by: [],
        blocks: ['t2'],
        is_blocked: false,
        created_at: 100,
        updated_at: 200,
      },
      {
        id: 't2',
        project_id: 'proj_alpha',
        seq_num: 2,
        key: 'ALP-2',
        title: 'Ship login screen',
        description: 'Depends on auth middleware.',
        acceptance_criteria: [],
        status: 'ready',
        priority: 'medium',
        labels: ['ui'],
        assignee_kind: 'none',
        skills: [],
        position: 2,
        created_by: 'user',
        blocked_by: ['t1'],
        blocks: [],
        is_blocked: true,
        created_at: 110,
        updated_at: 210,
      },
    ];

    const localSessions: WorkspaceSession[] = [
      {
        id: 'sess_1',
        title: 'Debugging PKCE flow',
        projectId: 'proj_alpha',
        teamId: null,
        mode: 'vibe',
        model: 'claude',
        skills: [],
        mcpServers: [],
        reasoningEffort: 'medium',
        redactSecrets: true,
        maxContextChars: 120000,
        temperature: 0.4,
        artifacts: [],
        activeArtifactId: null,
        messages: [
          {
            id: 'msg_1',
            role: 'user',
            content: 'Check authClient.ts token refresh',
            createdAt: Date.now(),
          },
        ],
        createdAt: Date.now() - 10_000,
        updatedAt: Date.now(),
      },
    ];

    const project = makeProject({
      metadata: {
        cortex: {
          memories: [
            {
              id: 'mem_auth',
              kind: 'decision',
              title: 'OAuth PKCE',
              content: 'Token rotation lives in authClient.ts',
              tags: ['auth'],
              pinned: true,
              strength: 1,
              linkedIds: [],
              updatedAt: Date.now(),
            },
          ],
          pinnedNodeIds: [],
          mutedNodeIds: [],
          customLinks: [],
        },
      },
    });

    const graph = buildCortexGraph({
      project,
      tasks,
      localSessions,
      gitChanges: [
        {
          path: 'src/lib/authClient.ts',
          status: 'M',
          source: 'git',
          added: 42,
          removed: 10,
        },
      ],
      footprint: {
        path: '/workspace/alpha/.eay',
        exists: true,
        has_rules: true,
        has_memory: false,
        rules_bytes: 240,
        sessions_count: 1,
        sessions: [],
        gitignore_configured: true,
      },
    });

    const nodeIds = new Set(graph.nodes.map((n) => n.id));
    expect(nodeIds.has('nucleus:proj_alpha')).toBe(true);
    expect(nodeIds.has('rule:instructions')).toBe(true);
    expect(nodeIds.has('rule:eay_rules')).toBe(true);
    expect(nodeIds.has('mem_auth')).toBe(true);
    expect(nodeIds.has('task:t1')).toBe(true);
    expect(nodeIds.has('task:t2')).toBe(true);
    expect(nodeIds.has('file:src/lib/authClient.ts')).toBe(true);
    expect(nodeIds.has('session:sess_1')).toBe(true);

    // Task DAG dependency edge
    expect(
      graph.edges.some(
        (e) => e.kind === 'dependency' && e.source === 'task:t1' && e.target === 'task:t2'
      )
    ).toBe(true);

    // Automatic semantic #auth tag link between mem_auth and task:t1
    expect(
      graph.edges.some(
        (e) =>
          e.kind === 'semantic' &&
          ((e.source === 'mem_auth' && e.target === 'task:t1') ||
            (e.source === 'task:t1' && e.target === 'mem_auth'))
      )
    ).toBe(true);

    // Automatic file reference link to authClient.ts
    expect(
      graph.edges.some(
        (e) =>
          e.kind === 'semantic' &&
          e.label === 'references' &&
          (e.source === 'file:src/lib/authClient.ts' ||
            e.target === 'file:src/lib/authClient.ts')
      )
    ).toBe(true);

    expect(graph.pinnedTokens).toBeGreaterThan(0);
    expect(graph.activeTokens).toBeGreaterThanOrEqual(graph.pinnedTokens);
    expect(graph.totalTokens).toBeGreaterThanOrEqual(graph.activeTokens);
  });
});
