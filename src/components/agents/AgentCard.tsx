import React, { useState } from 'react';
import {
  Copy,
  MessageSquarePlus,
  Package,
  Pencil,
  Play,
  Power,
  Shield,
  Swords,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  GatewayAgent,
  GatewayAnalytics,
  GatewayConfig,
  GatewayEvent,
  GatewayHealth,
  GatewayLatencySample,
  GatewaySubagentRun,
  GatewayUsageRow,
} from '../../types/gateway';
import { deleteAgent, spawnSubagent, toggleAgent } from '../../lib/gateway';
import { BATTLE_ENABLED, buildBattleAgentUrl } from '../../lib/workspace/battleLink';
import { ProviderIcon } from '../gateway/ProviderIcon';
import { GatewayAgentStats } from '../gateway/GatewayAgentStats';
import { AgentCharacterAvatar } from './AgentCharacterAvatar';
import { CharacterMood } from '../../lib/agents/agentCharacters';

interface AgentCardProps {
  agent: GatewayAgent;
  config: GatewayConfig;
  isConnected: boolean;
  isEditing: boolean;
  usageLogs: GatewayUsageRow[];
  analytics: GatewayAnalytics | null;
  subagentTree: GatewaySubagentRun[];
  gatewayHealth?: GatewayHealth;
  latencyHistory?: GatewayLatencySample[];
  events?: GatewayEvent[];
  lastHeartbeatTs?: number;
  onLaunchAgentSession: (model: string, teamId?: string | null) => void;
  onExportPack: (agentName: string) => void;
  onDuplicate: (agent: GatewayAgent) => void;
  onEdit: (agent: GatewayAgent) => void;
  onDeleted: (agentName: string) => void;
  onRefresh: () => Promise<void>;
  onStatus: (msg: string) => void;
}

