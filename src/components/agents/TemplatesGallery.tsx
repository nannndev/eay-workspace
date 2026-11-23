import React, { useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Crown,
  Loader2,
  Rocket,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import { GatewayAgent, GatewayTeam } from '../../types/gateway';
import {
  AGENT_TEMPLATES,
  AgentTemplateBlueprint,
  TEAM_TEMPLATES,
  TeamTemplateBlueprint,
  TemplateCategory,
} from '../../lib/agents/agentTeamTemplates';

const CATEGORY_LABELS: Array<{ id: 'all' | TemplateCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'engineering', label: 'Engineering' },
  { id: 'review', label: 'Review & Security' },
  { id: 'ops', label: 'QA & Debugging' },
  { id: 'research', label: 'Research' },
  { id: 'product', label: 'Product & Docs' },
];

export const AgentTemplatesGallery: React.FC<{
  existingAgents: GatewayAgent[];
  isConnected: boolean;
  deployingId: string | null;
  onQuickDeploy: (tpl: AgentTemplateBlueprint) => void;
  onCustomize: (tpl: AgentTemplateBlueprint) => void;
}> = ({ existingAgents, isConnected, deployingId, onQuickDeploy, onCustomize }) => {
  const [category, setCategory] = useState<'all' | TemplateCategory>('all');
  const existingNames = useMemo(() => new Set(existingAgents.map((a) => a.name)), [existingAgents]);

  const filtered = useMemo(
    () =>
      category === 'all'
        ? AGENT_TEMPLATES
        : AGENT_TEMPLATES.filter((t) => t.category === category),
    [category]
  );

  return (
    <div className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--accent)]" />
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Agent Templates ({AGENT_TEMPLATES.length})
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Deploy a ready-to-use specialist agent in 1 click, or customize its model & guardrails first.
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          {CATEGORY_LABELS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`px-2 py-1 text-[11px] rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                category === c.id
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {filtered.map((tpl) => {
          const installed = existingNames.has(tpl.name);
          const isDeploying = deployingId === tpl.id;
          return (
            <div
              key={tpl.id}
              className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 flex flex-col justify-between gap-2.5 hover:border-[var(--border-strong)] transition-colors"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] border border-[var(--accent)]/25 flex items-center justify-center shrink-0">
                      <Bot className="w-3.5 h-3.5 text-[var(--accent)]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {tpl.label}
                      </div>
                      <div className="text-[10px] font-mono text-[var(--text-muted)] truncate">
                        agent/{tpl.name}
                      </div>
                    </div>
                  </div>
                  {installed && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-mono shrink-0">
                      <Check className="w-2.5 h-2.5" />
                      <span>Added</span>
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-[var(--text-secondary)] m-0 leading-relaxed line-clamp-2">
                  {tpl.description}
                </p>

                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-muted)]">
                    <Wrench className="w-2.5 h-2.5" />
                    {tpl.mode}
                  </span>
                  {tpl.approval !== 'auto' && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-[10px] font-mono text-amber-400">
                      <Shield className="w-2.5 h-2.5" />
                      {tpl.approval}
                    </span>
                  )}
                  {tpl.maxSubagents > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-muted)]">
                      delegates: {tpl.maxSubagents}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={!isConnected || isDeploying}
                  onClick={() => onQuickDeploy(tpl)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
                >
                  {isDeploying ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Rocket className="w-3 h-3" />
                  )}
                  <span>{installed ? 'Update Agent' : 'Deploy Agent'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onCustomize(tpl)}
                  title="Open in Agent Editor to customize before saving"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>Customize</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const TeamTemplatesGallery: React.FC<{
  existingAgents: GatewayAgent[];
  existingTeams: GatewayTeam[];
  isConnected: boolean;
  deployingTeamId: string | null;
  onDeployTeam: (tpl: TeamTemplateBlueprint) => void;
}> = ({ existingAgents, existingTeams, isConnected, deployingTeamId, onDeployTeam }) => {
  const existingAgentNames = useMemo(
    () => new Set(existingAgents.map((a) => a.name)),
    [existingAgents]
  );
  const existingTeamNames = useMemo(
    () => new Set(existingTeams.map((t) => t.name.toLowerCase())),
    [existingTeams]
  );

  return (
    <div className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
      <div className="flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-[var(--accent)]" />
        <div>
          <div className="text-xs font-semibold text-[var(--text-primary)]">
            Team Blueprints ({TEAM_TEMPLATES.length})
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            1-click deploys the full roster and automatically creates any missing specialist agents.
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {TEAM_TEMPLATES.map((tpl) => {
          const isDeploying = deployingTeamId === tpl.id;
          const alreadyExists = existingTeamNames.has(tpl.rosterName.toLowerCase());
          const missingCount = tpl.agents.filter((a) => !existingAgentNames.has(a.name)).length;

          return (
            <div
              key={tpl.id}
              className="p-3.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 flex flex-col justify-between gap-3 hover:border-[var(--border-strong)] transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] border border-[var(--accent)]/25 flex items-center justify-center shrink-0">
                      <Users className="w-3.5 h-3.5 text-[var(--accent)]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {tpl.name}
                      </div>
                      <div className="text-[10px] font-mono text-[var(--text-muted)] truncate">
                        {tpl.rosterName} · {tpl.agents.length} agents
                      </div>
                    </div>
                  </div>
                  {alreadyExists && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-mono shrink-0">
                      <Check className="w-2.5 h-2.5" />
                      <span>Ready</span>
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-[var(--text-secondary)] m-0 leading-relaxed">
                  {tpl.description}
                </p>

                <div className="flex flex-wrap gap-1 pt-0.5">
                  {tpl.agents.map((ag) => {
                    const isLead = ag.name === tpl.lead;
                    const exists = existingAgentNames.has(ag.name);
                    return (
                      <span
                        key={ag.name}
                        title={
                          exists
                            ? `${ag.label} (already exists — will reuse)`
                            : `${ag.label} (will be auto-created)`
                        }
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-mono border ${
                          isLead
                            ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--text-primary)]'
                            : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {isLead && <Crown className="w-2.5 h-2.5 text-[var(--accent)]" />}
                        <span>{ag.name}</span>
                        {!exists && <span className="text-[9px] text-[var(--accent)]">+new</span>}
                      </span>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={!isConnected || isDeploying}
                onClick={() => onDeployTeam(tpl)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
              >
                {isDeploying ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Rocket className="w-3.5 h-3.5" />
                )}
                <span>
                  {isDeploying
                    ? 'Deploying Squad...'
                    : missingCount > 0
                    ? `Deploy Team (+${missingCount} agent${missingCount > 1 ? 's' : ''})`
                    : 'Deploy Team Roster'}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
