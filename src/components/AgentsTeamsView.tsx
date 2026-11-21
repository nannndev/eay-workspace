import React, { useMemo, useState } from 'react';
import { useGateway } from '../hooks/useGatewayConnection';
import {
  useAgents,
  useTeams,
  useSkills,
  useMcpServers,
  useProjects,
  useUsageLogs,
  useAnalytics,
  useSubagentTree,
  useModels,
  useCombos,
  useProviders,
} from '../hooks/gatewayQueries';
import {
  Bot,
  ChevronDown,
  Crown,
  MessageSquarePlus,
  Pencil,
  Play,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { GatewayAgent, GatewaySkill, GatewayTeam, ToolPolicy } from '../types/gateway';
import { GatewayAgentStats } from './GatewayAgentStats';
import { GatewayModelCombobox } from './agents/GatewayModelCombobox';
import {
  deleteAgent,
  deleteSkill,
  deleteTeam,
  linkTeamToProject,
  saveTeam,
  spawnSubagent,
  toggleSkill,
  upsertAgent,
  upsertSkill,
} from '../lib/gatewayClient';

interface AgentsTeamsViewProps {
  onLaunchAgentSession: (model: string, teamId?: string | null) => void;
}

export const AgentsTeamsView: React.FC<AgentsTeamsViewProps> = ({
  onLaunchAgentSession,
}) => {
  const {
    config,
    isConnected,
    health: gatewayHealth,
    latencyHistory,
    liveEvents: events,
    lastHeartbeatTs,
    ping: onPingGateway,
    refresh: onRefresh,
  } = useGateway();
  const { data: agents = [] } = useAgents();
  const { data: teams = [] } = useTeams();
  const { data: skills = [] } = useSkills();
  const { data: mcpServers = [] } = useMcpServers();
  const { data: projects = [] } = useProjects();
  const { data: usageLogs = [] } = useUsageLogs();
  const { data: analytics = null } = useAnalytics();
  const { data: subagentTree = [] } = useSubagentTree();
  const { data: models = [] } = useModels();
  const { data: combos = {} } = useCombos();
  const { data: providers = [] } = useProviders();
  const [tab, setTab] = useState<'agents' | 'teams' | 'skills'>('agents');
  const [agentSearch, setAgentSearch] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Quick background run state per agent card
  const [runningAgentName, setRunningAgentName] = useState<string | null>(null);
  const [runPrompt, setRunPrompt] = useState('');
  const [dispatchingRun, setDispatchingRun] = useState(false);

  // Agent form state
  const [editingAgentName, setEditingAgentName] = useState<string | null>(null);
  const [agentName, setAgentName] = useState('');
  const [agentDesc, setAgentDesc] = useState('');
  const [agentModel, setAgentModel] = useState('auto');
  const [agentPersonality, setAgentPersonality] = useState('');
  const [agentTemp, setAgentTemp] = useState(0.3);
  const [agentMaxTokens, setAgentMaxTokens] = useState('');
  const [agentSkills, setAgentSkills] = useState<string[]>([]);
  const [agentMcp, setAgentMcp] = useState<string[]>([]);
  const [policyMode, setPolicyMode] = useState<NonNullable<ToolPolicy['mode']>>('all');
  const [policyApproval, setPolicyApproval] =
    useState<NonNullable<ToolPolicy['approval']>>('auto');
  const [maxSubagents, setMaxSubagents] = useState(0);
  const [policyAllow, setPolicyAllow] = useState('');
  const [policyDeny, setPolicyDeny] = useState('');
  const [advancedPolicyOpen, setAdvancedPolicyOpen] = useState(false);

  // Team form state
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [teamName, setTeamName] = useState('');
  const [teamLead, setTeamLead] = useState('');
  const [teamMembers, setTeamMembers] = useState<string[]>([]);

  // Skill form state
  const [editingSkillName, setEditingSkillName] = useState<string | null>(null);
  const [skillName, setSkillName] = useState('');
  const [skillDesc, setSkillDesc] = useState('');
  const [skillPrompt, setSkillPrompt] = useState('');

  const filteredAgents = useMemo(() => {
    const q = agentSearch.trim().toLowerCase();
    if (!q) return agents;
    return agents.filter(
      (ag) =>
        ag.name.toLowerCase().includes(q) ||
        ag.model.toLowerCase().includes(q) ||
        (ag.description || '').toLowerCase().includes(q)
    );
  }, [agents, agentSearch]);

  const resetAgentForm = () => {
    setEditingAgentName(null);
    setAgentName('');
    setAgentDesc('');
    setAgentModel('auto');
    setAgentPersonality('');
    setAgentTemp(0.3);
    setAgentMaxTokens('');
    setAgentSkills([]);
    setAgentMcp([]);
    setPolicyMode('all');
    setPolicyApproval('auto');
    setMaxSubagents(0);
    setPolicyAllow('');
    setPolicyDeny('');
    setAdvancedPolicyOpen(false);
  };

  const loadAgentIntoForm = (ag: GatewayAgent) => {
    setEditingAgentName(ag.name);
    setAgentName(ag.name);
    setAgentDesc(ag.description || '');
    setAgentModel(ag.model || 'auto');
    setAgentPersonality(ag.personality || '');
    setAgentTemp(ag.temperature ?? 0.3);
    setAgentMaxTokens(ag.max_tokens ? String(ag.max_tokens) : '');
    setAgentSkills(ag.skills || []);
    setAgentMcp(ag.mcp || []);
    setPolicyMode(ag.tool_policy?.mode || 'all');
    setPolicyApproval(ag.tool_policy?.approval || 'auto');
    setMaxSubagents(ag.tool_policy?.max_subagents ?? 0);
    const allowStr = (ag.tool_policy?.allow || []).join(', ');
    const denyStr = (ag.tool_policy?.deny || []).join(', ');
    setPolicyAllow(allowStr);
    setPolicyDeny(denyStr);
    setAdvancedPolicyOpen(Boolean(allowStr || denyStr));
  };

  const resetTeamForm = () => {
    setEditingTeamId(null);
    setTeamName('');
    setTeamLead('');
    setTeamMembers([]);
  };

  const loadTeamIntoForm = (tm: GatewayTeam) => {
    setEditingTeamId(tm.id);
    setTeamName(tm.name);
    setTeamLead(tm.lead);
    setTeamMembers(tm.members);
  };

  const applyAgentTemplate = (preset: {
    name: string;
    model: string;
    description: string;
    personality: string;
    mode: NonNullable<ToolPolicy['mode']>;
    approval: NonNullable<ToolPolicy['approval']>;
    maxSubagents: number;
  }) => {
    setEditingAgentName(null);
    setAgentName(preset.name);
    setAgentModel(preset.model);
    setAgentDesc(preset.description);
    setAgentPersonality(preset.personality);
    setPolicyMode(preset.mode);
    setPolicyApproval(preset.approval);
    setMaxSubagents(preset.maxSubagents);
  };

  const resetSkillForm = () => {
    setEditingSkillName(null);
    setSkillName('');
    setSkillDesc('');
    setSkillPrompt('');
  };

  const loadSkillIntoForm = (sk: GatewaySkill) => {
    setEditingSkillName(sk.name);
    setSkillName(sk.name);
    setSkillDesc(sk.description || '');
    setSkillPrompt(sk.prompt || '');
  };

  const handleSaveAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentName.trim()) return;
    setBusy(true);
    setStatusMsg('');
    try {
      const allowList = policyAllow
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const denyList = policyDeny
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const parsedMaxTokens = agentMaxTokens.trim() ? Number(agentMaxTokens) : undefined;
      await upsertAgent(config, {
        name: agentName.trim(),
        description: agentDesc.trim() || undefined,
        model: agentModel.trim() || 'auto',
        personality: agentPersonality.trim() || undefined,
        temperature: agentTemp,
        max_tokens:
          parsedMaxTokens && Number.isFinite(parsedMaxTokens) && parsedMaxTokens > 0
            ? parsedMaxTokens
            : undefined,
        skills: agentSkills,
        mcp: agentMcp,
        tool_policy: {
          mode: policyMode,
          approval: policyApproval,
          max_subagents: maxSubagents,
          ...(allowList.length > 0 ? { allow: allowList } : {}),
          ...(denyList.length > 0 ? { deny: denyList } : {}),
        },
      });
      const savedName = editingAgentName;
      resetAgentForm();
      await onRefresh();
      setStatusMsg(savedName ? `Updated agent/${savedName}.` : 'Agent profile saved.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save agent.');
    } finally {
      setBusy(false);
    }
  };

  const handleDispatchWorker = async (e: React.FormEvent, ag: GatewayAgent) => {
    e.preventDefault();
    if (!runPrompt.trim() || !isConnected) return;
    setDispatchingRun(true);
    setStatusMsg('');
    try {
      await spawnSubagent(config, {
        role: ag.name,
        model: `agent/${ag.name}`,
        prompt: runPrompt.trim(),
        skills: ag.skills,
        mcp: ag.mcp,
      });
      setRunPrompt('');
      setRunningAgentName(null);
      await onRefresh();
      setStatusMsg(`Dispatched background worker for agent/${ag.name}. Watch live progress in Agent Tree.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to dispatch background worker.');
    } finally {
      setDispatchingRun(false);
    }
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim() || teamMembers.length === 0) return;
    setBusy(true);
    setStatusMsg('');
    try {
      await saveTeam(config, {
        ...(editingTeamId ? { id: editingTeamId } : {}),
        name: teamName.trim(),
        lead: teamLead && teamMembers.includes(teamLead) ? teamLead : teamMembers[0],
        members: teamMembers,
      });
      const wasEditing = Boolean(editingTeamId);
      resetTeamForm();
      await onRefresh();
      setStatusMsg(wasEditing ? 'Team roster updated.' : 'Team roster saved.');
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
      resetSkillForm();
      await onRefresh();
      setStatusMsg(editingSkillName ? `Updated skill +${editingSkillName}.` : 'Skill preset saved.');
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
          <div className="px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] flex items-center justify-between gap-3">
            <span>{statusMsg}</span>
            <button
              type="button"
              onClick={() => setStatusMsg('')}
              aria-label="Dismiss status message"
              className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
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
              {agents.length > 3 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={agentSearch}
                    onChange={(e) => setAgentSearch(e.target.value)}
                    placeholder="Filter agents by name, model, or description..."
                    className="w-full pl-9 pr-8 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
                  />
                  {agentSearch && (
                    <button
                      type="button"
                      onClick={() => setAgentSearch('')}
                      aria-label="Clear agent search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
              {agents.length === 0 ? (
                <div className="p-7 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-4">
                  <div>
                    <div className="w-10 h-10 rounded-[var(--radius-base)] bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex items-center justify-center mx-auto mb-2.5">
                      <Bot className="w-5 h-5 text-[var(--accent)]" />
                    </div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      No saved agents yet
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-1 max-w-md mx-auto">
                      Create a specialist agent usable via <code className="font-mono">model: agent/&lt;name&gt;</code>, or start from a template below.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {[
                      {
                        name: 'reviewer',
                        model: 'auto/reasoning',
                        description: 'Read-only code & architecture auditor',
                        personality: 'Audit diffs carefully for edge cases, security issues, and regressions. Be concise and direct.',
                        mode: 'read_only' as const,
                        approval: 'auto' as const,
                        maxSubagents: 0,
                      },
                      {
                        name: 'researcher',
                        model: 'auto',
                        description: 'Deep codebase & documentation researcher',
                        personality: 'Investigate thoroughly, cite exact file paths and symbols, and summarize trade-offs clearly.',
                        mode: 'read_only' as const,
                        approval: 'auto' as const,
                        maxSubagents: 2,
                      },
                      {
                        name: 'builder',
                        model: 'auto/coding',
                        description: 'Full-stack implementation & test specialist',
                        personality: 'Write clean, minimal, well-tested code matching project conventions. Verify builds after edits.',
                        mode: 'all' as const,
                        approval: 'manual_for_writes' as const,
                        maxSubagents: 3,
                      },
                    ].map((tpl) => (
                      <button
                        key={tpl.name}
                        type="button"
                        onClick={() => applyAgentTemplate(tpl)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        <Plus className="w-3 h-3 text-[var(--accent)]" />
                        <span>agent/{tpl.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : filteredAgents.length === 0 ? (
                <div className="p-6 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)]">
                  No agents match &ldquo;{agentSearch}&rdquo;.
                </div>
              ) : (
                filteredAgents.map((ag) => {
                  const isEditing = editingAgentName === ag.name;
                  const isRunningBox = runningAgentName === ag.name;
                  return (
                  <div
                    key={ag.name}
                    className={`p-4 rounded-[var(--radius-base)] border bg-[var(--bg-surface)] space-y-3 transition-colors ${
                      isEditing
                        ? 'border-[var(--accent)] shadow-[0_0_20px_-10px_var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] border border-[var(--accent)]/25 flex items-center justify-center shrink-0 mt-0.5">
                          <Bot className="w-4 h-4 text-[var(--accent)]" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[var(--text-primary)] font-mono truncate">
                            agent/{ag.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-secondary)]">
                              {ag.model}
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
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onLaunchAgentSession(`agent/${ag.name}`)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          <span>Chat</span>
                        </button>
                        <button
                          type="button"
                          disabled={!isConnected}
                          onClick={() => {
                            setRunningAgentName(isRunningBox ? null : ag.name);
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
                          onClick={() => loadAgentIntoForm(ag)}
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
                            if (editingAgentName === ag.name) resetAgentForm();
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
                        onSubmit={(e) => handleDispatchWorker(e, ag)}
                        className="p-3 rounded-[var(--radius-sm)] border border-[var(--accent)]/40 bg-[var(--bg-canvas)] space-y-2"
                      >
                        <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-secondary)]">
                          <span>Dispatch background worker · agent/{ag.name}</span>
                          <button
                            type="button"
                            onClick={() => setRunningAgentName(null)}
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
                  );
                })
              )}
            </div>

            {/* Create / Edit form */}
            <form
              onSubmit={handleSaveAgent}
              className="lg:col-span-5 p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-[var(--text-primary)] font-mono">
                  {editingAgentName ? `Edit agent/${editingAgentName}` : 'Create Agent Profile'}
                </div>
                {editingAgentName && (
                  <button
                    type="button"
                    onClick={resetAgentForm}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Cancel</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center justify-between text-xs text-[var(--text-secondary)] mb-1">
                    <span>Name</span>
                    {editingAgentName && (
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">locked</span>
                    )}
                  </label>
                  <input
                    type="text"
                    value={agentName}
                    disabled={Boolean(editingAgentName)}
                    onChange={(e) => setAgentName(e.target.value)}
                    placeholder="researcher"
                    className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)] disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">Model ID</label>
                  <GatewayModelCombobox
                    value={agentModel}
                    onChange={setAgentModel}
                    models={models}
                    combos={combos}
                    providers={providers}
                    isConnected={isConnected}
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                    Tool Mode
                  </label>
                  <select
                    value={policyMode}
                    onChange={(e) =>
                      setPolicyMode(e.target.value as NonNullable<ToolPolicy['mode']>)
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  >
                    <option value="all">all</option>
                    <option value="read_only">read_only</option>
                    <option value="none">none</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                    Approval Gate
                  </label>
                  <select
                    value={policyApproval}
                    onChange={(e) =>
                      setPolicyApproval(e.target.value as NonNullable<ToolPolicy['approval']>)
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  >
                    <option value="auto">auto</option>
                    <option value="manual_for_writes">manual_for_writes</option>
                    <option value="manual">manual</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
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
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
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
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                    Max Tokens
                  </label>
                  <input
                    type="number"
                    min={128}
                    step={256}
                    value={agentMaxTokens}
                    onChange={(e) => setAgentMaxTokens(e.target.value)}
                    placeholder="auto"
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setAdvancedPolicyOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${advancedPolicyOpen ? 'rotate-180' : ''}`}
                  />
                  <span>Advanced Tool Allow / Deny Patterns</span>
                </button>
                {advancedPolicyOpen && (
                  <div className="grid grid-cols-2 gap-2.5 mt-2">
                    <div>
                      <label className="block text-[10px] font-mono text-[var(--text-muted)] mb-1">
                        allow (comma-separated globs)
                      </label>
                      <input
                        type="text"
                        value={policyAllow}
                        onChange={(e) => setPolicyAllow(e.target.value)}
                        placeholder="github/*, docs/*"
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono text-[var(--text-muted)] mb-1">
                        deny (comma-separated globs)
                      </label>
                      <input
                        type="text"
                        value={policyDeny}
                        onChange={(e) => setPolicyDeny(e.target.value)}
                        placeholder="*delete*, *drop*"
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] text-[var(--text-secondary)] mb-1.5">
                  MCP Servers
                </label>
                  {mcpServers.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {mcpServers.map((m) => {
                        const selected = agentMcp.includes(m.name);
                        return (
                          <button
                            key={m.name}
                            type="button"
                            onClick={() =>
                              setAgentMcp((prev) =>
                                selected ? prev.filter((x) => x !== m.name) : [...prev, m.name]
                              )
                            }
                            className={`px-2 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                              selected
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {m.name}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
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
                      placeholder="filesystem, github"
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                    />
                  )}
              </div>

              {skills.length > 0 && (
                <div>
                  <span className="block text-[11px] text-[var(--text-secondary)] mb-1.5">
                    Attached Skills
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {skills.map((sk) => {
                      const selected = agentSkills.includes(sk.name);
                      return (
                        <button
                          key={sk.name}
                          type="button"
                          onClick={() =>
                            setAgentSkills((prev) =>
                              selected ? prev.filter((x) => x !== sk.name) : [...prev, sk.name]
                            )
                          }
                          className={`px-2 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                            selected
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          +{sk.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !isConnected || !agentName.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{editingAgentName ? 'Update Agent Profile' : 'Save Agent Profile'}</span>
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
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 space-y-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--text-primary)]">
                            {tm.name}
                          </span>
                          <span className="text-[10px] font-mono text-[var(--text-muted)] px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                            {tm.id}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {tm.members.map((m) => {
                            const isLead = m === tm.lead;
                            return (
                              <span
                                key={m}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono border ${
                                  isLead
                                    ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--text-primary)]'
                                    : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                                }`}
                              >
                                {isLead && <Crown className="w-3 h-3 text-[var(--accent)]" />}
                                <span>{m}</span>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onLaunchAgentSession(`agent/${tm.lead}`, tm.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          <span>Open Team Session</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => loadTeamIntoForm(tm)}
                          aria-label={`Edit team ${tm.name}`}
                          title="Edit team roster"
                          className={`p-1.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                            editingTeamId === tm.id
                              ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteTeam(config, tm.id);
                            if (editingTeamId === tm.id) resetTeamForm();
                            await onRefresh();
                          }}
                          aria-label={`Delete team ${tm.name}`}
                          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-red-400 hover:bg-[var(--bg-hover)] cursor-pointer"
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
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  {editingTeamId ? `Edit Roster (${editingTeamId})` : 'Assemble Team Roster'}
                </div>
                {editingTeamId && (
                  <button
                    type="button"
                    onClick={resetTeamForm}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Cancel</span>
                  </button>
                )}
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
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await toggleSkill(config, sk.name, !sk.enabled);
                            await onRefresh();
                          }}
                          className={`px-2.5 py-1 text-xs rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                            sk.enabled
                              ? 'border-[var(--accent)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                          }`}
                        >
                          {sk.enabled ? 'Enabled' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => loadSkillIntoForm(sk)}
                          aria-label={`Edit skill ${sk.name}`}
                          title="Edit skill"
                          className={`p-1.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                            editingSkillName === sk.name
                              ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteSkill(config, sk.name);
                            if (editingSkillName === sk.name) resetSkillForm();
                            await onRefresh();
                          }}
                          aria-label={`Delete skill ${sk.name}`}
                          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-red-400 hover:bg-[var(--bg-hover)] cursor-pointer"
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
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-[var(--text-primary)] font-mono">
                  {editingSkillName ? `Edit +${editingSkillName}` : 'Create or Import Skill'}
                </div>
                <div className="flex items-center gap-1.5">
                  {editingSkillName && (
                    <button
                      type="button"
                      onClick={resetSkillForm}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      <span>Cancel</span>
                    </button>
                  )}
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
