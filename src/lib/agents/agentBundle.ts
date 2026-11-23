import { GatewayAgent, GatewaySkill } from '../../types/gateway';

export const AGENT_PACK_FORMAT = 'eay-agent-pack/v1' as const;

export interface PortableAgentPack {
  format: typeof AGENT_PACK_FORMAT;
  exported_at: string;
  name?: string;
  agents: GatewayAgent[];
  skills: GatewaySkill[];
}

export interface ParsedAgentPackResult {
  agents: GatewayAgent[];
  skills: GatewaySkill[];
  warnings: string[];
  detectedFormat: 'json-pack' | 'markdown-pack' | 'single-agent-json' | 'skill-md';
}

function sanitizeAgent(raw: Partial<GatewayAgent>): GatewayAgent | null {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  const out: GatewayAgent = {
    name,
    model: typeof raw.model === 'string' && raw.model.trim() ? raw.model.trim() : 'auto',
    enabled: raw.enabled ?? true,
  };
  if (typeof raw.description === 'string' && raw.description.trim()) {
    out.description = raw.description.trim();
  }
  if (typeof raw.personality === 'string' && raw.personality.trim()) {
    out.personality = raw.personality.trim();
  }
  if (typeof raw.temperature === 'number' && !Number.isNaN(raw.temperature)) {
    out.temperature = raw.temperature;
  }
  if (typeof raw.max_tokens === 'number' && raw.max_tokens > 0) {
    out.max_tokens = raw.max_tokens;
  }
  if (Array.isArray(raw.skills)) {
    out.skills = raw.skills.filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
  }
  if (Array.isArray(raw.mcp)) {
    out.mcp = raw.mcp.filter((m): m is string => typeof m === 'string' && m.trim().length > 0);
  }
  if (raw.tool_policy && typeof raw.tool_policy === 'object') {
    out.tool_policy = { ...raw.tool_policy };
  }
  return out;
}

function sanitizeSkill(raw: Partial<GatewaySkill>): GatewaySkill | null {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const prompt = typeof raw.prompt === 'string' ? raw.prompt.trim() : '';
  if (!name || !prompt) return null;
  return {
    name,
    description: typeof raw.description === 'string' && raw.description.trim()
      ? raw.description.trim()
      : undefined,
    prompt,
    enabled: raw.enabled ?? true,
  };
}

/** Build a clean portable pack containing the requested agents and skills. */
export function createAgentPack(
  agents: GatewayAgent[],
  skills: GatewaySkill[],
  name?: string
): PortableAgentPack {
  return {
    format: AGENT_PACK_FORMAT,
    exported_at: new Date().toISOString(),
    ...(name ? { name } : {}),
    agents: agents
      .map((a) => sanitizeAgent(a))
      .filter((a): a is GatewayAgent => a !== null),
    skills: skills
      .map((s) => sanitizeSkill(s))
      .filter((s): s is GatewaySkill => s !== null),
  };
}

/** Collect all skills referenced by a set of agents. */
export function collectLinkedSkills(
  targetAgents: GatewayAgent[],
  allSkills: GatewaySkill[]
): GatewaySkill[] {
  const wanted = new Set<string>();
  for (const ag of targetAgents) {
    for (const sk of ag.skills || []) {
      wanted.add(sk.toLowerCase());
    }
  }
  return allSkills.filter((sk) => wanted.has(sk.name.toLowerCase()));
}

/** Serialize an agent + skill pack into formatted portable JSON. */
export function serializeAgentPackJson(
  agents: GatewayAgent[],
  skills: GatewaySkill[],
  packName?: string
): string {
  return JSON.stringify(createAgentPack(agents, skills, packName), null, 2);
}

/**
 * Serialize an agent + skill pack into a shareable, human-readable Markdown bundle
 * that can also be imported back losslessly via `parseAgentPack`.
 */
