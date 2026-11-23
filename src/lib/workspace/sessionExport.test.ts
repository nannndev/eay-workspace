import { describe, expect, it } from 'vitest';
import {
  buildBranchSession,
  buildExportFilename,
  formatSessionAsJson,
  formatSessionAsMarkdown,
  parseImportedSessionJson,
} from './sessionExport';
import { WorkspaceSession } from '../../types/gateway';

function makeSampleSession(): WorkspaceSession {
  return {
    id: 'ws_main_1',
    title: 'Refactor Gateway Routing',
    mode: 'vibe',
    model: 'claude-sonnet-4',
    projectId: 'proj_1',
    teamId: null,
    skills: ['rust-reviewer'],
    mcpServers: ['filesystem'],
    reasoningEffort: 'medium',
    redactSecrets: true,
    maxContextChars: 32000,
    temperature: 0.2,
    messages: [
      {
        id: 'm1',
        role: 'user',
        content: 'How should we structure fallback retries?',
        createdAt: 1700000001000,
      },
      {
        id: 'm2',
        role: 'assistant',
        model: 'claude-sonnet-4',
        content: 'Use a circuit breaker per provider account.',
        reasoning: 'Evaluating exponential backoff vs circuit breaker.',
        createdAt: 1700000005000,
        durationMs: 1200,
        usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        toolEvents: [
          {
            phase: 'tool_call',
            tool: 'read_file',
            meta: { file: 'src/router.rs' },
          },
        ],
      },
      {
        id: 'm3',
        role: 'user',
        content: 'Can we add jitter too?',
        createdAt: 1700000020000,
      },
      {
        id: 'm4',
        role: 'assistant',
        model: 'claude-sonnet-4',
        content: 'Yes, full jitter avoids thundering herds.',
        createdAt: 1700000025000,
        usage: { prompt_tokens: 200, completion_tokens: 80, total_tokens: 280 },
      },
    ],
    artifacts: [
      {
        id: 'art_early',
        title: 'breaker.rs',
        language: 'rust',
        kind: 'code',
        content: 'pub struct Breaker {}',
        updatedAt: 1700000006000,
      },
      {
        id: 'art_late',
        title: 'jitter.rs',
        language: 'rust',
        kind: 'code',
        content: 'pub fn jitter() -> u64 { 42 }',
        updatedAt: 1700000026000,
      },
    ],
    activeArtifactId: 'art_late',
    createdAt: 1700000000000,
    updatedAt: 1700000026000,
  };
}

describe('sessionExport & branching', () => {
  it('forks a session up to a specific message ID without mutating the parent', () => {
    const source = makeSampleSession();
    const branched = buildBranchSession(source, {
      upToMessageId: 'm2',
      existingBranchCount: 0,
    });

    expect(branched.id).not.toBe(source.id);
    expect(branched.title).toBe('Refactor Gateway Routing (Branch 1)');
    expect(branched.parentSessionId).toBe('ws_main_1');
    expect(branched.parentSessionTitle).toBe('Refactor Gateway Routing');
    expect(branched.forkedFromMessageId).toBe('m2');
    expect(branched.forkedAtMessageCount).toBe(2);
    expect(branched.messages.map((m) => m.id)).toEqual(['m1', 'm2']);

    // Only artifacts created up to the fork cutoff timestamp are carried over
    expect(branched.artifacts.map((a) => a.title)).toEqual(['breaker.rs']);
    expect(branched.artifacts[0].id).not.toBe('art_early');

    // Original source remains untouched
    expect(source.messages.length).toBe(4);
    expect(source.artifacts.length).toBe(2);

    // Mutating branch messages does not mutate parent
    branched.messages[0].content = 'Modified in branch';
    expect(source.messages[0].content).toBe('How should we structure fallback retries?');
  });

  it('forks up to a snapshot count and increments branch numbering cleanly', () => {
    const source = makeSampleSession();
    const branch2 = buildBranchSession(source, {
      upToCount: 3,
      existingBranchCount: 1,
    });

    expect(branch2.title).toBe('Refactor Gateway Routing (Branch 2)');
    expect(branch2.messages.length).toBe(3);
    expect(branch2.forkedFromMessageId).toBe('m3');
    expect(branch2.forkedAtMessageCount).toBe(3);
  });

  it('formats Markdown transcript with metadata, lineage, reasoning, tools, and artifacts', () => {
    const source = makeSampleSession();
    const branch = buildBranchSession(source, { upToMessageId: 'm2' });
    const md = formatSessionAsMarkdown(branch, {
      projectName: 'eay-gateway',
      includeReasoning: true,
      includeToolEvents: true,
      includeArtifacts: true,
    });

    expect(md).toContain('# Refactor Gateway Routing (Branch 1)');
    expect(md).toContain('**Project**: eay-gateway');
    expect(md).toContain('**Branch Lineage**: Forked from *Refactor Gateway Routing* at message #2');
    expect(md).toContain('Reasoning trace');
    expect(md).toContain('Evaluating exponential backoff vs circuit breaker.');
    expect(md).toContain('Tool activity (1 events)');
    expect(md).toContain('src/router.rs');
    expect(md).toContain('## Canvas Artifacts');
    expect(md).toContain('### breaker.rs (`code`)');

    const minimalMd = formatSessionAsMarkdown(branch, {
      includeReasoning: false,
      includeToolEvents: false,
      includeArtifacts: false,
    });
    expect(minimalMd).not.toContain('Reasoning trace');
    expect(minimalMd).not.toContain('Tool activity');
    expect(minimalMd).not.toContain('## Canvas Artifacts');
  });

  it('exports structured v2 JSON and round-trips through parseImportedSessionJson', () => {
    const source = makeSampleSession();
    const json = formatSessionAsJson(source, {
      projectName: 'eay-gateway',
      childBranches: [
        {
          id: 'ws_child_1',
          title: 'Refactor Gateway Routing (Branch 1)',
          branchLabel: 'Branch 1',
          forkedFromMessageId: 'm2',
          forkedAtMessageCount: 2,
          messageCount: 2,
        },
      ],
    });

    const parsedEnvelope = JSON.parse(json);
    expect(parsedEnvelope.schema).toBe('eay-workspace/session@v2');
    expect(parsedEnvelope.stats.messageCount).toBe(4);
    expect(parsedEnvelope.stats.totalTokens).toBe(430);
    expect(parsedEnvelope.lineage.childBranches).toHaveLength(1);

    const reimported = parseImportedSessionJson(json);
    expect(reimported).toBeTruthy();
    expect(reimported!.id).not.toBe(source.id);
    expect(reimported!.title).toBe(source.title);
    expect(reimported!.messages).toHaveLength(4);
    expect(reimported!.artifacts).toHaveLength(2);
    expect(parseImportedSessionJson('not valid json')).toBeNull();
  });

  it('sanitizes export filenames cleanly', () => {
    expect(buildExportFilename('API Design (Branch 1)!', 'md')).toBe('api-design-branch-1.md');
    expect(buildExportFilename('   ', 'json')).toBe('chat.json');
  });
});
