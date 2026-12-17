import React from 'react';
import {
  ArrowRight,
  Clock,
  FileCode2,
  FolderOpen,
  GitBranch,
  HardDrive,
  MessageSquarePlus,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import {
  GatewayProject,
  GatewayProjectDetail,
  GatewayProjectFootprint,
  GatewayProjectUsage,
  GatewaySessionSummary,
  WorkspaceSession,
} from '../../types/gateway';
import { ProjectGitStatusResponse } from '../../lib/gateway';
import { countConfiguredDefaults, extractProjectDefaults } from './projectDefaults';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';

interface ProjectOverviewTabProps {
  project: GatewayProject;
  detail?: GatewayProjectDetail | null;
  footprint?: GatewayProjectFootprint | null;
  gitStatus?: ProjectGitStatusResponse | null;
  usage7d?: GatewayProjectUsage | null;
  localSessions: WorkspaceSession[];
  onNewChat: () => void;
  onOpenLocalSession: (sessionId: string) => void;
  onOpenGatewaySession: (summary: GatewaySessionSummary) => void;
  onSelectTab: (tab: string) => void;
}

function formatNumber(n: number | undefined | null): string {
  if (!n || !Number.isFinite(n)) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.round(n).toLocaleString();
}

function formatCost(cost: number | undefined | null): string {
  if (!cost || !Number.isFinite(cost)) return '$0.00';
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  return `$${cost.toFixed(2)}`;
}

function formatRelativeTime(ts: number | undefined): string {
  if (!ts) return '—';
  const ms = ts < 1e12 ? ts * 1000 : ts;
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ms).toLocaleDateString();
}

const MODE_LABELS: Record<string, string> = {
  vibe: 'Code',
  research: 'Research',
  writing: 'Writing',
  general: 'Chat',
};

