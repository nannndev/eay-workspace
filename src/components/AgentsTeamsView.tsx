import React, { useState } from 'react';
import {
  Bot,
  MessageSquarePlus,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  GatewayAgent,
  GatewayAnalytics,
  GatewayConfig,
  GatewayEvent,
  GatewayHealth,
  GatewayLatencySample,
  GatewayMcpServer,
  GatewayProject,
  GatewaySkill,
  GatewaySubagentRun,
  GatewayTeam,
  GatewayUsageRow,
  ToolPolicy,
} from '../types/gateway';
import { GatewayAgentStats } from './GatewayAgentStats';
import {
  deleteAgent,
  deleteSkill,
  deleteTeam,
  linkTeamToProject,
  saveTeam,
  toggleSkill,
  upsertAgent,
  upsertSkill,
} from '../lib/gatewayClient';

interface AgentsTeamsViewProps {
  config: GatewayConfig;
  isConnected: boolean;
  gatewayHealth?: GatewayHealth;
  latencyHistory?: GatewayLatencySample[];
  events?: GatewayEvent[];
  lastHeartbeatTs?: number;
  onPingGateway?: () => Promise<void> | void;
  agents: GatewayAgent[];
  teams: GatewayTeam[];
  skills: GatewaySkill[];
  mcpServers: GatewayMcpServer[];
  projects: GatewayProject[];
  usageLogs?: GatewayUsageRow[];
  analytics?: GatewayAnalytics | null;
  subagentTree?: GatewaySubagentRun[];
  onRefresh: () => Promise<void>;
  onLaunchAgentSession: (model: string, teamId?: string | null) => void;
}

