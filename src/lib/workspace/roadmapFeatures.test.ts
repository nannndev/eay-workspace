import { describe, expect, it } from 'vitest';
import { parseAnsi, stripAnsi } from './text/ansiParser';
import {
  collectLinkedSkills,
  parseAgentPack,
  serializeAgentPackJson,
  serializeAgentPackMarkdown,
} from '../agents/agentBundle';
import {
  DEFAULT_BATTLE_URL,
  buildBattleAgentUrl,
  buildBattlePromptUrl,
  normalizeBattleBaseUrl,
} from './battleLink';
import { extractCommandRuns } from '../../components/workspace/terminal/CommandOutputDrawer';
import { GatewayAgent, GatewayEvent, GatewaySkill } from '../../types/gateway';

describe('ANSI parser & inline terminal extractor', () => {
  it('parses standard, bold, 256-color, and 24-bit RGB SGR sequences', () => {
    const sample =
      '\x1b[1;32mPASS\x1b[0m \x1b[38;5;208mwarn\x1b[0m \x1b[38;2;10;20;30mrgb\x1b[0m';
    const spans = parseAnsi(sample);
    expect(spans).toHaveLength(5);
    expect(spans[0].text).toBe('PASS');
    expect(spans[0].style.bold).toBe(true);
    expect(spans[0].style.color).toBeDefined();
    expect(spans[2].text).toBe('warn');
    expect(spans[2].style.color).toBeDefined();
    expect(spans[4].text).toBe('rgb');
    expect(spans[4].style.color).toBe('rgb(10, 20, 30)');
  });

  it('strips SGR and OSC escape sequences cleanly', () => {
    const raw = '\x1b]0;Window Title\x07\x1b[31mError:\x1b[0m failed\x1b[2K';
    expect(stripAnsi(raw)).toBe('Error: failed');
  });

  it('extracts and merges eay_project/run_command events', () => {
    const events: GatewayEvent[] = [
      {
        id: 'ev-1',
        phase: 'calling_tool',
        tool: 'eay_project/run_command',
        meta: { command: 'npm test', cwd: '/repo' },
      },
      {
        id: 'ev-1',
        phase: 'completed',
        tool: 'eay_project/run_command',
        meta: {
          command: 'npm test',
          stdout: '\x1b[32m14 passed\x1b[0m',
          exit_code: 0,
          duration_ms: 820,
        },
      },
    ];
    const runs = extractCommandRuns(events, false);
    expect(runs).toHaveLength(1);
    expect(runs[0].command).toBe('npm test');
    expect(runs[0].cwd).toBe('/repo');
    expect(runs[0].status).toBe('ok');
    expect(runs[0].exitCode).toBe(0);
    expect(runs[0].durationMs).toBe(820);
    expect(stripAnsi(runs[0].stdout)).toBe('14 passed');
  });
});

describe('Portable Agent & Skill Pack serializer / parser', () => {
  const sampleAgent: GatewayAgent = {
    name: 'reviewer',
    description: 'Security & diff reviewer',
    model: 'auto/reasoning',
    personality: 'Audit diffs carefully.',
    temperature: 0.1,
    skills: ['security-audit'],
    mcp: ['github'],
    tool_policy: { mode: 'read_only', approval: 'auto' },
    enabled: true,
  };

  const sampleSkills: GatewaySkill[] = [
    {
      name: 'security-audit',
      description: 'OWASP checklist',
      prompt: 'Check for injection:\n```ts\nconst ok = true;\n```',
      enabled: true,
    },
    {
      name: 'unused-skill',
      prompt: 'Unrelated helper.',
      enabled: true,
    },
  ];

  it('collects only skills linked to target agents', () => {
    const linked = collectLinkedSkills([sampleAgent], sampleSkills);
    expect(linked.map((s) => s.name)).toEqual(['security-audit']);
  });

  it('round-trips portable JSON packs losslessly', () => {
    const json = serializeAgentPackJson([sampleAgent], [sampleSkills[0]], 'audit-pack');
    const parsed = parseAgentPack(json);
    expect(parsed.detectedFormat).toBe('json-pack');
    expect(parsed.agents).toHaveLength(1);
    expect(parsed.agents[0].name).toBe('reviewer');
    expect(parsed.skills).toHaveLength(1);
    expect(parsed.skills[0].prompt).toBe(sampleSkills[0].prompt);
  });

  it('round-trips portable Markdown packs including nested fenced code blocks', () => {
    const md = serializeAgentPackMarkdown([sampleAgent], [sampleSkills[0]], 'Audit Pack');
    const parsed = parseAgentPack(md);
    expect(parsed.detectedFormat).toBe('markdown-pack');
    expect(parsed.agents).toHaveLength(1);
    expect(parsed.agents[0].tool_policy?.mode).toBe('read_only');
    expect(parsed.skills).toHaveLength(1);
    expect(parsed.skills[0].name).toBe('security-audit');
    expect(parsed.skills[0].prompt).toBe(sampleSkills[0].prompt);
  });

  it('imports standalone SKILL.md frontmatter documents', () => {
    const skillMd = `---\nname: rust-idioms\ndescription: Clean Rust patterns\n---\nPrefer Result over unwrap().`;
    const parsed = parseAgentPack(skillMd);
    expect(parsed.detectedFormat).toBe('skill-md');
    expect(parsed.agents).toHaveLength(0);
    expect(parsed.skills).toHaveLength(1);
    expect(parsed.skills[0].name).toBe('rust-idioms');
    expect(parsed.skills[0].prompt).toBe('Prefer Result over unwrap().');
  });
});

describe('eay-battle deep links', () => {
  it('normalizes empty and scheme-less URLs', () => {
    expect(normalizeBattleBaseUrl('')).toBe(DEFAULT_BATTLE_URL);
    expect(normalizeBattleBaseUrl('battle.example.com/')).toBe('http://battle.example.com');
    expect(normalizeBattleBaseUrl('https://battle.supra.dev///')).toBe('https://battle.supra.dev');
  });

  it('builds prompt comparison URLs with model, mode, skills, and gateway', () => {
    const url = new URL(
      buildBattlePromptUrl({
        battleUrl: 'https://battle.local',
        gatewayUrl: 'http://127.0.0.1:20129',
        prompt: 'Compare Rust vs Go concurrency',
        model: 'auto/coding',
        mode: 'research',
        skills: ['perf', 'systems'],
        temperature: 0.3,
      })
    );
    expect(url.origin).toBe('https://battle.local');
    expect(url.searchParams.get('source')).toBe('eay-workspace');
    expect(url.searchParams.get('prompt')).toBe('Compare Rust vs Go concurrency');
    expect(url.searchParams.get('model')).toBe('auto/coding');
    expect(url.searchParams.get('skills')).toBe('perf,systems');
    expect(url.searchParams.get('gateway')).toBe('http://127.0.0.1:20129');
  });

  it('builds agent profile deep links', () => {
    const agent: GatewayAgent = {
      name: 'architect',
      model: 'cc/auto',
      personality: 'Design resilient systems.',
      skills: ['rfc'],
    };
    const url = new URL(
      buildBattleAgentUrl(agent, {
        battleUrl: 'http://127.0.0.1:5174',
        baseUrl: 'http://127.0.0.1:20129',
      })
    );
    expect(url.searchParams.get('agent')).toBe('agent/architect');
    expect(url.searchParams.get('model')).toBe('cc/auto');
    expect(url.searchParams.get('system')).toBe('Design resilient systems.');
    expect(url.searchParams.get('skills')).toBe('rfc');
  });
});
