import { GatewayConfig } from '../../types/gateway';
import { gwFetch } from './http';

/** Project Cortex API (eay-core `docs/specs/project-cortex.md`). */

export type CortexKnowledgeKind = 'convention' | 'decision' | 'pitfall' | 'lesson' | 'fact';

export interface CortexSettings {
  enabled: boolean;
  core_budget_tokens: number;
  min_files?: number;
  summaries_enabled: boolean;
  summaries_daily_token_cap: number;
  summaries_model: string;
}

export interface CortexSummaryEstimate {
  files: number;
  pending: number;
  summarized: number;
  estimated_input_tokens: number;
  estimated_output_tokens: number;
  daily_cap: number;
  used_today: number;
}

export interface CortexHotspot {
  path: string;
  importers: number;
}

export interface CortexStatus {
  enabled: boolean;
  active_in_prompt?: boolean;
  settings: CortexSettings;
  map: { files: number; symbols: number; built_at: number } | null;
  hotspots?: CortexHotspot[];
  knowledge: number;
  stale_knowledge: number;
  proposals: number;
  core_tokens: number;
  summaries: CortexSummaryEstimate;
}

export interface CortexKnowledgeEntry {
  id: string;
  kind: CortexKnowledgeKind;
  title: string;
  body: string;
  sources: string[];
  pinned: boolean;
  approved_at: number;
  origin_session?: string;
  stale: boolean;
}

export interface CortexKnowledgeInput {
  kind?: CortexKnowledgeKind;
  title: string;
  body: string;
  sources?: string[];
  pinned?: boolean;
}

export interface CortexProposal {
  id: string;
  kind: CortexKnowledgeKind;
  title: string;
  body: string;
  sources: string[];
  proposed_at: number;
  origin_session?: string;
  duplicate_of?: string;
}

export interface CortexCore {
  enabled: boolean;
  budget_tokens: number;
  tokens: number;
  core: string;
}

export interface CortexComparisonSide {
  requests?: number;
  avg_input_tokens?: number;
  cache_share?: number;
  cost?: number;
  runs?: number;
  avg_turns?: number;
  avg_file_reads?: number;
  avg_cortex_calls?: number;
  avg_core_tokens?: number;
}

export interface CortexComparison {
  on: CortexComparisonSide;
  off: CortexComparisonSide;
  savings_pct: { input_tokens: number | null; file_reads: number | null; turns: number | null };
  has_baseline: boolean;
}

export interface CortexCodeGraphNode {
  path: string;
  lang?: string;
  symbol_count: number;
  in_degree: number;
  file_count?: number;
}

export interface CortexCodeGraphEdge {
  from: string;
  to: string;
  weight: number;
}

export interface CortexCodeGraph {
  level: 'folder' | 'file';
  focus?: string;
  truncated: boolean;
  total_nodes: number;
  nodes: CortexCodeGraphNode[];
  edges: CortexCodeGraphEdge[];
}

export interface CortexSearchHit {
  kind: 'file' | 'symbol' | 'summary' | 'knowledge';
  path: string;
  symbol?: string;
  line?: number;
  excerpt: string;
  stale: boolean;
}

const base = (projectId: string) => `/gateway/projects/${encodeURIComponent(projectId)}/cortex`;

export function getCortexStatus(config: GatewayConfig, projectId: string): Promise<CortexStatus> {
  return gwFetch(config, base(projectId));
}

export function rebuildCortex(
  config: GatewayConfig,
  projectId: string
): Promise<{ status: string; migrated_knowledge: number; cortex: CortexStatus }> {
  return gwFetch(config, `${base(projectId)}/rebuild`, { method: 'POST' });
}

export function updateCortexSettings(
  config: GatewayConfig,
  projectId: string,
  patch: Partial<CortexSettings>
): Promise<CortexSettings> {
  return gwFetch(config, `${base(projectId)}/settings`, { method: 'PATCH', body: JSON.stringify(patch) });
}

export function getCortexCore(config: GatewayConfig, projectId: string): Promise<CortexCore> {
  return gwFetch(config, `${base(projectId)}/core`);
}

export async function listCortexKnowledge(config: GatewayConfig, projectId: string): Promise<CortexKnowledgeEntry[]> {
  const data = await gwFetch<{ entries?: CortexKnowledgeEntry[] }>(config, `${base(projectId)}/knowledge`);
  return data.entries || [];
}

export function createCortexKnowledge(
  config: GatewayConfig,
  projectId: string,
  input: CortexKnowledgeInput
): Promise<CortexKnowledgeEntry> {
  return gwFetch(config, `${base(projectId)}/knowledge`, { method: 'POST', body: JSON.stringify(input) });
}