export const AgentsTeamsView: React.FC<AgentsTeamsViewProps> = ({
  config,
  isConnected,
  gatewayHealth,
  latencyHistory = [],
  events = [],
  lastHeartbeatTs,
  onPingGateway,
  agents,
  teams,
  skills,
  mcpServers,
  projects,
  usageLogs = [],
  analytics = null,
  subagentTree = [],
  onRefresh,
  onLaunchAgentSession,
}) => {
  const [tab, setTab] = useState<'agents' | 'teams' | 'skills'>('agents');
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Agent form state
  const [agentName, setAgentName] = useState('');
  const [agentDesc, setAgentDesc] = useState('');
  const [agentModel, setAgentModel] = useState('auto');
  const [agentPersonality, setAgentPersonality] = useState('');
  const [agentTemp, setAgentTemp] = useState(0.3);
  const [agentSkills, setAgentSkills] = useState<string[]>([]);
  const [agentMcp, setAgentMcp] = useState<string[]>([]);
  const [policyMode, setPolicyMode] = useState<NonNullable<ToolPolicy['mode']>>('all');
  const [policyApproval, setPolicyApproval] =
    useState<NonNullable<ToolPolicy['approval']>>('auto');
  const [maxSubagents, setMaxSubagents] = useState(0);

  // Team form state
  const [teamName, setTeamName] = useState('');
  const [teamLead, setTeamLead] = useState('');
  const [teamMembers, setTeamMembers] = useState<string[]>([]);

  // Skill form state
  const [skillName, setSkillName] = useState('');
  const [skillDesc, setSkillDesc] = useState('');
  const [skillPrompt, setSkillPrompt] = useState('');

  const handleSaveAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentName.trim()) return;
    setBusy(true);
    setStatusMsg('');
    try {
      await upsertAgent(config, {
        name: agentName.trim(),
        description: agentDesc.trim() || undefined,
        model: agentModel.trim() || 'auto',
        personality: agentPersonality.trim() || undefined,
        temperature: agentTemp,
        skills: agentSkills,
        mcp: agentMcp,
        tool_policy: {
          mode: policyMode,
          approval: policyApproval,
          max_subagents: maxSubagents,
        },
      });
      setAgentName('');
      setAgentDesc('');
      setAgentPersonality('');
      setAgentSkills([]);
      setAgentMcp([]);
      setMaxSubagents(0);
      await onRefresh();
      setStatusMsg('Agent profile saved.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save agent.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim() || teamMembers.length === 0) return;
    setBusy(true);
    setStatusMsg('');
    try {
      await saveTeam(config, {
        name: teamName.trim(),
        lead: teamLead || teamMembers[0],
        members: teamMembers,
      });
      setTeamName('');
      setTeamLead('');
      setTeamMembers([]);
      await onRefresh();
      setStatusMsg('Team roster saved.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save team.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillName.trim() || !skillPrompt.trim()) return;
    setBusy(true);
    setStatusMsg('');
    try {
      await upsertSkill(config, {
        name: skillName.trim(),
        description: skillDesc.trim() || undefined,
        prompt: skillPrompt.trim(),
      });
      setSkillName('');
      setSkillDesc('');
      setSkillPrompt('');
      await onRefresh();
      setStatusMsg('Skill preset saved.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save skill.');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadSkillMd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const baseName = file.name.replace(/\.md$/i, '').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    setSkillName(baseName || 'imported-skill');
    setSkillDesc(`Imported from ${file.name}`);
    setSkillPrompt(text);
    e.target.value = '';
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)] p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Sub-navigation bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] m-0">
              Agents, Rosters & Skills
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-1 m-0">
              Configure reusable agent personalities, delegation rosters (x-eay-team), and context skills (x-eay-skills).
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            {(
              [
                { id: 'agents', label: `Agents (${agents.length})` },
                { id: 'teams', label: `Teams (${teams.length})` },
                { id: 'skills', label: `Skills (${skills.length})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {statusMsg && (
          <div className="px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]">
            {statusMsg}
          </div>
        )}

        {!isConnected && (
          <div className="px-4 py-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)]">
            Gateway is currently offline. Connect to your local <code className="font-mono">eay-gateway</code> instance to load and save persistent agents, teams, and skills.
          </div>
        )}

        {/* AGENTS TAB */}
        {tab === 'agents' && (
          <div className="space-y-6">
            {(agents.length > 0 || usageLogs.some((l) => Boolean(l.agent)) || gatewayHealth) && (
              <GatewayAgentStats
                variant="overview"
                agents={agents}
                usageLogs={usageLogs}
                analytics={analytics}
                subagentTree={subagentTree}
                gatewayHealth={gatewayHealth}
                latencyHistory={latencyHistory}
                events={events}
                lastHeartbeatTs={lastHeartbeatTs}
                onPingGateway={onPingGateway}
              />
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* List */}
              <div className="lg:col-span-7 space-y-3">
              {agents.length === 0 ? (
                <div className="p-8 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center">
                  <Bot className="w-6 h-6 text-[var(--text-muted)] mx-auto mb-2" />
                  <div className="text-sm font-medium text-[var(--text-primary)]">
                    No saved agents yet
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    Create a specialist agent (e.g. reviewer, researcher, frontend) usable via <code className="font-mono">model: agent/&lt;name&gt;</code>.
                  </p>
                </div>
              ) : (
                agents.map((ag) => (
                  <div
                    key={ag.name}
                    className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--text-primary)] font-mono">
                          agent/{ag.name}
                        </div>
                        <div className="text-xs text-[var(--text-muted)] mt-0.5 font-mono">
                          {ag.model}
                          {ag.tool_policy?.mode ? ` · tools: ${ag.tool_policy.mode}` : ''}
                          {ag.tool_policy?.approval ? ` · approval: ${ag.tool_policy.approval}` : ''}
                          {ag.tool_policy?.max_subagents
                            ? ` · max_subagents: ${ag.tool_policy.max_subagents}`
                            : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onLaunchAgentSession(`agent/${ag.name}`)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          <span>Chat</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteAgent(config, ag.name);
                            await onRefresh();
                          }}
                          aria-label={`Delete ${ag.name}`}
                          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-red-400 hover:bg-[var(--bg-hover)] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {ag.description && (
                      <p className="text-xs text-[var(--text-secondary)] m-0">{ag.description}</p>
                    )}
                    {ag.personality && (
                      <p className="text-xs text-[var(--text-muted)] line-clamp-2 m-0 font-mono">
                        {ag.personality}
                      </p>
                    )}
                    {((ag.skills && ag.skills.length > 0) || (ag.mcp && ag.mcp.length > 0)) && (
                      <div className="text-[11px] font-mono text-[var(--text-muted)]">
                        {ag.skills && ag.skills.length > 0 && `skills: ${ag.skills.join(', ')}`}
                        {ag.skills?.length && ag.mcp?.length ? ' · ' : ''}
                        {ag.mcp && ag.mcp.length > 0 && `mcp: ${ag.mcp.join(', ')}`}
                      </div>
                    )}

                    {/* Per-Agent Performance Metrics */}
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
                ))
              )}
            </div>

            {/* Create form */}
            <form
              onSubmit={handleSaveAgent}
              className="lg:col-span-5 p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
            >
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Create or Update Agent
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">Name</label>
                  <input
                    type="text"
                    value={agentName}
                    onChange={(e) => setAgentName(e.target.value)}
                    placeholder="researcher"
                    className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">Model ID</label>
                  <input
                    type="text"
                    value={agentModel}
                    onChange={(e) => setAgentModel(e.target.value)}
                    placeholder="auto/coding"
                    className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Short Description (shown to delegating leads)
                </label>
                <input
                  type="text"
                  value={agentDesc}
                  onChange={(e) => setAgentDesc(e.target.value)}
                  placeholder="Reviews architecture and verifies edge cases"
                  className="w-full px-3 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Personality / System Prompt
                </label>
                <textarea
                  value={agentPersonality}
                  onChange={(e) => setAgentPersonality(e.target.value)}
                  rows={3}
                  placeholder="Be direct, verify assumptions against docs, prefer minimal changes."
                  className="w-full px-3 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                    Tool Mode
                  </label>
                  <select
                    value={policyMode}
                    onChange={(e) =>
                      setPolicyMode(e.target.value as NonNullable<ToolPolicy['mode']>)
                    }
                    className="w-full px-2 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  >
                    <option value="all">all</option>
                    <option value="read_only">read_only</option>
                    <option value="none">none</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                    Approval
                  </label>
                  <select
                    value={policyApproval}
                    onChange={(e) =>
                      setPolicyApproval(e.target.value as NonNullable<ToolPolicy['approval']>)
                    }
                    className="w-full px-2 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  >
                    <option value="auto">auto</option>
                    <option value="manual_for_writes">manual_for_writes</option>
                    <option value="manual">manual</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                    Max Subagents
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={8}
                    value={maxSubagents}
                    onChange={(e) => setMaxSubagents(Number(e.target.value))}
                    className="w-full px-2 py-1.5 text-xs font-mono tabular-nums rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                    Temperature
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={2}
                    step={0.1}
                    value={agentTemp}
                    onChange={(e) => setAgentTemp(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                    MCP Servers
                  </label>
                  <input
                    type="text"
                    value={agentMcp.join(', ')}
                    onChange={(e) =>
                      setAgentMcp(
                        e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean)
                      )
                    }
                    placeholder={mcpServers.map((m) => m.name).join(', ') || 'filesystem'}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy || !isConnected || !agentName.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 transition-opacity"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save Agent Profile</span>
              </button>
            </form>
            </div>
          </div>
        )}

        {/* TEAMS TAB */}
        {tab === 'teams' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-3">
              {teams.length === 0 ? (
                <div className="p-8 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center">
                  <Users className="w-6 h-6 text-[var(--text-muted)] mx-auto mb-2" />
                  <div className="text-sm font-medium text-[var(--text-primary)]">
                    No team rosters assembled
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    Assemble saved agents into a roster (tm_...) so the lead delegates strictly within that team.
                  </p>
                </div>
              ) : (
                teams.map((tm) => (
                  <div
                    key={tm.id}
                    className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--text-primary)]">
                          {tm.name}
                        </div>
                        <div className="text-xs font-mono text-[var(--text-muted)] mt-1">
                          {tm.id} · lead: {tm.lead} · members: {tm.members.join(', ')}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onLaunchAgentSession(`agent/${tm.lead}`, tm.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          <span>Open Team Session</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteTeam(config, tm.id);
                            await onRefresh();
                          }}
                          aria-label={`Delete team ${tm.name}`}
                          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-red-400 hover:bg-[var(--bg-hover)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-[var(--border-subtle)] text-xs">
                      <span className="text-[var(--text-muted)]">Linked Project</span>
                      <select
                        disabled={!isConnected}
                        value={tm.project || ''}
                        onChange={async (e) => {
                          const nextProject = e.target.value || null;
                          try {
                            await linkTeamToProject(config, tm.id, nextProject);
                            await onRefresh();
                            setStatusMsg(
                              nextProject
                                ? `Linked team ${tm.name} to project ${nextProject}.`
                                : `Unlinked team ${tm.name} from project.`
                            );
                          } catch (err) {
                            setStatusMsg(
                              err instanceof Error ? err.message : 'Failed to link project.'
                            );
                          }
                        }}
                        className="px-2.5 py-1 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none disabled:opacity-50"
                      >
                        <option value="">No project (global)</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleSaveTeam}
              className="lg:col-span-5 p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
            >
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Assemble Team Roster
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Roster Name
                </label>
                <input
                  type="text"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="product-squad"
                  className="w-full px-3 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <span className="block text-xs text-[var(--text-secondary)] mb-1.5">
                  Select Saved Agents
                </span>
                {agents.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] m-0">
                    Create at least one agent first before assembling a team roster.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {agents.map((ag) => {
                      const selected = teamMembers.includes(ag.name);
                      return (
                        <button
                          key={ag.name}
                          type="button"
                          onClick={() =>
                            setTeamMembers((prev) =>
                              selected ? prev.filter((x) => x !== ag.name) : [...prev, ag.name]
                            )
                          }
                          className={`px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] border transition-colors ${
                            selected
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {ag.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {teamMembers.length > 0 && (
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    Lead Speaker
                  </label>
                  <select
                    value={teamLead || teamMembers[0]}
                    onChange={(e) => setTeamLead(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  >
                    {teamMembers.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !isConnected || !teamName.trim() || teamMembers.length === 0}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save Roster</span>
              </button>
            </form>
          </div>
        )}

        {/* SKILLS TAB */}
        {tab === 'skills' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-3">
              {skills.length === 0 ? (
                <div className="p-8 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center">
                  <Sparkles className="w-6 h-6 text-[var(--text-muted)] mx-auto mb-2" />
                  <div className="text-sm font-medium text-[var(--text-primary)]">
                    No skill presets yet
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    Upload a SKILL.md or define reusable prompt rules injected via <code className="font-mono">x-eay-skills</code>.
                  </p>
                </div>
              ) : (
                skills.map((sk) => (
                  <div
                    key={sk.name}
                    className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold font-mono text-[var(--text-primary)]">
                          +{sk.name}
                        </div>
                        {sk.description && (
                          <div className="text-xs text-[var(--text-muted)] mt-0.5">
                            {sk.description}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await toggleSkill(config, sk.name, !sk.enabled);
                            await onRefresh();
                          }}
                          className={`px-2.5 py-1 text-xs rounded-[var(--radius-sm)] border transition-colors ${
                            sk.enabled
                              ? 'border-[var(--accent)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                          }`}
                        >
                          {sk.enabled ? 'Enabled' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteSkill(config, sk.name);
                            await onRefresh();
                          }}
                          aria-label={`Delete skill ${sk.name}`}
                          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-red-400 hover:bg-[var(--bg-hover)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs font-mono text-[var(--text-secondary)] line-clamp-3 m-0">
                      {sk.prompt}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleSaveSkill}
              className="lg:col-span-5 p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  Create or Import Skill
                </div>
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Load SKILL.md</span>
                  <input
                    type="file"
                    accept=".md,.txt"
                    onChange={handleUploadSkillMd}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Skill Name
                </label>
                <input
                  type="text"
                  value={skillName}
                  onChange={(e) => setSkillName(e.target.value)}
                  placeholder="react-best-practices"
                  className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={skillDesc}
                  onChange={(e) => setSkillDesc(e.target.value)}
                  placeholder="Performance and architecture guidelines"
                  className="w-full px-3 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Skill Prompt Instructions
                </label>
                <textarea
                  value={skillPrompt}
                  onChange={(e) => setSkillPrompt(e.target.value)}
                  rows={6}
                  placeholder="Paste markdown guidelines or SKILL.md instructions..."
                  className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <button
                type="submit"
                disabled={busy || !isConnected || !skillName.trim() || !skillPrompt.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save Skill</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
