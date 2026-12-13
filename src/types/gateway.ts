export type WorkspaceMode = 'vibe' | 'research' | 'writing' | 'general';
export type ReasoningEffort = 'off' | 'minimal' | 'low' | 'medium' | 'high';
export type InferenceProtocol = 'chat_completions' | 'responses' | 'messages';
export type NavSection = 'workspace' | 'tasks' | 'projects' | 'agents' | 'activity' | 'skills' | 'mcp' | 'github' | 'gateway';

export interface GatewayConfig {
  baseUrl: string;
  adminToken: string;
  virtualKey: string;
  battleUrl?: string;
}

/** IDE/admin surfaces advertised by eay-core on `/gateway/health`. Absent = legacy/unknown core. */
export type GatewayCapabilityKey =
  | 'project_files'
  | 'project_search'
  | 'project_git'
  | 'project_terminal'
  | 'project_pty'
  | 'cortex'
  | 'tasks'
  | 'workspace_sessions'
  | 'events'
  | 'mcp'
  | 'agents'
  | 'skills';

export type GatewayCapabilities = Partial<Record<GatewayCapabilityKey, boolean>>;

export interface GatewayHealth {
  service?: string;
  status: 'ok' | 'offline' | 'cors_blocked' | 'unauthorized';
  version?: string;
  latencyMs?: number;
  error?: string;
  /** Present on eay-core builds that advertise capabilities; omit/undefined means unknown. */
  capabilities?: GatewayCapabilities;
  adminAuthRequired?: boolean;
}

export interface GatewayLatencySample {
  ts: number;
  latencyMs: number | null;
  status: 'ok' | 'offline' | 'cors_blocked' | 'unauthorized';
  source: 'health' | 'sse' | 'usage';
  agent?: string;
}

export interface GatewayModel {
  id: string;
  object?: string;
  owned_by: string;
  enabled?: boolean;
  custom?: boolean;
}

export interface ToolPolicy {
  mode?: 'all' | 'read_only' | 'none';
  allow?: string[];
  deny?: string[];
  approval?: 'auto' | 'manual' | 'manual_for_writes';
  max_subagents?: number;
}

export interface GatewaySkill {
  name: string;
  description?: string;
  prompt: string;
  enabled: boolean;
  updated_at?: number;
  source?: string;
}

export interface MarketplaceRepoStats {
  stars: number;
  forks: number;
  watchers?: number;
  description?: string | null;
  pushed_at?: string | null;
  default_branch?: string | null;
  github_url: string;
}

export interface MarketplaceSkillItem {
  id: string;
  source: string;
  skillId: string;
  name: string;
  installs?: number;
  weeklyInstalls?: number[];
  isOfficial?: boolean;
  change?: number;
  repo_stats?: MarketplaceRepoStats;
}

export interface MarketplaceSkillDetail {
  name: string;
  description: string;
  prompt: string;
  raw: string;
  source_url: string;
  github_url?: string;
  path: string;
}

export interface GatewayAgent {
  name: string;
  description?: string;
  model: string;
  skills?: string[];
  personality?: string;
  temperature?: number;
  max_tokens?: number;
  mcp?: string[];
  tool_policy?: ToolPolicy;
  enabled?: boolean;
  updated_at?: number;
}

export interface GatewayTeam {
  id: string;
  name: string;
  lead: string;
  members: string[];
  project?: string | null;
}

export interface DiskSessionSummary {
  id: string;
  title?: string | null;
  message_count: number;
  markdown_file: string;
  json_file: string;
  updated_at: number;
}

export interface GatewayProjectFootprint {
  exists: boolean;
  path: string;
  has_rules: boolean;
  rules_bytes: number;
  has_memory?: boolean;
  memory_bytes?: number;
  sessions_count: number;
  sessions: DiskSessionSummary[];
  gitignore_configured: boolean;
}

export interface ProjectFileCheckpoint {
  id: string;
  commit_sha: string;
  label: string;
  session_id?: string | null;
  message_id?: string | null;
  created_at: number;
}

export interface GatewayProject {
  id: string;
  name: string;
  instructions?: string;
  metadata?: Record<string, unknown>;
  /** Absolute folder the project works in; agents get file tools confined to it. */
  root?: string;
  created_at?: number;
  footprint?: GatewayProjectFootprint | null;
}

export interface GatewayMcpServer {
  name: string;
  transport: 'stdio' | 'http';
  enabled: boolean;
  url?: string;
  headers?: Record<string, string>;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  account_label?: string | null;
  updated_at?: number;
}

export interface GatewayBuiltinMcpTool {
  name: string;
  description?: string;
}

export interface GatewayBuiltinMcpServer {
  name: string;
  label: string;
  description: string;
  status: 'active' | 'requires_auth' | string;
  intent_gated?: boolean;
  tools: GatewayBuiltinMcpTool[];
}