export function updateCortexKnowledge(
  config: GatewayConfig,
  projectId: string,
  entryId: string,
  input: CortexKnowledgeInput
): Promise<CortexKnowledgeEntry> {
  return gwFetch(config, `${base(projectId)}/knowledge/${encodeURIComponent(entryId)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function deleteCortexKnowledge(config: GatewayConfig, projectId: string, entryId: string): Promise<void> {
  await gwFetch(config, `${base(projectId)}/knowledge/${encodeURIComponent(entryId)}`, { method: 'DELETE' });
}

export async function listCortexProposals(config: GatewayConfig, projectId: string): Promise<CortexProposal[]> {
  const data = await gwFetch<{ proposals?: CortexProposal[] }>(config, `${base(projectId)}/proposals`);
  return data.proposals || [];
}

/** Approves a proposal; pass `edited` to save the reviewer's version instead. */
export function approveCortexProposal(
  config: GatewayConfig,
  projectId: string,
  proposalId: string,
  edited?: CortexKnowledgeInput
): Promise<CortexKnowledgeEntry> {
  return gwFetch(config, `${base(projectId)}/proposals/${encodeURIComponent(proposalId)}/approve`, {
    method: 'POST',
    ...(edited ? { body: JSON.stringify(edited) } : {}),
  });
}

export async function rejectCortexProposal(config: GatewayConfig, projectId: string, proposalId: string): Promise<void> {
  await gwFetch(config, `${base(projectId)}/proposals/${encodeURIComponent(proposalId)}/reject`, { method: 'POST' });
}

export function getCortexSummaryEstimate(config: GatewayConfig, projectId: string): Promise<CortexSummaryEstimate> {
  return gwFetch(config, `${base(projectId)}/summaries/estimate`);
}

export function generateCortexSummaries(
  config: GatewayConfig,
  projectId: string,
  maxFiles = 25
): Promise<{ summarized: number; failed: number; remaining: number; capped: boolean; used_today: number }> {
  return gwFetch(config, `${base(projectId)}/summaries/generate?max_files=${maxFiles}`, { method: 'POST' });
}

export function getCortexGraph(
  config: GatewayConfig,
  projectId: string,
  opts: { level?: 'folder' | 'file'; focus?: string } = {}
): Promise<CortexCodeGraph> {
  const params = new URLSearchParams();
  if (opts.level) params.set('level', opts.level);
  if (opts.focus) params.set('focus', opts.focus);
  const qs = params.toString();
  return gwFetch(config, `${base(projectId)}/graph${qs ? `?${qs}` : ''}`);
}

export async function searchCortex(
  config: GatewayConfig,
  projectId: string,
  query: string,
  limit = 50
): Promise<CortexSearchHit[]> {
  const params = new URLSearchParams({ q: query, limit: String(limit) });
  const data = await gwFetch<{ hits?: CortexSearchHit[] }>(config, `${base(projectId)}/search?${params.toString()}`);
  return data.hits || [];
}

export async function getCortexTargetDetail(
  config: GatewayConfig,
  projectId: string,
  query: string
): Promise<Record<string, unknown> | null> {
  const params = new URLSearchParams({ q: query });
  const data = await gwFetch<{ detail?: Record<string, unknown> | null }>(
    config,
    `${base(projectId)}/get?${params.toString()}`
  );
  return data.detail ?? null;
}

export function verifyCortexKnowledge(
  config: GatewayConfig,
  projectId: string,
  entryId: string
): Promise<CortexKnowledgeEntry> {
  return gwFetch(config, `${base(projectId)}/knowledge/${encodeURIComponent(entryId)}/verify`, {
    method: 'POST',
  });
}

export function approveAllCortexProposals(
  config: GatewayConfig,
  projectId: string
): Promise<{ approved: number; entries: CortexKnowledgeEntry[] }> {
  return gwFetch(config, `${base(projectId)}/proposals/approve-all`, { method: 'POST' });
}

export function rejectAllCortexProposals(
  config: GatewayConfig,
  projectId: string
): Promise<{ rejected: number }> {
  return gwFetch(config, `${base(projectId)}/proposals/reject-all`, { method: 'POST' });
}

export function bootstrapCortex(
  config: GatewayConfig,
  projectId: string
): Promise<{ proposed: number; mode: 'llm' | 'heuristic' | string; proposals: CortexProposal[] }> {
  return gwFetch(config, `${base(projectId)}/bootstrap`, { method: 'POST' });
}
