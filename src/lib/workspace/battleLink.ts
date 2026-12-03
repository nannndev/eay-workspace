import { GatewayAgent, GatewayConfig } from '../../types/gateway';

/** eay-battle is not released yet; flip to show its deep links across the workspace. */
export const BATTLE_ENABLED = false;

export const DEFAULT_BATTLE_URL = 'http://127.0.0.1:5174';

/** Normalize an eay-battle base URL (strips trailing slash, defaults to local dev port). */
export function normalizeBattleBaseUrl(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_BATTLE_URL;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

export interface BattlePromptParams {
  battleUrl?: string;
  gatewayUrl?: string;
  prompt: string;
  model?: string;
  mode?: string;
  skills?: string[];
  temperature?: number;
}

/**
 * Build a deep link into `eay-battle` pre-populated with a workspace chat prompt
 * and optional model/gateway context.
 */
export function buildBattlePromptUrl(params: BattlePromptParams): string {
  const base = normalizeBattleBaseUrl(params.battleUrl);
  const query = new URLSearchParams();
  query.set('source', 'eay-workspace');
  if (params.prompt.trim()) {
    // Keep URL safely under browser query length limits
    query.set('prompt', params.prompt.trim().slice(0, 3500));
  }
  if (params.model?.trim()) {
    query.set('model', params.model.trim());
  }
  if (params.mode?.trim()) {
    query.set('mode', params.mode.trim());
  }
  if (params.skills && params.skills.length > 0) {
    query.set('skills', params.skills.join(','));
  }
  if (typeof params.temperature === 'number') {
    query.set('temperature', String(params.temperature));
  }
  if (params.gatewayUrl?.trim()) {
    query.set('gateway', params.gatewayUrl.trim());
  }
  return `${base}/?${query.toString()}`;
}

/**
 * Build a deep link into `eay-battle` pre-populated with an agent profile
 * so users can benchmark `agent/<name>` head-to-head against other models or agents.
 */
export function buildBattleAgentUrl(
  agent: GatewayAgent,
  config?: Pick<GatewayConfig, 'battleUrl' | 'baseUrl'>,
  prompt?: string
): string {
  const base = normalizeBattleBaseUrl(config?.battleUrl);
  const query = new URLSearchParams();
  query.set('source', 'eay-workspace');
  query.set('agent', `agent/${agent.name}`);
  if (agent.model) {
    query.set('model', agent.model);
  }
  if (agent.description) {
    query.set('description', agent.description.slice(0, 400));
  }
  if (agent.personality) {
    query.set('system', agent.personality.slice(0, 1500));
  }
  if (typeof agent.temperature === 'number') {
    query.set('temperature', String(agent.temperature));
  }
  if (agent.skills && agent.skills.length > 0) {
    query.set('skills', agent.skills.join(','));
  }
  if (prompt?.trim()) {
    query.set('prompt', prompt.trim().slice(0, 2500));
  }
  if (config?.baseUrl?.trim()) {
    query.set('gateway', config.baseUrl.trim());
  }
  return `${base}/?${query.toString()}`;
}
