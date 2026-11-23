import { CharacterId } from '../../lib/agents/agentCharacters';
import { ToolPolicy } from '../../types/gateway';

export interface BuiltinProjectToolSpec {
  pattern: string;
  label: string;
  readOnly: boolean;
  desc: string;
}

export const BUILTIN_PROJECT_TOOLS: BuiltinProjectToolSpec[] = [
  {
    pattern: 'eay_project/*',
    label: 'eay_project/* (all project tools)',
    readOnly: false,
    desc: 'All built-in project workspace & terminal tools',
  },
  {
    pattern: 'eay_project/list_dir',
    label: 'list_dir',
    readOnly: true,
    desc: 'List project directory contents',
  },
  {
    pattern: 'eay_project/find_files',
    label: 'find_files',
    readOnly: true,
    desc: 'Recursively find files by glob/name',
  },
  {
    pattern: 'eay_project/read_file',
    label: 'read_file',
    readOnly: true,
    desc: 'Read project text files',
  },
  {
    pattern: 'eay_project/grep',
    label: 'grep',
    readOnly: true,
    desc: 'Search text across project files',
  },
  {
    pattern: 'eay_project/git_status',
    label: 'git_status',
    readOnly: true,
    desc: 'Inspect git branch, status, commits & diff stat',
  },
  {
    pattern: 'eay_project/write_file',
    label: 'write_file',
    readOnly: false,
    desc: 'Create or overwrite project files',
  },
  {
    pattern: 'eay_project/edit_file',
    label: 'edit_file',
    readOnly: false,
    desc: 'Replace exact snippet in project file',
  },
  {
    pattern: 'eay_project/move_file',
    label: 'move_file',
    readOnly: false,
    desc: 'Move or rename files inside project',
  },
  {
    pattern: 'eay_project/delete_file',
    label: 'delete_file',
    readOnly: false,
    desc: 'Delete a file or empty directory inside project',
  },
  {
    pattern: 'eay_project/run_command',
    label: 'run_command',
    readOnly: false,
    desc: 'Run terminal/shell commands inside project folder',
  },
];

export const SAFETY_DENY_PRESETS: Array<{ pattern: string; label: string }> = [
  { pattern: 'eay_project/run_command', label: 'Block run_command (terminal)' },
  { pattern: 'eay_project/delete_file', label: 'Block delete_file' },
  { pattern: 'eay_project/write_file', label: 'Block write_file' },
  { pattern: 'eay_project/edit_file', label: 'Block edit_file' },
  { pattern: '*delete*', label: 'Block *delete*' },
  { pattern: '*drop*', label: 'Block *drop*' },
];

export interface AgentRolePreset {
  id?: string;
  label?: string;
  name: string;
  model: string;
  description: string;
  personality: string;
  mode: NonNullable<ToolPolicy['mode']>;
  approval: NonNullable<ToolPolicy['approval']>;
  maxSubagents: number;
  temperature?: number;
  characterId?: CharacterId | null;
}

export const AGENT_ROLE_PRESETS: Array<
  Required<Omit<AgentRolePreset, 'characterId'>> & { characterId?: CharacterId | null }
> = [
  {
    id: 'builder',
    label: 'Builder / Coder',
    name: 'builder',
    model: 'auto/coding',
    description: 'Full-stack implementation & test specialist',
    personality:
      'Write clean, minimal, well-tested code matching project conventions. Verify builds after edits.',
    mode: 'all',
    approval: 'manual_for_writes',
    maxSubagents: 3,
    temperature: 0.2,
  },
  {
    id: 'reviewer',
    label: 'Code Reviewer',
    name: 'reviewer',
    model: 'auto/reasoning',
    description: 'Read-only code & architecture auditor',
    personality:
      'Audit diffs carefully for edge cases, security issues, and regressions. Be concise and direct.',
    mode: 'read_only',
    approval: 'auto',
    maxSubagents: 0,
    temperature: 0.1,
  },
  {
    id: 'researcher',
    label: 'Researcher',
    name: 'researcher',
    model: 'auto',
    description: 'Deep codebase & documentation researcher',
    personality:
      'Investigate thoroughly, cite exact file paths and symbols, and summarize trade-offs clearly.',
    mode: 'read_only',
    approval: 'auto',
    maxSubagents: 2,
    temperature: 0.3,
  },
  {
    id: 'lead',
    label: 'Architect / Lead',
    name: 'lead',
    model: 'auto/reasoning',
    description: 'System architect & multi-agent task coordinator',
    personality:
      'Break complex goals into clear subtasks, delegate to specialist agents via eay_delegate, and synthesize verified results.',
    mode: 'all',
    approval: 'manual_for_writes',
    maxSubagents: 5,
    temperature: 0.2,
  },
  {
    id: 'writer',
    label: 'Docs & UX Writer',
    name: 'writer',
    model: 'auto',
    description: 'Technical documentation & UX copy specialist',
    personality:
      'Produce clear, structured markdown documentation, API guides, and concise UI microcopy.',
    mode: 'all',
    approval: 'manual_for_writes',
    maxSubagents: 0,
    temperature: 0.5,
  },
];

export const EMPTY_AGENT_STARTER_PRESETS: AgentRolePreset[] = [
  AGENT_ROLE_PRESETS[1], // reviewer
  AGENT_ROLE_PRESETS[2], // researcher
  AGENT_ROLE_PRESETS[0], // builder
];