export interface GatewayProviderExtraKey {
  id: string;
  label?: string | null;
  enabled: boolean;
  last_error?: string | null;
  cooling_until?: number | null;
}

export interface GatewayProvider {
  id: string;
  alias?: string;
  name?: string;
  family?: string;
  connected: boolean;
  enabled: boolean;
  needs_key?: boolean;
  has_primary_key?: boolean;
  primary_key_hint?: string | null;
  extra_keys?: GatewayProviderExtraKey[];
  base_url?: string;
  default_base_url?: string;
  models?: string[];
  custom_models?: string[];
  seed_models?: string[];
  synced_count?: number;
  models_synced_at?: number;
  verified_at?: number;
  cooling?: boolean;
  latency_ms?: number;
  error?: string | null;
}

export interface GatewayAccount {
  id: string;
  provider: string;
  label?: string;
  email?: string;
  enabled: boolean;
  plan?: string;
  cooling_until?: number | null;
  last_error?: string | null;
  connected_at?: number | null;
  refreshed_at?: number | null;
}

export interface GatewayAccountQuota {
  name: string;
  used?: number;
  total?: number;
  remaining_percentage?: number;
  reset_at?: number;
  unlimited?: boolean;
}

export interface GatewayAccountUsage {
  account_id?: string;
  id?: string;
  provider?: string;
  email?: string | null;
  label?: string | null;
  enabled?: boolean;
  plan?: string;
  quotas?: GatewayAccountQuota[];
  quota_message?: string | null;
  quota_fetched_at?: number | null;
  days?: number[];
  today_tokens?: number;
  cooling_until?: number | null;
  last_error?: string | null;
}

export interface GatewaySettings {
  routing_strategy: 'priority' | 'round_robin' | 'fill_first';
  fallback_order: 'model_first' | 'account_first';
  provider_priority: string[];
  auto_models_per_provider: number;
  cooldown_secs: number;
  auto_order?: string[];
  gemini_oauth_client_id?: string;
  gemini_oauth_client_secret?: string;
  gemini_oauth_configured?: boolean;
}

export interface GatewayVirtualKey {
  id: string;
  name: string;
  prefix?: string;
  key?: string;
  enabled: boolean;
  project?: string | null;
  allowed_providers?: string[];
  rate_limit_per_min?: number | null;
  max_tokens_budget?: number | null;
  max_cost_usd?: number | null;
  max_concurrent?: number | null;
  default_skills?: string[];
  tool_policy?: ToolPolicy | null;
  total_requests?: number;
  total_tokens?: number;
  total_cost_usd?: number;
  created_at?: number;
}

export interface GatewaySessionSummary {
  id: string;
  session: string;
  owner: string;
  messages?: number;
  message_count?: number;
  messages_count?: number;
  team?: string | null;
  project?: string | null;
  title?: string | null;
  updated_at?: number;
}

export interface GatewaySessionDetail {
  id?: string;
  session?: string;
  title?: string | null;
  team?: string | null;
  project?: string | null;
  messages: Array<{
    role: 'user' | 'assistant' | 'system';
    content: string | Array<{ type?: string; text?: string }>;
    ts?: number;
  }>;
  subagents?: GatewaySubagentRun[];
}

export interface GatewayProjectDetail {
  project: GatewayProject;
  keys?: GatewayVirtualKey[];
  teams?: GatewayTeam[];
  sessions?: GatewaySessionSummary[];
}

export interface GatewayProjectUsage {
  totals?: {
    requests: number;
    input_tokens?: number;
    output_tokens?: number;
    tokens?: number;
    cached_tokens?: number;
    cost?: number;
    estimated_cost?: number;
    errors?: number;
  };
  models?: Array<{ name?: string; model?: string; provider?: string; requests?: number; tokens: number; cost: number }>;
  agents?: Array<{ name?: string; agent?: string; requests: number; tokens: number; cost: number }>;
  teams?: Array<{ id?: string; name: string; requests: number; tokens: number; cost: number }>;
  /** Project Cortex on vs off (eay-core ≥ 0.14). */
  cortex_comparison?: import('../lib/gateway/cortex').CortexComparison;
}

export interface GatewayUsageRow {
  id: string;
  ts: number;
  key_id?: string | null;
  key_name?: string | null;
  provider: string;
  model: string;
  agent?: string | null;
  team?: string | null;
  input_tokens: number;
  output_tokens: number;
  duration_ms: number;
  status: string;
  status_code: number;
  error?: string | null;
  streaming?: boolean;
}

export interface GatewayProviderModels {
  models?: string[];
  custom_models?: string[];
  seed_models?: string[];
  synced_models?: string[];
  models_synced_at?: number;
}

export interface GatewayMcpCallResult {
  ok: boolean;
  output?: string;
  error?: string;
  duration_ms?: number;
}

