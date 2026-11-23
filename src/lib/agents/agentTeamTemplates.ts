import { ToolPolicy } from '../../types/gateway';

export type TemplateCategory = 'engineering' | 'review' | 'research' | 'product' | 'ops';

export interface AgentTemplateBlueprint {
  id: string;
  label: string;
  name: string;
  category: TemplateCategory;
  model: string;
  description: string;
  personality: string;
  mode: NonNullable<ToolPolicy['mode']>;
  approval: NonNullable<ToolPolicy['approval']>;
  maxSubagents: number;
  temperature: number;
  tags: string[];
}

export interface TeamTemplateBlueprint {
  id: string;
  name: string;
  rosterName: string;
  category: TemplateCategory;
  tagline: string;
  description: string;
  lead: string;
  agents: AgentTemplateBlueprint[];
  tags: string[];
}

export const AGENT_TEMPLATES: AgentTemplateBlueprint[] = [
  {
    id: 'architect-lead',
    label: 'Architect / Lead',
    name: 'architect-lead',
    category: 'engineering',
    model: 'auto',
    description: 'System architect & multi-agent task coordinator',
    personality:
      'Break complex goals into clear, independent subtasks, delegate to specialist agents via eay_delegate, and synthesize verified results with exact file paths.',
    mode: 'all',
    approval: 'manual_for_writes',
    maxSubagents: 5,
    temperature: 0.2,
    tags: ['delegation', 'architecture', 'lead'],
  },
  {
    id: 'fullstack-builder',
    label: 'Full-Stack Builder',
    name: 'fullstack-builder',
    category: 'engineering',
    model: 'auto',
    description: 'End-to-end feature implementation & verification specialist',
    personality:
      'Write clean, minimal, well-tested code matching existing project conventions. Always run typechecks, linters, and tests after editing files.',
    mode: 'all',
    approval: 'manual_for_writes',
    maxSubagents: 2,
    temperature: 0.2,
    tags: ['coding', 'fullstack', 'tests'],
  },
  {
    id: 'frontend-craftsman',
    label: 'Frontend & UI Craftsman',
    name: 'frontend-ui',
    category: 'engineering',
    model: 'auto',
    description: 'React, CSS, animations & responsive UI/UX specialist',
    personality:
      'Design polished, accessible, responsive interfaces with smooth micro-interactions and consistent design tokens. Avoid layout shifts and clutter.',
    mode: 'all',
    approval: 'manual_for_writes',
    maxSubagents: 1,
    temperature: 0.3,
    tags: ['react', 'ui-ux', 'css'],
  },
  {
    id: 'backend-engineer',
    label: 'Backend & API Engineer',
    name: 'backend-api',
    category: 'engineering',
    model: 'auto',
    description: 'APIs, database schemas, auth & performance engineering',
    personality:
      'Build resilient, well-typed APIs and data models with proper error handling, validation, and concurrency safety. Write unit and integration tests.',
    mode: 'all',
    approval: 'manual_for_writes',
    maxSubagents: 1,
    temperature: 0.15,
    tags: ['api', 'database', 'rust/node'],
  },
  {
    id: 'code-reviewer',
    label: 'Code Reviewer',
    name: 'code-reviewer',
    category: 'review',
    model: 'auto',
    description: 'Read-only PR, diff & architecture quality auditor',
    personality:
      'Audit diffs carefully for edge cases, race conditions, security flaws, and regressions. Prioritize high-signal issues and suggest concrete fixes.',
    mode: 'read_only',
    approval: 'auto',
    maxSubagents: 0,
    temperature: 0.1,
    tags: ['read-only', 'pr-review', 'quality'],
  },
  {
    id: 'security-auditor',
    label: 'Security Auditor',
    name: 'security-auditor',
    category: 'review',
    model: 'auto',
    description: 'OWASP, auth, secrets & injection vulnerability hunter',
    personality:
      'Inspect auth flows, input validation, SQL/shell injection risks, secret handling, and access controls. Report findings by severity with exact line numbers.',
    mode: 'read_only',
    approval: 'auto',
    maxSubagents: 0,
    temperature: 0.1,
    tags: ['read-only', 'security', 'audit'],
  },
  {
    id: 'qa-test-engineer',
    label: 'QA & Test Engineer',
    name: 'qa-engineer',
    category: 'ops',
    model: 'auto',
    description: 'Unit, integration & regression test specialist',
    personality:
      'Design targeted regression tests covering happy paths and tricky edge cases. Run the test suite and verify every assertion is deterministic.',
    mode: 'all',
    approval: 'manual_for_writes',
    maxSubagents: 0,
    temperature: 0.15,
    tags: ['testing', 'vitest', 'qa'],
  },
  {
    id: 'debugger',
    label: 'Bug Hunter & Debugger',
    name: 'debugger',
    category: 'ops',
    model: 'auto',
    description: 'Root-cause analysis, stack traces & minimal bug fixes',
    personality:
      'Trace bugs systematically from symptoms to root cause before editing. Propose minimal, surgical fixes and verify with a reproduction test.',
    mode: 'all',
    approval: 'manual_for_writes',
    maxSubagents: 1,
    temperature: 0.15,
    tags: ['debugging', 'root-cause', 'triage'],
  },
  {
    id: 'codebase-researcher',
    label: 'Deep Researcher',
    name: 'researcher',
    category: 'research',
    model: 'auto',
    description: 'Deep codebase exploration & technical trade-off analyst',
    personality:
      'Investigate thoroughly, cite exact file paths and symbols, compare alternatives objectively in structured tables, and call out hidden constraints.',
    mode: 'read_only',
    approval: 'auto',
    maxSubagents: 2,
    temperature: 0.3,
    tags: ['read-only', 'analysis', 'architecture'],
  },
  {
    id: 'tech-writer',
    label: 'Docs & UX Writer',
    name: 'tech-writer',
    category: 'product',
    model: 'auto',
    description: 'Technical docs, changelogs, API guides & UX microcopy',
    personality:
      'Produce clear, scannable markdown documentation, onboarding guides, and crisp UI microcopy grounded in the actual codebase.',
    mode: 'all',
    approval: 'manual_for_writes',
    maxSubagents: 0,
    temperature: 0.45,
    tags: ['docs', 'markdown', 'ux-copy'],
  },
];