export const AgentCard: React.FC<AgentCardProps> = ({
  agent: ag,
  config,
  isConnected,
  isEditing,
  usageLogs,
  analytics,
  subagentTree,
  gatewayHealth,
  latencyHistory,
  events,
  lastHeartbeatTs,
  onLaunchAgentSession,
  onExportPack,
  onDuplicate,
  onEdit,
  onDeleted,
  onRefresh,
  onStatus,
}) => {
  const [isRunningBox, setIsRunningBox] = useState(false);
  const [runPrompt, setRunPrompt] = useState('');
  const [dispatchingRun, setDispatchingRun] = useState(false);

  const isAgentEnabled = ag.enabled ?? true;

  const agentRuns = subagentTree.filter(
    (r) => r.agent === ag.name || r.agent === `agent/${ag.name}`
  );
  const liveMood: CharacterMood = agentRuns.some((r) => r.status === 'running')
    ? 'working'
    : agentRuns.some((r) => r.status === 'failed')
    ? 'error'
    : !isAgentEnabled
    ? 'idle'
    : agentRuns.some((r) => r.status === 'completed')
    ? 'done'
    : 'idle';

  const handleDispatchWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!runPrompt.trim() || !isConnected) return;
    setDispatchingRun(true);
    onStatus('');
    try {
      await spawnSubagent(config, {
        role: ag.name,
        model: `agent/${ag.name}`,
        prompt: runPrompt.trim(),
        skills: ag.skills,
        mcp: ag.mcp,
      });
      setRunPrompt('');
      setIsRunningBox(false);
      await onRefresh();
      onStatus(
        `Dispatched background worker for agent/${ag.name}. Watch live progress in Agent Tree.`
      );
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Failed to dispatch background worker.');
    } finally {
      setDispatchingRun(false);
    }
  };

  return (
    <div
      className={`p-4 rounded-[var(--radius-base)] border bg-[var(--bg-surface)] space-y-3 transition-colors ${
        isEditing
          ? 'border-[var(--accent)] shadow-[0_0_20px_-10px_var(--accent-soft)]'
          : !isAgentEnabled
            ? 'border-[var(--border-subtle)] opacity-70'
            : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <AgentCharacterAvatar
            agentName={ag.name}
            mood={liveMood}
            variant="stage"
            className="mt-0.5"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <div className="text-sm font-semibold text-[var(--text-primary)] font-mono truncate">
                agent/{ag.name}
              </div>
              {!isAgentEnabled && (
                <span className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-muted)]">
                  paused
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-1">
              <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-secondary)]">
                <ProviderIcon value={ag.model} size={11} />
                <span>{ag.model}</span>
              </span>
              {ag.tool_policy?.mode && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-muted)]">
                  <Wrench className="w-2.5 h-2.5" />
                  {ag.tool_policy.mode}
                </span>
              )}
              {ag.tool_policy?.approval && ag.tool_policy.approval !== 'auto' && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-[10px] font-mono text-amber-400">
                  <Shield className="w-2.5 h-2.5" />
                  {ag.tool_policy.approval}
                </span>
              )}
              {ag.tool_policy?.max_subagents ? (
                <span className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-muted)]">
                  subagents: {ag.tool_policy.max_subagents}
                </span>
              ) : null}
              {ag.temperature !== undefined && (
                <span className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-muted)]">
                  temp: {ag.temperature}
                </span>
              )}
              {ag.max_tokens ? (
                <span className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-muted)]">
                  max: {ag.max_tokens} tok
                </span>
              ) : null}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!isAgentEnabled}
            onClick={() => onLaunchAgentSession(`agent/${ag.name}`)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 transition-opacity whitespace-nowrap cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Chat</span>
          </button>
          <button
            type="button"
            disabled={!isConnected || !isAgentEnabled}
            onClick={() => {
              setIsRunningBox((v) => !v);
              setRunPrompt('');
            }}
            title="Dispatch background worker run via POST /gateway/subagents"
            className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap disabled:opacity-40 cursor-pointer ${
              isRunningBox
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Play className="w-3 h-3" />
            <span>Run</span>
          </button>
          <button
            type="button"
            disabled={!isConnected}
            onClick={async () => {
              try {
                const updated = await toggleAgent(config, ag.name);
                await onRefresh();
                onStatus(`agent/${ag.name} ${updated.enabled ? 'enabled' : 'paused'}.`);
              } catch (err) {
                onStatus(err instanceof Error ? err.message : 'Failed to toggle agent.');
              }
            }}
            aria-label={isAgentEnabled ? `Pause ${ag.name}` : `Enable ${ag.name}`}
            title={isAgentEnabled ? 'Pause agent' : 'Enable agent'}
            className={`p-1.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
              isAgentEnabled
                ? 'text-emerald-400 hover:bg-[var(--bg-hover)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
          </button>
          {BATTLE_ENABLED && (
            <a
              href={buildBattleAgentUrl(ag, config)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Compare ${ag.name} in eay-battle`}
              title="Compare this agent profile head-to-head in eay-battle"
              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap no-underline"
            >
              <Swords className="w-3 h-3 text-[var(--icon-accent)]" />
              <span>Battle</span>
            </a>
          )}
          <button
            type="button"
            onClick={() => onExportPack(ag.name)}
            aria-label={`Export ${ag.name} pack`}
            title="Export agent + linked skills as portable pack"
            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <Package className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDuplicate(ag)}
            aria-label={`Duplicate ${ag.name}`}
            title="Duplicate agent profile"
            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onEdit(ag)}
            aria-label={`Edit ${ag.name}`}
            title="Edit agent profile"
            className={`p-1.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
              isEditing
                ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={async () => {
              await deleteAgent(config, ag.name);
              onDeleted(ag.name);
              await onRefresh();
            }}
            aria-label={`Delete ${ag.name}`}
            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-red-400 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {ag.description && (
        <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">{ag.description}</p>
      )}
      {ag.personality && (
        <p className="text-[11px] text-[var(--text-muted)] line-clamp-2 m-0 font-mono bg-[var(--bg-canvas)]/60 px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)]/60">
          {ag.personality}
        </p>
      )}
      {((ag.skills && ag.skills.length > 0) || (ag.mcp && ag.mcp.length > 0)) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {(ag.skills || []).map((sk) => (
            <span
              key={`sk-${sk}`}
              className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--accent)]/25"
            >
              +{sk}
            </span>
          ))}
          {(ag.mcp || []).map((m) => (
            <span
              key={`mcp-${m}`}
              className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[var(--bg-canvas)] text-[var(--text-secondary)] border border-[var(--border-subtle)]"
            >
              mcp:{m}
            </span>
          ))}
        </div>
      )}

      {isRunningBox && (
        <form
          onSubmit={handleDispatchWorker}
          className="p-3 rounded-[var(--radius-sm)] border border-[var(--accent)]/40 bg-[var(--bg-canvas)] space-y-2"
        >
          <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-secondary)]">
            <span>Dispatch background worker · agent/{ag.name}</span>
            <button
              type="button"
              onClick={() => setIsRunningBox(false)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={runPrompt}
              onChange={(e) => setRunPrompt(e.target.value)}
              placeholder={`Give agent/${ag.name} a background task...`}
              className="flex-1 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={!runPrompt.trim() || dispatchingRun}
              className="px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              {dispatchingRun ? 'Running...' : 'Dispatch'}
            </button>
          </div>
        </form>
      )}

      <GatewayAgentStats
        variant="card"
        agentName={ag.name}
        usageLogs={usageLogs}
        analytics={analytics}
        subagentTree={subagentTree}
        gatewayHealth={gatewayHealth}
        latencyHistory={latencyHistory}
        events={events}
        lastHeartbeatTs={lastHeartbeatTs}
      />
    </div>
  );
};
