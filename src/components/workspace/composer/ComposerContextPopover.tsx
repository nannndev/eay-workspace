import React, { useRef } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import {
  GatewayMcpServer,
  GatewaySkill,
  GatewayTeam,
  InferenceProtocol,
  WorkspaceSession,
} from '../../../types/gateway';
import { CustomSelect } from '../../ui/CustomSelect';
import { AnchoredPopover } from '../../ui/AnchoredPopover';

interface ComposerContextPopoverProps {
  session: WorkspaceSession;
  teams: GatewayTeam[];
  skills: GatewaySkill[];
  mcpServers: GatewayMcpServer[];
  activeContextCount: number;
  isOpen: boolean;
  compact?: boolean;
  hideTrigger?: boolean;
  externalAnchorRef?: React.RefObject<HTMLElement | null>;
  onToggle: () => void;
  onClose: () => void;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  onOpenProtocols: () => void;
}

export const ComposerContextPopover: React.FC<ComposerContextPopoverProps> = ({
  session,
  teams,
  skills,
  mcpServers,
  activeContextCount,
  isOpen,
  compact = false,
  hideTrigger = false,
  externalAnchorRef,
  onToggle,
  onClose,
  onUpdateSession,
  onOpenProtocols,
}) => {
  const internalBtnRef = useRef<HTMLButtonElement | null>(null);
  const effectiveAnchorRef = externalAnchorRef || internalBtnRef;

  return (
    <div className="relative shrink-0">
      {!hideTrigger && (
        <button
          ref={internalBtnRef}
          type="button"
          data-whip-target="context-btn"
          onClick={onToggle}
          aria-label={
            activeContextCount > 0 ? `Context (${activeContextCount})` : 'Context'
          }
          title="Gateway Request Context (Skills, Team, MCP, Guardrails)"
          className={`inline-flex items-center gap-1 ${
            compact ? 'h-7 px-2' : 'h-7 gap-1.5 px-2'
          } text-xs rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap cursor-pointer ${
            activeContextCount > 0 || isOpen
              ? 'border-[var(--accent)]/35 bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
              : 'border-transparent bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
          {compact ? (
            activeContextCount > 0 ? (
              <span className="font-mono text-[11px] tabular-nums">{activeContextCount}</span>
            ) : null
          ) : (
            <span>Context{activeContextCount > 0 ? ` (${activeContextCount})` : ''}</span>
          )}
        </button>
      )}

      <AnchoredPopover
        open={isOpen}
        anchorRef={effectiveAnchorRef}
        onClose={onClose}
        placement="top-start"
        width={320}
        maxHeight={460}
        role="dialog"
        ariaLabel="Gateway Request Context"
        className="bg-[var(--bg-surface)] p-4 space-y-4"
      >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Gateway Request Context
              </span>
              <button
                type="button"
                onClick={onClose}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Team Roster (x-eay-team) */}
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                Team Roster (x-eay-team)
              </label>
              <CustomSelect
                value={session.teamId || ''}
                onChange={(val) =>
                  onUpdateSession((prev) => {
                    const picked = val ? teams.find((t) => t.id === val) : null;
                    if (picked?.lead) {
                      const currentAgent = prev.model.startsWith('agent/')
                        ? prev.model.slice('agent/'.length)
                        : null;
                      const alreadyOnTeam = currentAgent && picked.members.includes(currentAgent);
                      return {
                        ...prev,
                        teamId: picked.id,
                        model: alreadyOnTeam ? prev.model : `agent/${picked.lead}`,
                      };
                    }
                    const prevTeam = prev.teamId ? teams.find((t) => t.id === prev.teamId) : null;
                    const wasTeamLead = prevTeam?.lead && prev.model === `agent/${prevTeam.lead}`;
                    return {
                      ...prev,
                      teamId: null,
                      model: wasTeamLead ? 'auto' : prev.model,
                    };
                  })
                }
                options={[
                  { value: '', label: 'None (single model/agent)' },
                  ...teams.map((t) => ({
                    value: t.id,
                    label: `${t.name} (${t.members.length} agents · lead: ${t.lead})`,
                  })),
                ]}
              />
            </div>

            {/* Skills (x-eay-skills) */}
            <div>
              <span className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1.5">
                Skills (x-eay-skills)
              </span>
              {skills.length === 0 ? (
                <div className="text-[11px] text-[var(--text-muted)]">
                  No gateway skills loaded.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSession((prev) => ({
                        ...prev,
                        skills: prev.skills.includes('*') ? [] : ['*'],
                      }))
                    }
                    className={`px-2 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors ${
                      session.skills.includes('*')
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    * (All enabled)
                  </button>
                  {skills.map((s) => {
                    const active =
                      session.skills.includes('*') || session.skills.includes(s.name);
                    return (
                      <button
                        key={s.name}
                        type="button"
                        onClick={() =>
                          onUpdateSession((prev) => {
                            const withoutWildcard = prev.skills.filter((k) => k !== '*');
                            const wasExplicit = withoutWildcard.includes(s.name);
                            return {
                              ...prev,
                              skills: wasExplicit
                                ? withoutWildcard.filter((k) => k !== s.name)
                                : [...withoutWildcard, s.name],
                            };
                          })
                        }
                        className={`px-2 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        +{s.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* MCP Servers (x-eay-mcp) */}
            <div>
              <span className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1.5">
                MCP Tools (x-eay-mcp)
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSession((prev) => ({
                      ...prev,
                      mcpServers: prev.mcpServers.includes('*') ? [] : ['*'],
                    }))
                  }
                  className={`px-2 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors ${
                    session.mcpServers.includes('*')
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  * (All enabled)
                </button>
                {mcpServers.map((srv) => {
                  const active = session.mcpServers.includes(srv.name);
                  return (
                    <button
                      key={srv.name}
                      type="button"
                      onClick={() =>
                        onUpdateSession((prev) => {
                          const filtered = prev.mcpServers.filter((x) => x !== '*');
                          return {
                            ...prev,
                            mcpServers: active
                              ? filtered.filter((x) => x !== srv.name)
                              : [...filtered, srv.name],
                          };
                        })
                      }
                      className={`px-2 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {srv.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Guardrails & Inference Protocol */}
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
              <div>
                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                  Inference Endpoint Protocol
                </label>
                <CustomSelect
                  mono
                  size="sm"
                  value={session.protocol || 'chat_completions'}
                  onChange={(val) =>
                    onUpdateSession((prev) => ({
                      ...prev,
                      protocol: val as InferenceProtocol,
                    }))
                  }
                  options={[
                    {
                      value: 'chat_completions',
                      label: 'POST /v1/chat/completions',
                      sublabel: 'OpenAI Chat Completions SSE',
                    },
                    {
                      value: 'responses',
                      label: 'POST /v1/responses',
                      sublabel: 'OpenAI Responses API',
                    },
                    {
                      value: 'messages',
                      label: 'POST /v1/messages',
                      sublabel: 'Anthropic Native Messages API',
                    },
                  ]}
                />
              </div>
              <label className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                <span>Redact secrets (x-eay-redact)</span>
                <input
                  type="checkbox"
                  checked={session.redactSecrets}
                  onChange={(e) =>
                    onUpdateSession((prev) => ({
                      ...prev,
                      redactSecrets: e.target.checked,
                    }))
                  }
                  className="accent-[var(--accent)]"
                />
              </label>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-[var(--text-secondary)]">Temperature</span>
                <input
                  type="number"
                  min={0}
                  max={2}
                  step={0.1}
                  value={session.temperature}
                  onChange={(e) =>
                    onUpdateSession((prev) => ({
                      ...prev,
                      temperature: Number(e.target.value),
                    }))
                  }
                  className="w-16 px-2 py-1 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] tabular-nums outline-none"
                />
              </div>
              <button
                type="button"
                onClick={onOpenProtocols}
                className="w-full py-1.5 px-2.5 text-[11px] font-mono rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors text-left cursor-pointer"
              >
                Open /v1/embeddings &amp; Protocol Tester →
              </button>
            </div>
      </AnchoredPopover>
    </div>
  );
};
