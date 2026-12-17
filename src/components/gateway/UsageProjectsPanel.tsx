import React, { useState } from 'react';
import { Eye, FolderKanban, Gauge, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import {
  GatewayAccountUsage,
  GatewayAnalytics,
  GatewayConfig,
  GatewayProject,
  GatewayProjectDetail,
  GatewayProjectUsage,
  GatewayStats,
  GatewayUsageRow,
} from '../../types/gateway';
import {
  clearUsageLogs,
  deleteProject,
  getProjectDetail,
  getProjectUsage,
} from '../../lib/gateway';
import { ProviderIcon } from './ProviderIcon';
import { NAME_PRIVACY_CLASS, emailPrivacyClass } from '../../lib/ui/privacy';

interface UsageProjectsPanelProps {
  config: GatewayConfig;
  isConnected: boolean;
  projects: GatewayProject[];
  stats: GatewayStats | null;
  analytics: GatewayAnalytics | null;
  analyticsDays?: 7 | 14 | 30;
  onChangeAnalyticsDays?: (days: 7 | 14 | 30) => void;
  accountUsage?: GatewayAccountUsage[];
  usageLogs: GatewayUsageRow[];
  onRefresh: () => Promise<void>;
  onOpenProjectModal: (project: GatewayProject | null) => void;
  onNotice: (msg: string) => void;
}

function formatResetCountdown(resetAt?: number): string | null {
  if (!resetAt) return null;
  const diffSec = Math.max(0, Math.round(resetAt - Date.now() / 1000));
  if (diffSec === 0) return 'resetting soon';
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (days > 0) return `resets in ${days}d ${hours}h`;
  if (hours > 0) return `resets in ${hours}h ${mins}m`;
  return `resets in ${mins}m`;
}

export const UsageProjectsPanel: React.FC<UsageProjectsPanelProps> = ({
  config,
  isConnected,
  projects,
  stats,
  analytics,
  analyticsDays = 7,
  onChangeAnalyticsDays,
  accountUsage = [],
  usageLogs,
  onRefresh,
  onOpenProjectModal,
  onNotice,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [inspectingProject, setInspectingProject] = useState<{
    detail: GatewayProjectDetail;
    usage: GatewayProjectUsage;
  } | null>(null);
  const [loadingProject, setLoadingProject] = useState(false);

  const maxDayTokens = Math.max(
    1,
    ...(analytics?.days || []).map((d) => d.input + d.output)
  );

  const handleInspectProject = async (project: GatewayProject) => {
    setLoadingProject(true);
    try {
      const [detail, usage] = await Promise.all([
        getProjectDetail(config, project.id),
        getProjectUsage(config, project.id, 7),
      ]);
      setInspectingProject({ detail, usage });
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Failed to load project analytics.');
    } finally {
      setLoadingProject(false);
    }
  };

  const handleClearUsage = async () => {
    try {
      await clearUsageLogs(config);
      setConfirmClear(false);
      await onRefresh();
      onNotice('Usage history and analytics cleared.');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Failed to clear usage.');
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        {(() => {
          const inp = stats?.input_tokens ?? 0;
          const cached = stats?.cached_tokens ?? 0;
          const uncached = Math.max(0, inp - cached);
          const cachePct = inp > 0 ? Math.round((cached / inp) * 100) : 0;
          return [
            { label: 'Total Requests', value: stats ? stats.requests.toLocaleString() : '—' },
            {
              label: 'Input Tokens',
              value: stats ? inp.toLocaleString() : '—',
              sub:
                stats && cached > 0
                  ? `${uncached.toLocaleString()} uncached · ${cachePct}% cached`
                  : undefined,
            },
            { label: 'Output Tokens', value: stats ? stats.output_tokens.toLocaleString() : '—' },
            { label: 'Active Keys', value: stats ? String(stats.active_keys) : '—' },
            { label: 'Errors', value: stats ? String(stats.errors) : '—' },
          ];
        })().map((kpi) => (
          <div
            key={kpi.label}
            className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <div className="text-xs text-[var(--text-muted)]">{kpi.label}</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-[var(--text-primary)] mt-1">
              {kpi.value}
            </div>
            {'sub' in kpi && kpi.sub && (
              <div className="text-[10.5px] font-mono tabular-nums text-[var(--text-muted)] mt-1 truncate">
                {kpi.sub}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Subscription Account Usage & Live Quotas (GET /gateway/accounts/usage) */}
      {accountUsage.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] m-0 flex items-center gap-2">
              <Gauge className="w-4 h-4 text-[var(--accent)]" />
              <span>Account Quotas &amp; Usage ({accountUsage.length})</span>
            </h2>
            <button
              type="button"
              disabled={refreshing || !isConnected}
              onClick={async () => {
                setRefreshing(true);
                try {
                  await onRefresh();
                } finally {
                  setRefreshing(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {accountUsage.map((acc) => {
              const accKey = acc.account_id || acc.id || `${acc.provider}-${acc.email}`;
              const daysArr = acc.days || [];
              const maxDay = Math.max(1, ...daysArr);
              const weekTotal = daysArr.reduce((s, v) => s + v, 0);
              return (
                <div
                  key={accKey}
                  className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ProviderIcon value={acc.provider || ''} size={16} />
                      <div className="min-w-0">
                        <div className={`text-xs font-semibold font-mono text-[var(--text-primary)] truncate ${emailPrivacyClass(acc.label || acc.email)}`}>
                          {acc.label || acc.email || accKey}
                        </div>
                        <div className="text-[10.5px] font-mono text-[var(--text-muted)]">
                          {acc.provider} · {acc.plan || 'standard'}
                          {acc.enabled === false ? ' · paused' : ''}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-[11px] text-[var(--text-primary)]">
                        {(acc.today_tokens ?? 0).toLocaleString()} tok today
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {weekTotal.toLocaleString()} / 7d
                      </div>
                    </div>
                  </div>

                  {acc.quotas && acc.quotas.length > 0 ? (
                    <div className="space-y-2">
                      {acc.quotas.map((q, qi) => {
                        const pct = q.remaining_percentage ?? 100;
                        const barColor =
                          pct <= 15
                            ? 'bg-red-500'
                            : pct <= 35
                            ? 'bg-amber-500'
                            : 'bg-[var(--accent)]';
                        const resetText = formatResetCountdown(q.reset_at);
                        return (
                          <div key={qi} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums">
                              <span className="text-[var(--text-secondary)] capitalize">
                                {q.name}
                              </span>
                              <span className="text-[var(--text-muted)]">
                                {q.unlimited
                                  ? 'Unlimited'
                                  : `${Math.round(pct)}% left${resetText ? ` · ${resetText}` : ''}`}
                              </span>
                            </div>
                            {!q.unlimited && q.remaining_percentage !== undefined && (
                              <div className="h-1.5 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                                <div
                                  className={`h-full transition-all ${barColor}`}
                                  style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : acc.quota_message ? (
                    <div className="text-[11px] font-mono text-[var(--text-muted)]">
                      {acc.quota_message}
                    </div>
                  ) : null}

                  {daysArr.length > 0 && (
                    <div className="flex items-end gap-1 h-7 pt-1">
                      {daysArr.map((v, di) => (
                        <div
                          key={di}
                          title={`Day ${di + 1}: ${v.toLocaleString()} tokens`}
                          className="flex-1 rounded-t bg-[var(--accent)]/60 min-h-[2px]"
                          style={{
                            height: `${v > 0 ? Math.max(15, Math.round((v / maxDay) * 100)) : 8}%`,
                            opacity: v > 0 ? 0.9 : 0.25,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Daily Token Volume Chart */}
      {analytics?.days && analytics.days.length > 0 && (
        <div className="p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              Daily Token Volume (Last {analyticsDays} Days)
            </span>
            <div className="flex items-center gap-3">
              {onChangeAnalyticsDays && (
                <div className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[10.5px] font-mono">
                  {([7, 14, 30] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onChangeAnalyticsDays(d)}
                      className={`px-2 py-0.5 rounded-[calc(var(--radius-sm)-2px)] cursor-pointer transition-colors ${
                        analyticsDays === d
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
              )}
              <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
                Est. ${analytics.days.reduce((sum, d) => sum + (d.cost || 0), 0).toFixed(4)}
              </span>
            </div>
          </div>
          <div
            className="grid gap-2 items-end h-36 pt-4"
            style={{
              gridTemplateColumns: `repeat(${Math.min(analytics.days.length, analyticsDays)}, minmax(0, 1fr))`,
            }}
          >
            {analytics.days.slice(-analyticsDays).map((d) => {
              const total = d.input + d.output;
              const pct = Math.max(6, Math.round((total / maxDayTokens) * 100));
              return (
                <div key={d.date} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <div className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                    {total > 1000 ? `${(total / 1000).toFixed(1)}k` : total}
                  </div>
                  <div
                    className="w-full max-w-[36px] rounded-t-[var(--radius-sm)] bg-[var(--accent)]/85"
                    style={{ height: `${pct}%` }}
                    title={`${d.date}: ${total.toLocaleString()} tokens ($${d.cost.toFixed(4)})`}
                  />
                  <div className="text-[10px] font-mono text-[var(--text-muted)]">
                    {d.date.slice(5)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Breakdown by Models, Agents & Teams */}
      {analytics &&
        ((analytics.models && analytics.models.length > 0) ||
          (analytics.agents && analytics.agents.length > 0) ||
          (analytics.teams && analytics.teams.length > 0)) && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Top Models */}
            <div className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5">
              <div className="text-xs font-semibold text-[var(--text-primary)]">By Model</div>
              {analytics.models?.slice(0, 6).map((m, i) => (
                <div
                  key={`${m.provider}-${m.model}-${i}`}
                  className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums"
                >
                  <span className="break-all text-[var(--text-secondary)]" title={`${m.provider}/${m.model}`}>
                    {m.provider}/{m.model}
                  </span>
                  <span className="text-[var(--text-muted)] shrink-0">
                    {m.tokens.toLocaleString()} · ${m.cost.toFixed(3)}
                  </span>
                </div>
              ))}
            </div>

            {/* By Agent */}
            <div className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5">
              <div className="text-xs font-semibold text-[var(--text-primary)]">By Agent</div>
              {analytics.agents && analytics.agents.length > 0 ? (
                analytics.agents.slice(0, 6).map((a) => (
                  <div
                    key={a.agent}
                    className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums"
                  >
                    <span className="truncate text-[var(--text-secondary)]">{a.agent}</span>
                    <span className="text-[var(--text-muted)] shrink-0">
                      {a.requests}r · {a.tokens.toLocaleString()} · ${a.cost.toFixed(3)}
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-xs text-[var(--text-muted)]">No agent calls in range.</div>
              )}
            </div>

            {/* By Team */}
            <div className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5">
              <div className="text-xs font-semibold text-[var(--text-primary)]">By Team Roster</div>
              {analytics.teams && analytics.teams.length > 0 ? (
                analytics.teams.slice(0, 6).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums"
                  >
                    <span className="truncate text-[var(--text-secondary)]">{t.name}</span>
                    <span className="text-[var(--text-muted)] shrink-0">
                      {t.requests}r · {t.tokens.toLocaleString()} · ${t.cost.toFixed(3)}
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-xs text-[var(--text-muted)]">No team runs in range.</div>
              )}
            </div>
          </div>
        )}

      {/* Projects Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] m-0 flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-[var(--text-secondary)]" />
            <span>Gateway Projects ({projects.length})</span>
          </h2>
          <button
            type="button"
            onClick={() => onOpenProjectModal(null)}
            disabled={!isConnected}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Project</span>
          </button>
        </div>

        {projects.length === 0 ? (
          <div className="p-6 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-muted)]">
            No gateway projects found. Projects group keys, teams, sessions, and shared instructions under one ID (prj_...).
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {projects.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className={`text-sm font-semibold text-[var(--text-primary)] truncate ${NAME_PRIVACY_CLASS}`}>
                      {p.name}
                    </div>
                    <div className="text-xs font-mono text-[var(--text-muted)]">{p.id}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={loadingProject}
                      onClick={() => handleInspectProject(p)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Usage</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenProjectModal(p)}
                      className="px-2 py-1 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteProject(config, p.id);
                        await onRefresh();
                      }}
                      className="p-1 text-[var(--text-muted)] hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {p.instructions && (
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2 m-0">
                    {p.instructions}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Project Detail & Usage Inspector Modal */}
      {inspectingProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4 animate-modal-backdrop"
          onClick={() => setInspectingProject(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[84vh] flex flex-col rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden animate-modal-panel"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
              <div>
                <div className="text-sm font-semibold">
                  {inspectingProject.detail.project.name}
                </div>
                <div className="text-xs font-mono text-[var(--text-muted)]">
                  {inspectingProject.detail.project.id} · 7-day usage & linked assets
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectingProject(null)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-3 font-mono tabular-nums">
                <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                  <div className="text-[var(--text-muted)]">Requests</div>
                  <div className="text-base font-semibold mt-0.5">
                    {inspectingProject.usage.totals?.requests ?? 0}
                  </div>
                </div>
                <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                  <div className="text-[var(--text-muted)]">Tokens</div>
                  <div className="text-base font-semibold mt-0.5">
                    {(
                      inspectingProject.usage.totals?.tokens ??
                      (inspectingProject.usage.totals?.input_tokens || 0) +
                        (inspectingProject.usage.totals?.output_tokens || 0)
                    ).toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                  <div className="text-[var(--text-muted)]">Est. Cost</div>
                  <div className="text-base font-semibold mt-0.5">
                    $
                    {(
                      inspectingProject.usage.totals?.cost ??
                      inspectingProject.usage.totals?.estimated_cost ??
                      0
                    ).toFixed(4)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1">
                  <div className="font-semibold text-[var(--text-primary)]">
                    Keys ({inspectingProject.detail.keys?.length || 0})
                  </div>
                  {(inspectingProject.detail.keys || []).map((k) => (
                    <div key={k.id} className="font-mono text-[11px] text-[var(--text-secondary)] truncate">
                      {k.name} ({k.prefix})
                    </div>
                  ))}
                </div>
                <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1">
                  <div className="font-semibold text-[var(--text-primary)]">
                    Teams ({inspectingProject.detail.teams?.length || 0})
                  </div>
                  {(inspectingProject.detail.teams || []).map((t) => (
                    <div key={t.id} className="font-mono text-[11px] text-[var(--text-secondary)] truncate">
                      {t.name} ({t.members.length})
                    </div>
                  ))}
                </div>
                <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1">
                  <div className="font-semibold text-[var(--text-primary)]">
                    Sessions ({inspectingProject.detail.sessions?.length || 0})
                  </div>
                  {(inspectingProject.detail.sessions || []).slice(0, 6).map((s) => (
                    <div key={s.id} className="font-mono text-[11px] text-[var(--text-secondary)] truncate">
                      {s.session}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Raw Usage Log Table (GET /gateway/usage + DELETE /gateway/usage) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)] m-0">
              Upstream Request Log ({usageLogs.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 m-0">
              Every upstream attempt including failovers, latencies, agents, and teams (GET /gateway/usage).
            </p>
          </div>
          {isConnected && (
            <div className="flex items-center gap-2 shrink-0">
              {confirmClear ? (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2.5 py-1 text-xs text-[var(--text-secondary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleClearUsage}
                    className="px-3 py-1 text-xs font-semibold rounded-[var(--radius-sm)] bg-red-500/20 border border-red-500/50 text-red-300"
                  >
                    Confirm Clear Usage
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-red-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear Log</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          {usageLogs.length === 0 ? (
            <div className="p-6 text-xs text-[var(--text-muted)]">
              No usage attempts recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] bg-[var(--bg-canvas)]/60">
                    <th className="px-3.5 py-2.5 font-medium">Time</th>
                    <th className="px-3.5 py-2.5 font-medium">Provider / Model</th>
                    <th className="px-3.5 py-2.5 font-medium">Agent / Team</th>
                    <th className="px-3.5 py-2.5 font-medium">Status</th>
                    <th className="px-3.5 py-2.5 font-medium text-right">Tokens (in/out)</th>
                    <th className="px-3.5 py-2.5 font-medium text-right">Latency</th>
                  </tr>
                </thead>
                <tbody>
                  {usageLogs.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b last:border-b-0 border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]/40"
                    >
                      <td className="px-3.5 py-2 text-[var(--text-muted)] whitespace-nowrap">
                        {new Date(row.ts * 1000).toLocaleTimeString()}
                      </td>
                      <td className="px-3.5 py-2 text-[var(--text-primary)]">
                        <span className="inline-flex items-start gap-1.5" title={`${row.provider}/${row.model}`}>
                          <ProviderIcon value={row.provider || row.model} size={13} />
                          <span className="break-all">
                            {row.provider}/{row.model}
                          </span>
                        </span>
                      </td>
                      <td className="px-3.5 py-2 text-[var(--text-secondary)] whitespace-nowrap">
                        {[row.agent, row.team, row.key_name].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="px-3.5 py-2 whitespace-nowrap">
                        <span
                          className={
                            row.status_code >= 400 || row.status === 'error'
                              ? 'text-red-400'
                              : 'text-emerald-400'
                          }
                          title={row.error || undefined}
                        >
                          {row.status} ({row.status_code})
                        </span>
                      </td>
                      <td className="px-3.5 py-2 text-right text-[var(--text-secondary)] whitespace-nowrap">
                        {row.input_tokens.toLocaleString()} / {row.output_tokens.toLocaleString()}
                      </td>
                      <td className="px-3.5 py-2 text-right text-[var(--text-muted)] whitespace-nowrap">
                        {row.duration_ms}ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