export interface PlanStepItem {
  title: string;
  status: 'pending' | 'in_progress' | 'done' | 'skipped' | 'failed';
}

export interface GatewayEvent {
  id?: string;
  run_id?: string;
  parent_id?: string | null;
  ts?: number;
  phase: string;
  agent?: string | null;
  provider?: string;
  model?: string;
  target?: string | null;
  tool?: string | null;
  message?: string;
  meta?: {
    action?: string;
    file?: string;
    path?: string;
    from_path?: string;
    lines?: number | string;
    added?: number;
    removed?: number;
    command?: string;
    cwd?: string;
    diff?: string;
    output_preview?: string;
    steps?: PlanStepItem[];
    stdout?: string;
    stderr?: string;
    output?: string;
    exit_code?: number;
    duration_ms?: number;
    approval_id?: string;
    tool?: string;
    [key: string]: unknown;
  };
}

export interface GatewaySubagentRun {
  id: string;
  parent_id?: string | null;
  role?: string;
  agent?: string;
  model?: string;
  phase?: string;
  status?: string;
  prompt?: string;
  output?: string;
  error?: string;
  created_at?: number;
  duration_ms?: number;
  children?: GatewaySubagentRun[];
}

export interface GatewayApproval {
  id: string;
  run_id?: string;
  agent?: string;
  tool: string;
  arguments: Record<string, unknown> | string;
  expires_at?: number;
}

export interface GatewayQuestionItem {
  question: string;
  options?: string[];
  multi_select?: boolean;
  placeholder?: string;
}

export interface GatewayQuestion {
  id: string;
  run_id: string;
  agent?: string | null;
  questions: GatewayQuestionItem[];
  created_at: number;
  expires_at: number;
}

export interface GatewayStats {
  requests: number;
  input_tokens: number;
  cached_tokens?: number;
  output_tokens: number;
  errors: number;
  active_keys: number;
  connected_providers: number;
}

export interface GatewayAnalytics {
  days?: Array<{
    date: string;
    requests: number;
    input: number;
    output: number;
    cached?: number;
    cost: number;
  }>;
  models?: Array<{
    model: string;
    provider: string;
    tokens: number;
    cost: number;
  }>;
  agents?: Array<{
    agent: string;
    requests: number;
    tokens: number;
    cost: number;
  }>;
  teams?: Array<{
    id: string;
    name: string;
    requests: number;
    tokens: number;
    cost: number;
  }>;
}

export interface MessageAttachment {
  id: string;
  name: string;
  mimeType: string;
  kind: 'image' | 'text' | 'pdf';
  dataUrl?: string;
  textContent?: string;
  size: number;
}

export interface WorkspaceMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  reasoning?: string;
  model?: string;
  runId?: string;
  createdAt: number;
  durationMs?: number;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  attachments?: MessageAttachment[];
  toolEvents?: GatewayEvent[];
  /** Hidden Git file snapshot (`refs/eay/checkpoints/<id>`) captured right before this turn ran. */
  checkpointId?: string;
  error?: string;
  isSimulated?: boolean;
}

export type CanvasArtifactKind =
  | 'code'
  | 'markdown'
  | 'html'
  | 'svg'
  | 'csv'
  | 'image'
  | 'json'
  | 'pdf';

export interface CanvasArtifact {
  id: string;
  title: string;
  language: string;
  content: string;
  kind: CanvasArtifactKind;
  dataUrl?: string;
  mimeType?: string;
  updatedAt: number;
}

export type ExecutionMode =
  | 'full_auto'
  | 'ask_writes'
  | 'manual'
  | 'read_only'
  | 'no_tools';

export interface WorkspaceSession {
  id: string;
  title: string;
  mode: WorkspaceMode;
  model: string;
  projectId: string | null;
  teamId: string | null;
  skills: string[];
  mcpServers: string[];
  reasoningEffort: ReasoningEffort;
  executionMode?: ExecutionMode;
  /** Live web search & URL fetch (`x-eay-web-search: true`); defaults to true in `research` mode. */
  webSearch?: boolean;
  /** Deep research (`x-eay-web-search: deep`): multi-query search, reads several sources, cited report. */
  deepResearch?: boolean;
  /** Run this session without Project Cortex (`x-eay-cortex: off`). Undefined = on. */
  cortexOff?: boolean;
  redactSecrets: boolean;
  maxContextChars: number;
  temperature: number;
  protocol?: InferenceProtocol;
  messages: WorkspaceMessage[];
  artifacts: CanvasArtifact[];
  activeArtifactId: string | null;
  /** Branching lineage metadata when this thread was forked from another session. */
  parentSessionId?: string | null;
  parentSessionTitle?: string | null;
  forkedFromMessageId?: string | null;
  forkedAtMessageCount?: number;
  branchLabel?: string;
  createdAt: number;
  updatedAt: number;
}