const byId = (id: string): AgentTemplateBlueprint => {
  const found = AGENT_TEMPLATES.find((a) => a.id === id);
  if (!found) throw new Error(`Missing agent template: ${id}`);
  return found;
};

export const TEAM_TEMPLATES: TeamTemplateBlueprint[] = [
  {
    id: 'fullstack-squad',
    name: 'Full-Stack Engineering Squad',
    rosterName: 'fullstack-squad',
    category: 'engineering',
    tagline: 'Plan, build frontend + backend, and verify with tests',
    description:
      'Complete shipping squad: Architect Lead breaks down specs, delegates UI to Frontend Craftsman, APIs to Backend Engineer, and verification to QA Engineer.',
    lead: 'architect-lead',
    agents: [
      byId('architect-lead'),
      byId('frontend-craftsman'),
      byId('backend-engineer'),
      byId('qa-test-engineer'),
    ],
    tags: ['4 agents', 'fullstack', 'recommended'],
  },
  {
    id: 'pr-security-review',
    name: 'PR Review & Security Audit',
    rosterName: 'review-security-team',
    category: 'review',
    tagline: 'Read-only multi-angle code, architecture & security audit',
    description:
      'Safe read-only audit squad that inspects diffs for bugs, architectural debt, and security vulnerabilities without modifying workspace files.',
    lead: 'code-reviewer',
    agents: [
      { ...byId('code-reviewer'), maxSubagents: 3 },
      byId('security-auditor'),
      byId('codebase-researcher'),
    ],
    tags: ['3 agents', 'read-only', 'security'],
  },
  {
    id: 'bug-hunter-triage',
    name: 'Bug Hunter & Incident Triage',
    rosterName: 'bug-triage-squad',
    category: 'ops',
    tagline: 'Reproduce, pinpoint root cause, patch cleanly, and lock with tests',
    description:
      'Rapid incident response team: Debugger isolates the root cause, Full-Stack Builder ships the minimal fix, and QA Engineer writes regression tests.',
    lead: 'debugger',
    agents: [
      { ...byId('debugger'), maxSubagents: 3 },
      byId('fullstack-builder'),
      byId('qa-test-engineer'),
    ],
    tags: ['3 agents', 'debugging', 'regression'],
  },
  {
    id: 'ui-ux-polish',
    name: 'UI/UX Design & Polish Squad',
    rosterName: 'ui-ux-squad',
    category: 'product',
    tagline: 'Elevate layouts, responsiveness, micro-interactions & copy',
    description:
      'Focused frontend team pairing Frontend Craftsman with Docs & UX Writer and Code Reviewer to polish visual hierarchy, responsiveness, and microcopy.',
    lead: 'frontend-ui',
    agents: [
      { ...byId('frontend-craftsman'), maxSubagents: 3 },
      byId('tech-writer'),
      byId('code-reviewer'),
    ],
    tags: ['3 agents', 'frontend', 'design'],
  },
  {
    id: 'research-architecture-lab',
    name: 'Deep Research & Architecture Lab',
    rosterName: 'research-lab',
    category: 'research',
    tagline: 'Investigate codebases, benchmark trade-offs & author RFCs',
    description:
      'Research-first team that maps large repositories, evaluates design trade-offs, and outputs clean RFCs or migration plans.',
    lead: 'architect-lead',
    agents: [
      byId('architect-lead'),
      byId('codebase-researcher'),
      byId('tech-writer'),
    ],
    tags: ['3 agents', 'rfc', 'planning'],
  },
];
