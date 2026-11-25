import {
  ExecutionMode,
  GatewayProject,
  ReasoningEffort,
  WorkspaceMode,
  WorkspaceSession,
} from '../../types/gateway';

export type ProjectSkillsMode = 'inherit' | 'auto' | 'custom' | 'none';

export interface ProjectDefaults {
  mode?: WorkspaceMode;
  model?: string;
  reasoningEffort?: ReasoningEffort;
  executionMode?: ExecutionMode;
  webSearch?: boolean;
  skillsMode?: ProjectSkillsMode;
  skills?: string[];
  mcpServers?: string[];
}

const VALID_MODES = new Set<WorkspaceMode>(['vibe', 'research', 'writing', 'general']);
const VALID_REASONING = new Set<ReasoningEffort>(['off', 'minimal', 'low', 'medium', 'high']);
const VALID_EXECUTION = new Set<ExecutionMode>([
  'full_auto',
  'ask_writes',
  'manual',
  'read_only',
  'no_tools',
]);
const VALID_SKILLS_MODES = new Set<ProjectSkillsMode>(['inherit', 'auto', 'custom', 'none']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  return Array.from(new Set(items));
}

export function extractProjectDefaults(project: GatewayProject | null | undefined): ProjectDefaults {
  const rawMeta = project?.metadata;
  if (!isRecord(rawMeta) || !isRecord(rawMeta.defaults)) return {};
  const d = rawMeta.defaults;
  const result: ProjectDefaults = {};

  if (typeof d.mode === 'string' && VALID_MODES.has(d.mode as WorkspaceMode)) {
    result.mode = d.mode as WorkspaceMode;
  }
  if (typeof d.model === 'string' && d.model.trim()) {
    result.model = d.model.trim();
  }
  if (typeof d.reasoningEffort === 'string' && VALID_REASONING.has(d.reasoningEffort as ReasoningEffort)) {
    result.reasoningEffort = d.reasoningEffort as ReasoningEffort;
  }
  if (typeof d.executionMode === 'string' && VALID_EXECUTION.has(d.executionMode as ExecutionMode)) {
    result.executionMode = d.executionMode as ExecutionMode;
  }
  if (typeof d.webSearch === 'boolean') {
    result.webSearch = d.webSearch;
  }
  if (typeof d.skillsMode === 'string' && VALID_SKILLS_MODES.has(d.skillsMode as ProjectSkillsMode)) {
    result.skillsMode = d.skillsMode as ProjectSkillsMode;
  }
  const skills = toStringArray(d.skills);
  if (skills && skills.length > 0) {
    result.skills = skills;
  }
  const mcpServers = toStringArray(d.mcpServers);
  if (mcpServers && mcpServers.length > 0) {
    result.mcpServers = mcpServers;
  }

  return result;
}

export function cleanProjectDefaults(defaults: ProjectDefaults): ProjectDefaults {
  const cleaned: ProjectDefaults = {};
  if (defaults.mode && VALID_MODES.has(defaults.mode)) cleaned.mode = defaults.mode;
  if (defaults.model?.trim()) cleaned.model = defaults.model.trim();
  if (defaults.reasoningEffort && VALID_REASONING.has(defaults.reasoningEffort)) {
    cleaned.reasoningEffort = defaults.reasoningEffort;
  }
  if (defaults.executionMode && VALID_EXECUTION.has(defaults.executionMode)) {
    cleaned.executionMode = defaults.executionMode;
  }
  if (typeof defaults.webSearch === 'boolean') cleaned.webSearch = defaults.webSearch;
  if (defaults.skillsMode && defaults.skillsMode !== 'inherit') {
    cleaned.skillsMode = defaults.skillsMode;
    if (defaults.skillsMode === 'custom' && defaults.skills && defaults.skills.length > 0) {
      cleaned.skills = Array.from(new Set(defaults.skills));
    }
  }
  if (defaults.mcpServers && defaults.mcpServers.length > 0) {
    cleaned.mcpServers = Array.from(new Set(defaults.mcpServers));
  }
  return cleaned;
}

export function mergeProjectDefaultsIntoMetadata(
  existingMetadata: Record<string, unknown> | undefined,
  defaults: ProjectDefaults
): Record<string, unknown> {
  const next: Record<string, unknown> = isRecord(existingMetadata) ? { ...existingMetadata } : {};
  const cleaned = cleanProjectDefaults(defaults);
  if (Object.keys(cleaned).length === 0) {
    delete next.defaults;
  } else {
    next.defaults = cleaned;
  }
  return next;
}

export function buildSessionOverridesFromProject(project: GatewayProject | null | undefined): {
  mode?: WorkspaceMode;
  overrides: Partial<WorkspaceSession>;
} {
  const d = extractProjectDefaults(project);
  const overrides: Partial<WorkspaceSession> = {};

  if (d.model) overrides.model = d.model;
  if (d.reasoningEffort) overrides.reasoningEffort = d.reasoningEffort;
  if (d.executionMode) overrides.executionMode = d.executionMode;
  if (typeof d.webSearch === 'boolean') overrides.webSearch = d.webSearch;

  if (d.skillsMode === 'auto') {
    overrides.skills = ['*'];
  } else if (d.skillsMode === 'none') {
    overrides.skills = ['none'];
  } else if (d.skillsMode === 'custom' && d.skills?.length) {
    overrides.skills = d.skills;
  }

  if (d.mcpServers?.length) {
    overrides.mcpServers = d.mcpServers;
  }

  return { mode: d.mode, overrides };
}

export function countConfiguredDefaults(defaults: ProjectDefaults): number {
  let count = 0;
  if (defaults.mode) count += 1;
  if (defaults.model) count += 1;
  if (defaults.reasoningEffort) count += 1;
  if (defaults.executionMode) count += 1;
  if (typeof defaults.webSearch === 'boolean') count += 1;
  if (defaults.skillsMode && defaults.skillsMode !== 'inherit') count += 1;
  if (defaults.mcpServers && defaults.mcpServers.length > 0) count += 1;
  return count;
}