export const ProjectOverviewTab: React.FC<ProjectOverviewTabProps> = ({
  project,
  detail,
  footprint,
  gitStatus,
  usage7d,
  localSessions,
  onNewChat,
  onOpenLocalSession,
  onOpenGatewaySession,
  onSelectTab,
}) => {
  const defaults = extractProjectDefaults(project);
  const defaultsCount = countConfiguredDefaults(defaults);
  const linkedTeams = detail?.teams || [];
  const gatewaySessions = detail?.sessions || [];
  const totals = usage7d?.totals;
  const totalTokens =
    totals?.tokens ?? (totals?.input_tokens || 0) + (totals?.output_tokens || 0);
  const estCost = totals?.estimated_cost ?? totals?.cost ?? 0;

  const sortedLocal = [...localSessions].sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Sessions
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-xl font-semibold font-mono tabular-nums text-[var(--text-primary)]">
              {localSessions.length}
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
              local · {footprint?.sessions_count ?? gatewaySessions.length} synced
            </span>
          </div>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Git Workspace
          </div>
          <div className="mt-1.5 flex items-baseline gap-2 min-w-0">
            <span className="text-base font-semibold font-mono text-[var(--text-primary)] truncate">
              {gitStatus?.isGit ? gitStatus.branch || 'detached' : project.root ? 'Non-git folder' : 'No folder'}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
            {gitStatus?.isGit
              ? gitStatus.changes.length > 0
                ? `${gitStatus.changes.length} modified file${gitStatus.changes.length === 1 ? '' : 's'}`
                : 'Clean working tree'
              : project.root
                ? 'Local root linked'
                : 'Attach in Settings'}
          </div>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            7d Tokens
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-xl font-semibold font-mono tabular-nums text-[var(--text-primary)]">
              {formatNumber(totalTokens)}
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
              {formatNumber(totals?.requests)} reqs
            </span>
          </div>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            7d Est. Cost
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-xl font-semibold font-mono tabular-nums text-[var(--text-primary)]">
              {formatCost(estCost)}
            </span>
            {totals?.cached_tokens ? (
              <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                {formatNumber(totals.cached_tokens)} cached
              </span>
            ) : null}
          </div>
        </div>
      </section>

      {/* Main two-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Recent Sessions (2 cols) */}
        <section className="lg:col-span-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)]">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Recent Sessions</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Threads scoped to <span className={NAME_PRIVACY_CLASS}>{project.name}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              New Chat
            </button>
          </div>

          {sortedLocal.length === 0 && gatewaySessions.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="text-sm text-[var(--text-secondary)]">No conversations in this project yet.</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Start a new thread to automatically inherit this project&apos;s instructions, root folder, and defaults.
              </p>
              <button
                type="button"
                onClick={onNewChat}
                className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                Start First Chat
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {sortedLocal.slice(0, 8).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onOpenLocalSession(s.id)}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {s.title || 'Untitled session'}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-[var(--text-muted)]">
                      <span>{MODE_LABELS[s.mode] || s.mode}</span>
                      <span>·</span>
                      <span className="break-all" title={s.model}>{s.model}</span>
                      <span>·</span>
                      <span className="tabular-nums">{s.messages.length} msgs</span>
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    <Clock className="w-3 h-3" />
                    {formatRelativeTime(s.updatedAt)}
                  </div>
                </button>
              ))}

              {gatewaySessions.length > 0 && (
                <div className="px-4 py-2 bg-[var(--bg-elevated)]/50 text-[11px] font-medium text-[var(--text-muted)]">
                  Gateway Sessions ({gatewaySessions.length})
                </div>
              )}
              {gatewaySessions.slice(0, 5).map((gs) => (
                <button
                  key={gs.id}
                  type="button"
                  onClick={() => onOpenGatewaySession(gs)}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {gs.title || gs.session || gs.id}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-muted)]">
                      <span>gateway</span>
                      <span>·</span>
                      <span className="tabular-nums">
                        {gs.messages ?? gs.message_count ?? gs.messages_count ?? 0} msgs
                      </span>
                    </div>
                  </div>
                  <div className="shrink-0 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    {formatRelativeTime(gs.updated_at)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Right column: Configuration & Environment Summary */}
        <aside className="space-y-4">
          {/* Instructions & Footprint */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <FileCode2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                Instructions &amp; .eay/
              </div>
              <button
                type="button"
                onClick={() => onSelectTab('instructions')}
                className="inline-flex items-center gap-1 text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
              >
                Edit <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)] line-clamp-3 leading-relaxed">
              {project.instructions?.trim()
                ? project.instructions
                : 'No shared instructions configured yet. Add conventions, stack details, or guardrails for agents.'}
            </p>
            <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <HardDrive className="w-3 h-3" />
                {footprint?.has_rules ? '.eay/rules.md synced' : '.eay/ not synced'}
              </span>
              {footprint?.gitignore_configured && <span>.gitignore ok</span>}
            </div>
          </div>

          {/* Per-Project Defaults */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent)]" />
                New Chat Defaults
              </div>
              <button
                type="button"
                onClick={() => onSelectTab('defaults')}
                className="inline-flex items-center gap-1 text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
              >
                Configure <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            {defaultsCount === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Inheriting global workspace settings. Set a default model, execution mode, skills, or MCP servers for this project.
              </p>
            ) : (
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                {defaults.mode && (
                  <>
                    <dt className="text-[var(--text-muted)]">Mode</dt>
                    <dd className="font-mono text-[var(--text-primary)] text-right">
                      {MODE_LABELS[defaults.mode] || defaults.mode}
                    </dd>
                  </>
                )}
                {defaults.model && (
                  <>
                    <dt className="text-[var(--text-muted)]">Model</dt>
                    <dd className="font-mono text-[var(--text-primary)] text-right break-all" title={defaults.model}>
                      {defaults.model}
                    </dd>
                  </>
                )}
                {defaults.executionMode && (
                  <>
                    <dt className="text-[var(--text-muted)]">Approval</dt>
                    <dd className="font-mono text-[var(--text-primary)] text-right">
                      {defaults.executionMode}
                    </dd>
                  </>
                )}
                {defaults.reasoningEffort && (
                  <>
                    <dt className="text-[var(--text-muted)]">Thinking</dt>
                    <dd className="font-mono text-[var(--text-primary)] text-right">
                      {defaults.reasoningEffort}
                    </dd>
                  </>
                )}
                {defaults.skillsMode && defaults.skillsMode !== 'inherit' && (
                  <>
                    <dt className="text-[var(--text-muted)]">Skills</dt>
                    <dd className="font-mono text-[var(--text-primary)] text-right">
                      {defaults.skillsMode === 'custom'
                        ? `${defaults.skills?.length || 0} selected`
                        : defaults.skillsMode}
                    </dd>
                  </>
                )}
                {defaults.mcpServers && defaults.mcpServers.length > 0 && (
                  <>
                    <dt className="text-[var(--text-muted)]">MCP</dt>
                    <dd className="font-mono text-[var(--text-primary)] text-right">
                      {defaults.mcpServers.length} servers
                    </dd>
                  </>
                )}
              </dl>
            )}
          </div>

          {/* Linked Teams & Workspace Folder */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <Users className="w-3.5 h-3.5 text-[var(--accent)]" />
                Linked Teams
              </div>
              <button
                type="button"
                onClick={() => onSelectTab('teams')}
                className="inline-flex items-center gap-1 text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
              >
                Manage <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            {linkedTeams.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No agent teams linked yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {linkedTeams.map((team) => (
                  <li
                    key={team.id}
                    className="flex items-center justify-between text-xs text-[var(--text-secondary)]"
                  >
                    <span className="font-medium text-[var(--text-primary)] truncate">{team.name}</span>
                    <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                      {team.members.length + 1} agents
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <FolderOpen className="w-3 h-3 shrink-0" />
                <span className="font-mono truncate">{project.root || 'No workspace root set'}</span>
              </div>
              {gitStatus?.isGit && (
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-muted)]">
                  <GitBranch className="w-3 h-3 shrink-0" />
                  <span>{gitStatus.branch || 'HEAD'}</span>
                  {(gitStatus.ahead > 0 || gitStatus.behind > 0) && (
                    <span className="tabular-nums">
                      · ↑{gitStatus.ahead} ↓{gitStatus.behind}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