export function serializeAgentPackMarkdown(
  agents: GatewayAgent[],
  skills: GatewaySkill[],
  packName = 'Eay Agent & Skill Pack'
): string {
  const pack = createAgentPack(agents, skills, packName);
  const lines: string[] = [
    '---',
    `format: ${AGENT_PACK_FORMAT}`,
    `name: "${packName.replace(/"/g, '\\"')}"`,
    `exported_at: "${pack.exported_at}"`,
    `agents_count: ${pack.agents.length}`,
    `skills_count: ${pack.skills.length}`,
    '---',
    '',
    `# ${packName}`,
    '',
    `> Portable bundle containing **${pack.agents.length} agent${pack.agents.length === 1 ? '' : 's'}** and **${pack.skills.length} skill${pack.skills.length === 1 ? '' : 's'}** for \`eay-gateway\` / \`eay-workspace\`.`,
    '',
  ];

  if (pack.agents.length > 0) {
    lines.push('## Agents', '');
    for (const ag of pack.agents) {
      lines.push(`### agent/${ag.name}`, '');
      if (ag.description) {
        lines.push(ag.description, '');
      }
      lines.push('```json eay-agent');
      lines.push(JSON.stringify(ag, null, 2));
      lines.push('```', '');
    }
  }

  if (pack.skills.length > 0) {
    lines.push('## Skills', '');
    for (const sk of pack.skills) {
      lines.push(`### skill/${sk.name}`, '');
      const meta = {
        name: sk.name,
        ...(sk.description ? { description: sk.description } : {}),
        enabled: sk.enabled,
      };
      lines.push('```json eay-skill-meta');
      lines.push(JSON.stringify(meta, null, 2));
      lines.push('```', '');
      // Choose a fence longer than any backticks inside the skill prompt
      const fence = sk.prompt.includes('````') ? '`````' : sk.prompt.includes('```') ? '````' : '```';
      lines.push(`${fence}markdown eay-skill-prompt`);
      lines.push(sk.prompt);
      lines.push(fence, '');
    }
  }

  return lines.join('\n').trimEnd() + '\n';
}

