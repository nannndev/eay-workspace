import React, { useState } from 'react';
import { ArrowUpRight, KeyRound, Link2, Loader2, Unlink, Users } from 'lucide-react';
import {
  GatewayConfig,
  GatewayProject,
  GatewayTeam,
  GatewayVirtualKey,
} from '../../types/gateway';
import { linkTeamToProject } from '../../lib/gateway';

interface ProjectTeamsAccessTabProps {
  config: GatewayConfig;
  project: GatewayProject;
  allTeams: GatewayTeam[];
  projectKeys: GatewayVirtualKey[];
  allProjects: GatewayProject[];
  onTeamsChanged: () => void;
  onOpenAgentsPage: () => void;
  onOpenGatewayKeys: () => void;
  onNotify: (message: string, kind?: 'success' | 'error') => void;
}

function formatNumber(n: number | undefined | null): string {
  if (!n || !Number.isFinite(n)) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.round(n).toLocaleString();
}

export const ProjectTeamsAccessTab: React.FC<ProjectTeamsAccessTabProps> = ({
  config,
  project,
  allTeams,
  projectKeys,
  allProjects,
  onTeamsChanged,
  onOpenAgentsPage,
  onOpenGatewayKeys,
  onNotify,
}) => {
  const [busyTeamId, setBusyTeamId] = useState<string | null>(null);

  const projectNameById = new Map(allProjects.map((p) => [p.id, p.name]));
  const linkedTeams = allTeams.filter((t) => t.project === project.id);
  const otherTeams = allTeams.filter((t) => t.project !== project.id);

  const handleToggleTeam = async (team: GatewayTeam, link: boolean) => {
    setBusyTeamId(team.id);
    try {
      await linkTeamToProject(config, team.id, link ? project.id : null);
      onTeamsChanged();
      onNotify(
        link
          ? `Linked team "${team.name}" to ${project.name}.`
          : `Unlinked team "${team.name}" from ${project.name}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update team link.', 'error');
    } finally {
      setBusyTeamId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Agent Teams */}
      <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--accent)]" />
              Agent Teams
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Linked teams automatically inherit this project&apos;s workspace root and shared instructions when invoked.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAgentsPage}
            className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            Manage Agents &amp; Teams <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {allTeams.length === 0 ? (
          <div className="px-6 py-8 text-center">
            <p className="text-sm text-[var(--text-secondary)]">No agent teams defined yet.</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Create a multi-agent team in Agents &amp; Teams to link it to this project.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {linkedTeams.length > 0 && (
              <div className="px-4 py-2 bg-[var(--bg-elevated)]/50 text-[11px] font-medium text-[var(--text-muted)]">
                Linked to {project.name} ({linkedTeams.length})
              </div>
            )}
            {linkedTeams.map((team) => {
              const busy = busyTeamId === team.id;
              return (
                <div
                  key={team.id}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {team.name}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-[var(--text-muted)] truncate">
                      lead: {team.lead}
                      {team.members.length > 0 ? ` · members: ${team.members.join(', ')}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleTeam(team, false)}
                    disabled={busy}
                    className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--status-err)] hover:border-[var(--status-err)]/40 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Unlink className="w-3.5 h-3.5" />
                    )}
                    Unlink
                  </button>
                </div>
              );
            })}

            {otherTeams.length > 0 && (
              <div className="px-4 py-2 bg-[var(--bg-elevated)]/50 text-[11px] font-medium text-[var(--text-muted)]">
                Available Teams ({otherTeams.length})
              </div>
            )}
            {otherTeams.map((team) => {
              const busy = busyTeamId === team.id;
              const currentOwner = team.project ? projectNameById.get(team.project) || team.project : null;
              return (
                <div
                  key={team.id}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                        {team.name}
                      </span>
                      {currentOwner && (
                        <span className="text-[11px] font-mono text-[var(--text-muted)]">
                          · linked to {currentOwner}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-[var(--text-muted)] truncate">
                      lead: {team.lead}
                      {team.members.length > 0 ? ` · members: ${team.members.join(', ')}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleTeam(team, true)}
                    disabled={busy}
                    className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5" />
                    )}
                    {currentOwner ? 'Move here' : 'Link'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Project-Scoped Virtual Keys */}
      <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[var(--accent)]" />
              Project Virtual Keys
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              API keys scoped to this project automatically inherit its instructions, budget caps, and usage tracking.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenGatewayKeys}
            className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            Manage Virtual Keys <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {projectKeys.length === 0 ? (
          <div className="px-6 py-8 text-center">
            <p className="text-sm text-[var(--text-secondary)]">
              No virtual keys assigned to this project.
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Create a project-scoped virtual key in Gateway &amp; Routing to expose this project to external IDEs or CI workflows.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Name</th>
                  <th className="px-4 py-2.5 font-medium">Prefix</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium text-right">Requests</th>
                  <th className="px-4 py-2.5 font-medium text-right">Tokens</th>
                  <th className="px-4 py-2.5 font-medium text-right">Spend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {projectKeys.map((key) => (
                  <tr key={key.id} className="hover:bg-[var(--bg-hover)]/50">
                    <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">
                      {key.name}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[var(--text-muted)]">
                      {key.prefix || '—'}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[var(--text-secondary)]">
                      {key.enabled ? 'active' : 'disabled'}
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-right text-[var(--text-secondary)]">
                      {formatNumber(key.total_requests)}
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-right text-[var(--text-secondary)]">
                      {formatNumber(key.total_tokens)}
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-right text-[var(--text-primary)]">
                      ${(key.total_cost_usd || 0).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
