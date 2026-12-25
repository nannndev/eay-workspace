import React from 'react';
import { X } from 'lucide-react';
import { GatewayProjectDetail, GatewayProjectUsage } from '../../types/gateway';
import { formatCost, formatTokens } from '../../lib/gateway/format/gatewayAgentStatsFormat';

interface ProjectsPanelInspectorProps {
  inspectingProject: {
    detail: GatewayProjectDetail;
    usage: GatewayProjectUsage;
  };
  setInspectingProject: (value: null) => void;
}

/** Modal with one project's 7-day usage totals and its linked keys, teams and sessions. */
export const ProjectsPanelInspector: React.FC<ProjectsPanelInspectorProps> = ({
  inspectingProject,
  setInspectingProject,
}) => {
  return (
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
                {(inspectingProject.usage.totals?.requests ?? 0).toLocaleString('en-US')}
              </div>
            </div>
            <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
              <div className="text-[var(--text-muted)]">Tokens</div>
              <div className="text-base font-semibold mt-0.5">
                {formatTokens(
                  inspectingProject.usage.totals?.tokens ??
                  (inspectingProject.usage.totals?.input_tokens || 0) +
                    (inspectingProject.usage.totals?.output_tokens || 0)
                )}
              </div>
            </div>
            <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
              <div className="text-[var(--text-muted)]">Est. Cost</div>
              <div className="text-base font-semibold mt-0.5">
                {formatCost(
                  inspectingProject.usage.totals?.cost ??
                  inspectingProject.usage.totals?.estimated_cost ??
                  0
                )}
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
  );
};