function parseSingleSkillMd(raw: string): GatewaySkill | null {
  const cleaned = raw.replace(/^\uFEFF/, '').trim();
  const match = cleaned.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return null;
  const fm = match[1];
  const body = match[2].trim();
  let name = '';
  let description: string | undefined;
  for (const line of fm.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith('name:')) {
      name = t.slice(5).trim().replace(/^["']|["']$/g, '');
    } else if (t.startsWith('description:')) {
      description = t.slice(12).trim().replace(/^["']|["']$/g, '');
    }
  }
  if (!name || !body) return null;
  return { name, description, prompt: body, enabled: true };
}

/**
 * Parse an imported portable JSON pack, single agent JSON, Markdown pack,
 * or standalone `SKILL.md` document.
 */
export function parseAgentPack(rawInput: string): ParsedAgentPackResult {
  const raw = rawInput.replace(/^\uFEFF/, '').trim();
  if (!raw) {
    throw new Error('Paste or upload a JSON or Markdown pack first.');
  }

  const warnings: string[] = [];

  // 1. Try JSON first
  if (raw.startsWith('{') || raw.startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      throw new Error(
        `Invalid JSON syntax: ${err instanceof Error ? err.message : 'could not parse JSON'}`
      );
    }

    if (Array.isArray(parsed)) {
      const agents: GatewayAgent[] = [];
      const skills: GatewaySkill[] = [];
      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue;
        const obj = item as Record<string, unknown>;
        if (typeof obj.prompt === 'string') {
          const sk = sanitizeSkill(obj as Partial<GatewaySkill>);
          if (sk) skills.push(sk);
        } else if (typeof obj.name === 'string') {
          const ag = sanitizeAgent(obj as Partial<GatewayAgent>);
          if (ag) agents.push(ag);
        }
      }
      if (agents.length === 0 && skills.length === 0) {
        throw new Error('JSON array did not contain any valid agents or skills.');
      }
      return { agents, skills, warnings, detectedFormat: 'json-pack' };
    }

    if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      const hasArrays = Array.isArray(obj.agents) || Array.isArray(obj.skills);
      if (hasArrays) {
        const rawAgents = Array.isArray(obj.agents) ? obj.agents : [];
        const rawSkills = Array.isArray(obj.skills) ? obj.skills : [];
        const agents: GatewayAgent[] = [];
        const skills: GatewaySkill[] = [];
        for (const item of rawAgents) {
          const ag = sanitizeAgent((item || {}) as Partial<GatewayAgent>);
          if (ag) agents.push(ag);
          else warnings.push('Skipped an invalid agent entry without a name.');
        }
        for (const item of rawSkills) {
          const sk = sanitizeSkill((item || {}) as Partial<GatewaySkill>);
          if (sk) skills.push(sk);
          else warnings.push('Skipped an invalid skill entry missing name or prompt.');
        }
        if (agents.length === 0 && skills.length === 0) {
          throw new Error('JSON pack contained no valid agents or skills.');
        }
        return { agents, skills, warnings, detectedFormat: 'json-pack' };
      }

      // Single agent or single skill JSON object
      if (typeof obj.prompt === 'string' && typeof obj.name === 'string') {
        const sk = sanitizeSkill(obj as Partial<GatewaySkill>);
        if (sk) {
          return { agents: [], skills: [sk], warnings, detectedFormat: 'json-pack' };
        }
      }
      if (typeof obj.name === 'string') {
        const ag = sanitizeAgent(obj as Partial<GatewayAgent>);
        if (ag) {
          return { agents: [ag], skills: [], warnings, detectedFormat: 'single-agent-json' };
        }
      }
    }
    throw new Error('Unrecognized JSON structure. Expected an eay-agent-pack/v1 bundle.');
  }

  // 2. Try Markdown Pack (`eay-agent` / `eay-skill-meta` + `eay-skill-prompt` fenced blocks)
  const agents: GatewayAgent[] = [];
  const skills: GatewaySkill[] = [];
  const fenceRe = /(`{3,})([^\n]*)\r?\n([\s\S]*?)\r?\n\1(?=\r?\n|$)/g;
  let pendingSkillMeta: Partial<GatewaySkill> | null = null;
  let match: RegExpExecArray | null;

  while ((match = fenceRe.exec(raw)) !== null) {
    const info = match[2].trim().toLowerCase();
    const content = match[3];
    if (info.includes('eay-agent')) {
      try {
        const parsedAg = JSON.parse(content);
        const ag = sanitizeAgent(parsedAg);
        if (ag) agents.push(ag);
        else warnings.push('Skipped malformed eay-agent block.');
      } catch {
        warnings.push('Failed to parse JSON inside an eay-agent block.');
      }
    } else if (info.includes('eay-skill-meta')) {
      try {
        pendingSkillMeta = JSON.parse(content) as Partial<GatewaySkill>;
      } catch {
        warnings.push('Failed to parse JSON inside an eay-skill-meta block.');
        pendingSkillMeta = null;
      }
    } else if (info.includes('eay-skill-prompt') && pendingSkillMeta) {
      const sk = sanitizeSkill({ ...pendingSkillMeta, prompt: content });
      if (sk) skills.push(sk);
      else warnings.push('Skipped incomplete eay-skill block.');
      pendingSkillMeta = null;
    }
  }

  if (agents.length > 0 || skills.length > 0) {
    return { agents, skills, warnings, detectedFormat: 'markdown-pack' };
  }

  // 3. Fallback: standard standalone SKILL.md with YAML frontmatter
  const singleSkill = parseSingleSkillMd(raw);
  if (singleSkill) {
    return { agents: [], skills: [singleSkill], warnings, detectedFormat: 'skill-md' };
  }

  throw new Error(
    'Could not find any valid agents or skills. Upload an .eay-pack.json, .eay-pack.md, or SKILL.md file.'
  );
}
