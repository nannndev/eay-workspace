import React, { Suspense, lazy, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
  Copy,
  Crown,
  FolderGit2,
  Globe,
  Loader2,
  MessageSquarePlus,
  Package,
  Pencil,
  Play,
  Plus,
  Power,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { GatewayAgent, GatewayTeam, ToolPolicy } from '../types/gateway';
import { GatewayAgentStats } from './GatewayAgentStats';
import { GatewayModelCombobox } from './agents/GatewayModelCombobox';
import { SkillsPanel } from './agents/SkillsPanel';
import {
  AgentTemplatesGallery,
  TeamTemplatesGallery,
} from './agents/TemplatesGallery';
import {
  AgentTemplateBlueprint,
  TeamTemplateBlueprint,
} from '../lib/agentTeamTemplates';
import { ProviderIcon } from './ProviderIcon';
import { CustomSelect } from './CustomSelect';
import {
  deleteAgent,
  deleteTeam,
  linkTeamToProject,
  listMcpServerTools,
  saveTeam,
  spawnSubagent,
  toggleAgent,
  upsertAgent,
} from '../lib/gatewayClient';
import { buildBattleAgentUrl } from '../lib/battleLink';

const AgentPackModal = lazy(() =>
  import('./agents/AgentPackModal').then((m) => ({ default: m.AgentPackModal }))
);

const BUILTIN_PROJECT_TOOLS: Array<{
  pattern: string;
  label: string;
  readOnly: boolean;
  desc: string;
}> = [
  {
    pattern: 'eay_project/*',
    label: 'eay_project/* (all project tools)',
    readOnly: false,
    desc: 'All built-in project workspace & terminal tools',
  },
  {
    pattern: 'eay_project/list_dir',
    label: 'list_dir',
    readOnly: true,
    desc: 'List project directory contents',
  },
  {
    pattern: 'eay_project/find_files',
    label: 'find_files',
    readOnly: true,
    desc: 'Recursively find files by glob/name',
  },
  {
    pattern: 'eay_project/read_file',
    label: 'read_file',
    readOnly: true,
    desc: 'Read project text files',
  },
  {
    pattern: 'eay_project/grep',
    label: 'grep',
    readOnly: true,
    desc: 'Search text across project files',
  },
  {
    pattern: 'eay_project/git_status',
    label: 'git_status',
    readOnly: true,
    desc: 'Inspect git branch, status, commits & diff stat',
  },
  {
    pattern: 'eay_project/write_file',
    label: 'write_file',
    readOnly: false,
    desc: 'Create or overwrite project files',
  },
  {
    pattern: 'eay_project/edit_file',
    label: 'edit_file',
    readOnly: false,
    desc: 'Replace exact snippet in project file',
  },
  {
    pattern: 'eay_project/move_file',
    label: 'move_file',
    readOnly: false,
    desc: 'Move or rename files inside project',
  },
  {
    pattern: 'eay_project/delete_file',
    label: 'delete_file',
    readOnly: false,
    desc: 'Delete a file or empty directory inside project',
  },
  {
    pattern: 'eay_project/run_command',
    label: 'run_command',
    readOnly: false,
    desc: 'Run terminal/shell commands inside project folder',
  },
];

const SAFETY_DENY_PRESETS: Array<{ pattern: string; label: string }> = [
  { pattern: 'eay_project/run_command', label: 'Block run_command (terminal)' },
  { pattern: 'eay_project/delete_file', label: 'Block delete_file' },
  { pattern: 'eay_project/write_file', label: 'Block write_file' },
  { pattern: 'eay_project/edit_file', label: 'Block edit_file' },
  { pattern: '*delete*', label: 'Block *delete*' },
  { pattern: '*drop*', label: 'Block *drop*' },
];

const AGENT_ROLE_PRESETS = [
  {
    id: 'builder',
    label: 'Builder / Coder',
    name: 'builder',
    model: 'auto/coding',
    description: 'Full-stack implementation & test specialist',
    personality:
      'Write clean, minimal, well-tested code matching project conventions. Verify builds after edits.',
    mode: 'all' as const,
    approval: 'manual_for_writes' as const,
    maxSubagents: 3,
    temperature: 0.2,
  },
  {
    id: 'reviewer',
    label: 'Code Reviewer',
    name: 'reviewer',
    model: 'auto/reasoning',
    description: 'Read-only code & architecture auditor',
    personality:
      'Audit diffs carefully for edge cases, security issues, and regressions. Be concise and direct.',
    mode: 'read_only' as const,
    approval: 'auto' as const,
    maxSubagents: 0,
    temperature: 0.1,
  },
  {
    id: 'researcher',
    label: 'Researcher',
    name: 'researcher',
    model: 'auto',
    description: 'Deep codebase & documentation researcher',
    personality:
      'Investigate thoroughly, cite exact file paths and symbols, and summarize trade-offs clearly.',
    mode: 'read_only' as const,
    approval: 'auto' as const,
    maxSubagents: 2,
    temperature: 0.3,
  },
  {
    id: 'lead',
    label: 'Architect / Lead',
    name: 'lead',
    model: 'auto/reasoning',
    description: 'System architect & multi-agent task coordinator',
    personality:
      'Break complex goals into clear subtasks, delegate to specialist agents via eay_delegate, and synthesize verified results.',
    mode: 'all' as const,
    approval: 'manual_for_writes' as const,
    maxSubagents: 5,
    temperature: 0.2,
  },
  {
    id: 'writer',
    label: 'Docs & UX Writer',
    name: 'writer',
    model: 'auto',
    description: 'Technical documentation & UX copy specialist',
    personality:
      'Produce clear, structured markdown documentation, API guides, and concise UI microcopy.',
    mode: 'all' as const,
    approval: 'manual_for_writes' as const,
    maxSubagents: 0,
    temperature: 0.5,
  },
];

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
  const [packModal, setPackModal] = useState<{
    open: boolean;
    mode: 'export' | 'import';
    agentName: string | null;
  }>({ open: false, mode: 'export', agentName: null });
  const [showAgentTemplates, setShowAgentTemplates] = useState(false);
  const [showTeamTemplates, setShowTeamTemplates] = useState(false);
  const [deployingTemplateId, setDeployingTemplateId] = useState<string | null>(null);
  const [runningTeamId, setRunningTeamId] = useState<string | null>(null);
  const [teamRunPrompt, setTeamRunPrompt] = useState('');
  const [dispatchingTeamRun, setDispatchingTeamRun] = useState(false);

  // Quick background run state per agent card
  const [runningAgentName, setRunningAgentName] = useState<string | null>(null);
  const [runPrompt, setRunPrompt] = useState('');
  const [dispatchingRun, setDispatchingRun] = useState(false);

  // Agent form state (collapsed by default — opens on "+ New Agent", Edit, Duplicate, or Template)
  const [agentFormOpen, setAgentFormOpen] = useState(false);
  const [editingAgentName, setEditingAgentName] = useState<string | null>(null);
  const [agentName, setAgentName] = useState('');
  const [agentDesc, setAgentDesc] = useState('');
  const [agentModel, setAgentModel] = useState('auto');
  const [agentPersonality, setAgentPersonality] = useState('');
  const [agentTemp, setAgentTemp] = useState(0.3);
  const [agentMaxTokens, setAgentMaxTokens] = useState('');
  const [agentEnabled, setAgentEnabled] = useState(true);
  const [agentSkills, setAgentSkills] = useState<string[]>([]);
  const [agentMcp, setAgentMcp] = useState<string[]>([]);
  const [policyMode, setPolicyMode] = useState<NonNullable<ToolPolicy['mode']>>('all');
  const [policyApproval, setPolicyApproval] =
    useState<NonNullable<ToolPolicy['approval']>>('auto');
  const [maxSubagents, setMaxSubagents] = useState(0);
  const [policyAllowList, setPolicyAllowList] = useState<string[]>([]);
  const [policyDenyList, setPolicyDenyList] = useState<string[]>([]);
  const [customAllowInput, setCustomAllowInput] = useState('');
  const [customDenyInput, setCustomDenyInput] = useState('');
  const [advancedPolicyOpen, setAdvancedPolicyOpen] = useState(false);
  const [discoveredMcpTools, setDiscoveredMcpTools] = useState<
    Record<string, Array<{ name: string; description?: string }>>
  >({});
  const [loadingMcpServer, setLoadingMcpServer] = useState<string | null>(null);

  // Team form state (collapsed by default — opens on "+ New Roster" or Edit)
  const [teamFormOpen, setTeamFormOpen] = useState(false);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [teamName, setTeamName] = useState('');
  const [teamLead, setTeamLead] = useState('');
  const [teamMembers, setTeamMembers] = useState<string[]>([]);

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
    setAgentFormOpen(false);
    setEditingAgentName(null);
    setAgentName('');
    setAgentDesc('');
    setAgentModel('auto');
    setAgentPersonality('');
    setAgentTemp(0.3);
    setAgentMaxTokens('');
    setAgentEnabled(true);
    setAgentSkills([]);
    setAgentMcp([]);
    setPolicyMode('all');
    setPolicyApproval('auto');
    setMaxSubagents(0);
    setPolicyAllowList([]);
    setPolicyDenyList([]);
    setCustomAllowInput('');
    setCustomDenyInput('');
    setAdvancedPolicyOpen(false);
  };

  const openNewAgentForm = () => {
    resetAgentForm();
    setAgentFormOpen(true);
  };

  const loadAgentIntoForm = (ag: GatewayAgent, asDuplicate = false) => {
    const nextName = asDuplicate ? `${ag.name}-copy` : ag.name;
    setEditingAgentName(asDuplicate ? null : ag.name);
    setAgentName(nextName);
    setAgentDesc(ag.description || '');
    setAgentModel(ag.model || 'auto');
    setAgentPersonality(ag.personality || '');
    setAgentTemp(ag.temperature ?? 0.3);
    setAgentMaxTokens(ag.max_tokens ? String(ag.max_tokens) : '');
    setAgentEnabled(ag.enabled ?? true);
    setAgentSkills(ag.skills || []);
    setAgentMcp(ag.mcp || []);
    setPolicyMode(ag.tool_policy?.mode || 'all');
    setPolicyApproval(ag.tool_policy?.approval || 'auto');
    setMaxSubagents(ag.tool_policy?.max_subagents ?? 0);
    const allowItems = ag.tool_policy?.allow || [];
    const denyItems = ag.tool_policy?.deny || [];
    setPolicyAllowList(allowItems);
    setPolicyDenyList(denyItems);
    setCustomAllowInput('');
    setCustomDenyInput('');
    setAdvancedPolicyOpen(allowItems.length > 0 || denyItems.length > 0);
    setAgentFormOpen(true);
  };

  const handleDiscoverMcpTools = async (serverName: string) => {
    if (!isConnected) return;
    setLoadingMcpServer(serverName);
    try {
      const tools = await listMcpServerTools(config, serverName);
      setDiscoveredMcpTools((prev) => ({ ...prev, [serverName]: tools }));
      setAdvancedPolicyOpen(true);
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : `Failed to discover tools for MCP '${serverName}'.`
      );
    } finally {
      setLoadingMcpServer(null);
    }
  };

  const togglePatternInList = (
    pattern: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    const trimmed = pattern.trim();
    if (!trimmed) return;
    setter((prev) =>
      prev.includes(trimmed) ? prev.filter((p) => p !== trimmed) : [...prev, trimmed]
    );
  };

  const resetTeamForm = () => {
    setTeamFormOpen(false);
    setEditingTeamId(null);
    setTeamName('');
    setTeamLead('');
    setTeamMembers([]);
  };

  const openNewTeamForm = () => {
    resetTeamForm();
    setTeamFormOpen(true);
  };

  const loadTeamIntoForm = (tm: GatewayTeam) => {
    setEditingTeamId(tm.id);
    setTeamName(tm.name);
    setTeamLead(tm.lead);
    setTeamMembers(tm.members);
    setTeamFormOpen(true);
  };

  const applyAgentTemplate = (preset: {
    name: string;
    model: string;
    description: string;
    personality: string;
    mode: NonNullable<ToolPolicy['mode']>;
    approval: NonNullable<ToolPolicy['approval']>;
    maxSubagents: number;
    temperature?: number;
  }) => {
    if (!editingAgentName) {
      setAgentName(preset.name);
    }
    setAgentModel(preset.model);
    setAgentDesc(preset.description);
    setAgentPersonality(preset.personality);
    setPolicyMode(preset.mode);
    setPolicyApproval(preset.approval);
    setMaxSubagents(preset.maxSubagents);
    if (preset.temperature !== undefined) {
      setAgentTemp(preset.temperature);
    }
    setAgentFormOpen(true);
  };

  const handleSaveAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentName.trim()) return;
    setBusy(true);
    setStatusMsg('');
    try {
      const pendingAllow = customAllowInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const pendingDeny = customDenyInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const allowList = Array.from(new Set([...policyAllowList, ...pendingAllow]));
      const denyList = Array.from(new Set([...policyDenyList, ...pendingDeny]));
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
        enabled: agentEnabled,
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

  const handleQuickDeployAgentTemplate = async (tpl: AgentTemplateBlueprint) => {
    if (!isConnected) return;
    setDeployingTemplateId(tpl.id);
    setStatusMsg('');
    try {
      await upsertAgent(config, {
        name: tpl.name,
        description: tpl.description,
        model: tpl.model,
        personality: tpl.personality,
        temperature: tpl.temperature,
        enabled: true,
        skills: [],
        mcp: ['*'],
        tool_policy: {
          mode: tpl.mode,
          approval: tpl.approval,
          max_subagents: tpl.maxSubagents,
        },
      });
      await onRefresh();
      setStatusMsg(`Deployed agent/${tpl.name} from template.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to deploy agent template.');
    } finally {
      setDeployingTemplateId(null);
    }
  };

  const handleDeployTeamTemplate = async (tpl: TeamTemplateBlueprint) => {
    if (!isConnected) return;
    setDeployingTemplateId(tpl.id);
    setStatusMsg('');
    try {
      const existingNames = new Set(agents.map((a) => a.name));
      let createdCount = 0;
      for (const ag of tpl.agents) {
        if (!existingNames.has(ag.name)) {
          await upsertAgent(config, {
            name: ag.name,
            description: ag.description,
            model: ag.model,
            personality: ag.personality,
            temperature: ag.temperature,
            enabled: true,
            skills: [],
            mcp: ['*'],
            tool_policy: {
              mode: ag.mode,
              approval: ag.approval,
              max_subagents: ag.maxSubagents,
            },
          });
          createdCount++;
        }
      }
      await saveTeam(config, {
        name: tpl.rosterName,
        lead: tpl.lead,
        members: tpl.agents.map((a) => a.name),
      });
      await onRefresh();
      setShowTeamTemplates(false);
      setStatusMsg(
        createdCount > 0
          ? `Deployed team "${tpl.rosterName}" and created ${createdCount} specialist agent${createdCount > 1 ? 's' : ''}.`
          : `Deployed team "${tpl.rosterName}" using existing agents.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to deploy team template.');
    } finally {
      setDeployingTemplateId(null);
    }
  };

  const handleDispatchTeamTask = async (e: React.FormEvent, tm: GatewayTeam) => {
    e.preventDefault();
    if (!teamRunPrompt.trim() || !isConnected) return;
    setDispatchingTeamRun(true);
    setStatusMsg('');
    try {
      const leadAgent = agents.find((a) => a.name === tm.lead);
      await spawnSubagent(config, {
        role: `${tm.name} (${tm.lead})`,
        model: `agent/${tm.lead}`,
        prompt: teamRunPrompt.trim(),
        skills: leadAgent?.skills,
        mcp: leadAgent?.mcp,
      });
      setTeamRunPrompt('');
      setRunningTeamId(null);
      await onRefresh();
      setStatusMsg(`Dispatched task to team "${tm.name}" (lead: agent/${tm.lead}). Watch live progress in Agent Tree.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to dispatch team task.');
    } finally {
      setDispatchingTeamRun(false);
    }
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
              <div className={`${agentFormOpen ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {agents.length > 0 ? (
                  <div className="relative flex-1 min-w-[200px] max-w-md">
                    <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={agentSearch}
                      onChange={(e) => setAgentSearch(e.target.value)}
                      placeholder="Filter agents by name, model, or description..."
                      className="w-full pl-9 pr-8 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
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
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowAgentTemplates((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                      showAgentTemplates
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Templates</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPackModal({ open: true, mode: 'export', agentName: null })
                    }
                    title="Export or import portable Agent & Skill packs (JSON / Markdown)"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                  >
                    <Package className="w-3.5 h-3.5 text-[var(--icon-accent)]" />
                    <span>Export / Import Pack</span>
                  </button>
                  <button
                    type="button"
                    onClick={openNewAgentForm}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Agent</span>
                  </button>
                </div>
              </div>
              {(showAgentTemplates || agents.length === 0) && (
                <AgentTemplatesGallery
                  existingAgents={agents}
                  isConnected={isConnected}
                  deployingId={deployingTemplateId}
                  onQuickDeploy={handleQuickDeployAgentTemplate}
                  onCustomize={(tpl) => {
                    applyAgentTemplate(tpl);
                    setShowAgentTemplates(false);
                  }}
                />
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
                  const isAgentEnabled = ag.enabled ?? true;
                  return (
                  <div
                    key={ag.name}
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
                        <div className="w-8 h-8 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] border border-[var(--accent)]/25 flex items-center justify-center shrink-0 mt-0.5">
                          <Bot className="w-4 h-4 text-[var(--accent)]" />
                        </div>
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
                          disabled={!isConnected}
                          onClick={async () => {
                            try {
                              const updated = await toggleAgent(config, ag.name);
                              await onRefresh();
                              setStatusMsg(
                                `agent/${ag.name} ${updated.enabled ? 'enabled' : 'paused'}.`
                              );
                            } catch (err) {
                              setStatusMsg(
                                err instanceof Error ? err.message : 'Failed to toggle agent.'
                              );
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
                        <button
                          type="button"
                          onClick={() =>
                            setPackModal({ open: true, mode: 'export', agentName: ag.name })
                          }
                          aria-label={`Export ${ag.name} pack`}
                          title="Export agent + linked skills as portable pack"
                          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                        >
                          <Package className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => loadAgentIntoForm(ag, true)}
                          aria-label={`Duplicate ${ag.name}`}
                          title="Duplicate agent profile"
                          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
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

            {/* Create / Edit form (animated on-demand) */}
            <AnimatePresence mode="wait">
            {agentFormOpen && (
            <motion.form
              key={editingAgentName || 'new-agent'}
              initial={{ opacity: 0, x: 18, scale: 0.985 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 14, scale: 0.985 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onSubmit={handleSaveAgent}
              className="lg:col-span-5 p-5 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
                <div>
                  <div className="text-sm font-semibold text-[var(--text-primary)] font-mono">
                    {editingAgentName ? `Edit agent/${editingAgentName}` : 'Create Agent Profile'}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    {editingAgentName
                      ? 'Configure model routing, tool guardrails, MCP servers & skills'
                      : 'Start from a role preset or customize a specialist agent'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAgentEnabled((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                      agentEnabled
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                    }`}
                  >
                    <Power className="w-3 h-3" />
                    <span>{agentEnabled ? 'Active' : 'Paused'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetAgentForm}
                    aria-label="Close agent form"
                    title="Close"
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Quick Role Presets */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--text-secondary)] font-medium">
                    Quick Role Presets
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {editingAgentName ? 'Applies prompt & tool policy' : '1-click starter template'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {AGENT_ROLE_PRESETS.map((tpl) => {
                    const isSelectedPreset =
                      agentDesc === tpl.description && policyMode === tpl.mode;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyAgentTemplate(tpl)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                          isSelectedPreset
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Sparkles className="w-3 h-3 text-[var(--accent)] shrink-0" />
                        <span>{tpl.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 1: Identity & Routing */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center justify-between text-xs text-[var(--text-secondary)] mb-1">
                    <span>Name</span>
                    {editingAgentName ? (
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">locked</span>
                    ) : (
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">
                        agent/{agentName.trim() || '...'}
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    value={agentName}
                    disabled={Boolean(editingAgentName)}
                    onChange={(e) =>
                      setAgentName(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))
                    }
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
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-[var(--text-secondary)]">
                    Personality / System Prompt
                  </label>
                  <div className="flex items-center gap-1">
                    {[
                      {
                        label: '+Verify builds',
                        snippet: ' Always verify builds and tests after editing files.',
                      },
                      {
                        label: '+Concise',
                        snippet: ' Keep explanations concise and cite exact file paths.',
                      },
                    ].map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() =>
                          setAgentPersonality((prev) =>
                            prev.includes(s.snippet.trim())
                              ? prev
                              : `${prev.trim()}${s.snippet}`.trim()
                          )
                        }
                        className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  value={agentPersonality}
                  onChange={(e) => setAgentPersonality(e.target.value)}
                  rows={3}
                  placeholder="Be direct, verify assumptions against docs, prefer minimal changes."
                  className="w-full px-3 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              {/* Section 2: Tool Execution & Guardrails */}
              <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                      Tool Mode
                    </label>
                    <CustomSelect
                      mono
                      value={policyMode}
                      onChange={(val) =>
                        setPolicyMode(val as NonNullable<ToolPolicy['mode']>)
                      }
                      options={[
                        {
                          value: 'all',
                          label: 'all (Read & Write)',
                          sublabel: 'All permitted workspace & MCP tools',
                        },
                        {
                          value: 'read_only',
                          label: 'read_only (Safe)',
                          sublabel: 'Only tools marked readOnlyHint',
                        },
                        {
                          value: 'none',
                          label: 'none (Chat only)',
                          sublabel: 'Disable all gateway MCP & file tools',
                        },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                      Approval Gate
                    </label>
                    <CustomSelect
                      mono
                      value={policyApproval}
                      onChange={(val) =>
                        setPolicyApproval(val as NonNullable<ToolPolicy['approval']>)
                      }
                      options={[
                        {
                          value: 'auto',
                          label: 'auto (Immediate)',
                          sublabel: 'Run tools without waiting for approval',
                        },
                        {
                          value: 'manual_for_writes',
                          label: 'manual_for_writes',
                          sublabel: 'Ask human approval before file/state writes',
                        },
                        {
                          value: 'manual',
                          label: 'manual (Strict)',
                          sublabel: 'Ask human approval before every tool call',
                        },
                      ]}
                    />
                  </div>
                </div>

                {/* Max Subagents Pill Selector */}
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="text-[var(--text-secondary)]">
                      Max Subagents (<code className="font-mono">eay_delegate</code>)
                    </span>
                    <span className="text-[10px] font-mono text-[var(--text-muted)]">
                      {maxSubagents === 0
                        ? 'Delegation disabled'
                        : `Can spawn up to ${maxSubagents} child worker${maxSubagents > 1 ? 's' : ''}`}
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {[
                      { val: 0, label: 'Off (0)' },
                      { val: 1, label: '1' },
                      { val: 2, label: '2' },
                      { val: 3, label: '3' },
                      { val: 5, label: '5' },
                      { val: 8, label: '8 (Max)' },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => setMaxSubagents(opt.val)}
                        className={`py-1.5 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                          maxSubagents === opt.val
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Temperature & Max Tokens Interactive Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[var(--border-subtle)]/70">
                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <label htmlFor="agent-temp-input" className="text-[var(--text-secondary)]">
                        Temperature
                      </label>
                      <span className="font-mono text-[var(--text-primary)] tabular-nums">
                        {agentTemp.toFixed(1)}
                      </span>
                    </div>
                    <input
                      id="agent-temp-input"
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.1}
                      value={agentTemp}
                      onChange={(e) => setAgentTemp(Number(e.target.value))}
                      className="w-full accent-[var(--accent)] cursor-pointer h-1.5 rounded-lg bg-[var(--bg-surface)]"
                    />
                    <div className="flex items-center justify-between gap-1 mt-1.5">
                      {[
                        { val: 0.1, label: '0.1 Precise' },
                        { val: 0.3, label: '0.3 Balanced' },
                        { val: 0.7, label: '0.7 Creative' },
                      ].map((p) => (
                        <button
                          key={p.val}
                          type="button"
                          onClick={() => setAgentTemp(p.val)}
                          className={`px-1.5 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                            Math.abs(agentTemp - p.val) < 0.05
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <label htmlFor="agent-max-tokens-input" className="text-[var(--text-secondary)]">
                        Max Output Tokens
                      </label>
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        {agentMaxTokens ? `${agentMaxTokens} tok` : 'Provider default'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 mb-1.5">
                      {[
                        { val: '', label: 'Auto' },
                        { val: '2048', label: '2K' },
                        { val: '4096', label: '4K' },
                        { val: '8192', label: '8K' },
                        { val: '16384', label: '16K' },
                      ].map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => setAgentMaxTokens(p.val)}
                          className={`px-2 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                            agentMaxTokens === p.val
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <input
                      id="agent-max-tokens-input"
                      type="number"
                      min={128}
                      step={256}
                      value={agentMaxTokens}
                      onChange={(e) => setAgentMaxTokens(e.target.value)}
                      placeholder="Auto (or custom token limit)"
                      className="w-full px-2.5 py-1 text-[11px] font-mono tabular-nums rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Interactive Tool Allow / Deny Filter */}
              <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/40 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setAdvancedPolicyOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${advancedPolicyOpen ? 'rotate-180' : ''}`}
                    />
                    <span>Tool Allow / Deny Rules</span>
                  </button>
                  <div className="flex items-center gap-1.5 text-[10px] font-mono">
                    {policyAllowList.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                        allow: {policyAllowList.length}
                      </span>
                    )}
                    {policyDenyList.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300">
                        deny: {policyDenyList.length}
                      </span>
                    )}
                    {policyAllowList.length === 0 && policyDenyList.length === 0 && (
                      <span className="text-[var(--text-muted)]">No custom filters</span>
                    )}
                  </div>
                </div>

                {advancedPolicyOpen && (
                  <div className="space-y-3 pt-1 border-t border-[var(--border-subtle)]/60">
                    {/* Allow Section */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="text-emerald-400 font-semibold">
                          ALLOWLIST (empty = allow all permitted by Tool Mode)
                        </span>
                        {policyAllowList.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setPolicyAllowList([])}
                            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>

                      {/* Quick Pickers for Allow */}
                      <div className="flex flex-wrap gap-1">
                        {BUILTIN_PROJECT_TOOLS.map((t) => {
                          const active = policyAllowList.includes(t.pattern);
                          return (
                            <button
                              key={`allow-${t.pattern}`}
                              type="button"
                              title={t.desc}
                              onClick={() => togglePatternInList(t.pattern, setPolicyAllowList)}
                              className={`px-2 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                                active
                                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {active ? '✓ ' : '+ '}
                              {t.pattern}
                            </button>
                          );
                        })}
                        {mcpServers.map((srv) => {
                          const pat = `${srv.name}/*`;
                          const active = policyAllowList.includes(pat);
                          return (
                            <button
                              key={`allow-mcp-${srv.name}`}
                              type="button"
                              onClick={() => togglePatternInList(pat, setPolicyAllowList)}
                              className={`px-2 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                                active
                                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {active ? '✓ ' : '+ '}
                              {pat}
                            </button>
                          );
                        })}
                      </div>

                      {/* Discovered MCP tools quick-allow */}
                      {Object.entries(discoveredMcpTools).map(([srvName, srvTools]) =>
                        srvTools.length > 0 ? (
                          <div key={`disc-allow-${srvName}`} className="flex flex-wrap gap-1 pt-0.5">
                            {srvTools.map((tool) => {
                              const pat = `${srvName}/${tool.name}`;
                              const active = policyAllowList.includes(pat);
                              return (
                                <button
                                  key={`allow-tool-${pat}`}
                                  type="button"
                                  title={tool.description || pat}
                                  onClick={() => togglePatternInList(pat, setPolicyAllowList)}
                                  className={`px-1.5 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                                    active
                                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  {active ? '✓ ' : '+ '}
                                  {pat}
                                </button>
                              );
                            })}
                          </div>
                        ) : null
                      )}

                      {/* Active Allow Chips + Custom Pattern Input */}
                      {policyAllowList.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {policyAllowList.map((pat) => (
                            <span
                              key={`active-allow-${pat}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/15 border border-emerald-500/40 text-emerald-200"
                            >
                              <span>{pat}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPolicyAllowList((prev) => prev.filter((x) => x !== pat))
                                }
                                className="hover:text-white cursor-pointer"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={customAllowInput}
                          onChange={(e) => setCustomAllowInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && customAllowInput.trim()) {
                              e.preventDefault();
                              const items = customAllowInput
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean);
                              setPolicyAllowList((prev) =>
                                Array.from(new Set([...prev, ...items]))
                              );
                              setCustomAllowInput('');
                            }
                          }}
                          placeholder="Add custom allow pattern (e.g. github/*, read_*) + Enter"
                          className="flex-1 px-2.5 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                        />
                        {customAllowInput.trim() && (
                          <button
                            type="button"
                            onClick={() => {
                              const items = customAllowInput
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean);
                              setPolicyAllowList((prev) =>
                                Array.from(new Set([...prev, ...items]))
                              );
                              setCustomAllowInput('');
                            }}
                            className="px-2 py-1 text-[10px] font-mono rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer"
                          >
                            Add
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Deny Section */}
                    <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]/50">
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="text-rose-400 font-semibold">
                          DENYLIST (always blocked, overrides allowlist)
                        </span>
                        {policyDenyList.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setPolicyDenyList([])}
                            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {SAFETY_DENY_PRESETS.map((d) => {
                          const active = policyDenyList.includes(d.pattern);
                          return (
                            <button
                              key={`deny-${d.pattern}`}
                              type="button"
                              onClick={() => togglePatternInList(d.pattern, setPolicyDenyList)}
                              className={`px-2 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                                active
                                  ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {active ? '✕ ' : '+ '}
                              {d.label}
                            </button>
                          );
                        })}
                      </div>

                      {policyDenyList.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {policyDenyList.map((pat) => (
                            <span
                              key={`active-deny-${pat}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-rose-500/15 border border-rose-500/40 text-rose-200"
                            >
                              <span>{pat}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPolicyDenyList((prev) => prev.filter((x) => x !== pat))
                                }
                                className="hover:text-white cursor-pointer"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={customDenyInput}
                          onChange={(e) => setCustomDenyInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && customDenyInput.trim()) {
                              e.preventDefault();
                              const items = customDenyInput
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean);
                              setPolicyDenyList((prev) =>
                                Array.from(new Set([...prev, ...items]))
                              );
                              setCustomDenyInput('');
                            }
                          }}
                          placeholder="Add custom deny pattern (e.g. *delete*, *drop*) + Enter"
                          className="flex-1 px-2.5 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                        />
                        {customDenyInput.trim() && (
                          <button
                            type="button"
                            onClick={() => {
                              const items = customDenyInput
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean);
                              setPolicyDenyList((prev) =>
                                Array.from(new Set([...prev, ...items]))
                              );
                              setCustomDenyInput('');
                            }}
                            className="px-2 py-1 text-[10px] font-mono rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer"
                          >
                            Add
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Section 4: Workspace Project Tools & External MCP Connectors */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] text-[var(--text-secondary)]">
                    Tools & MCP Connectors
                  </label>
                  <span className="text-[10px] font-mono text-[var(--text-muted)]">
                    {agentMcp.includes('*')
                      ? 'All active MCP servers (*)'
                      : `${agentMcp.length} MCP selected`}
                  </span>
                </div>

                {/* Built-in Project Tools Banner */}
                <div className="px-2.5 py-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <FolderGit2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    <div className="truncate">
                      <span className="font-mono text-[var(--text-primary)]">eay_project</span>
                      <span className="text-[var(--text-muted)] ml-1.5">
                        Built-in file, git &amp; terminal tools (auto-enabled on project folders)
                      </span>
                    </div>
                  </div>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] shrink-0">
                    {policyMode === 'none'
                      ? 'disabled'
                      : policyMode === 'read_only'
                        ? '5 read/git tools'
                        : '10 file/git/shell tools'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {/* Wildcard * All Active MCP Servers chip */}
                  <button
                    type="button"
                    onClick={() =>
                      setAgentMcp((prev) =>
                        prev.includes('*') ? prev.filter((x) => x !== '*') : ['*']
                      )
                    }
                    title="Attach all enabled MCP servers registered in the gateway"
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                      agentMcp.includes('*')
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Globe className="w-3 h-3 text-[var(--accent)]" />
                    <span>* (All active MCP)</span>
                  </button>

                  {mcpServers.map((m) => {
                    const selected = agentMcp.includes('*') || agentMcp.includes(m.name);
                    const isLoadingTools = loadingMcpServer === m.name;
                    const discoveredCount = discoveredMcpTools[m.name]?.length;
                    return (
                      <div key={m.name} className="inline-flex items-center">
                        <button
                          type="button"
                          onClick={() =>
                            setAgentMcp((prev) => {
                              const withoutWildcard = prev.filter((x) => x !== '*');
                              return prev.includes(m.name)
                                ? withoutWildcard.filter((x) => x !== m.name)
                                : [...withoutWildcard, m.name];
                            })
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono rounded-l-[var(--radius-sm)] border transition-colors cursor-pointer ${
                            selected
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              m.enabled ? 'bg-emerald-400' : 'bg-zinc-500'
                            }`}
                          />
                          <span>{m.name}</span>
                          {discoveredCount !== undefined && (
                            <span className="text-[9px] text-[var(--text-muted)]">
                              ({discoveredCount})
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={!isConnected || isLoadingTools}
                          onClick={() => handleDiscoverMcpTools(m.name)}
                          title={`Inspect tools on MCP server '${m.name}' for allow/deny rules`}
                          className="px-1.5 py-1 text-[10px] font-mono rounded-r-[var(--radius-sm)] border border-l-0 border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
                        >
                          {isLoadingTools ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section 5: Attached Context Skills */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    Attached Skills (<code className="font-mono">x-eay-skills</code>)
                  </span>
                  <div className="flex items-center gap-2">
                    {skills.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setAgentSkills((prev) =>
                            prev.length === skills.length ? [] : skills.map((s) => s.name)
                          )
                        }
                        className="text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {agentSkills.length === skills.length ? 'Clear all' : 'Select all'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setTab('skills')}
                      className="text-[10px] font-mono text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      + Manage Skills
                    </button>
                  </div>
                </div>
                {skills.length === 0 ? (
                  <div className="px-3 py-2 rounded-[var(--radius-sm)] border border-dashed border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] flex items-center justify-between">
                    <span>No skill presets created yet.</span>
                    <button
                      type="button"
                      onClick={() => setTab('skills')}
                      className="text-[var(--accent)] font-mono hover:underline cursor-pointer"
                    >
                      Create or import SKILL.md →
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {skills.map((sk) => {
                      const selected = agentSkills.includes(sk.name);
                      return (
                        <button
                          key={sk.name}
                          type="button"
                          title={sk.description || sk.prompt.slice(0, 120)}
                          onClick={() =>
                            setAgentSkills((prev) =>
                              selected ? prev.filter((x) => x !== sk.name) : [...prev, sk.name]
                            )
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                            selected
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span>+{sk.name}</span>
                          {!sk.enabled && (
                            <span className="text-[9px] text-[var(--text-muted)]">(paused)</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={busy || !isConnected || !agentName.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{editingAgentName ? 'Update Agent Profile' : 'Save Agent Profile'}</span>
              </button>
            </motion.form>
            )}
            </AnimatePresence>
            </div>
          </div>
        )}

        {/* TEAMS TAB */}
        {tab === 'teams' && (
          <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className={`${teamFormOpen ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[var(--text-muted)]">
                  {teams.length > 0
                    ? `${teams.length} team roster${teams.length > 1 ? 's' : ''} configured`
                    : 'Assemble saved agents into reusable delegation teams or deploy a blueprint'}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTeamTemplates((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                      showTeamTemplates
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Team Templates</span>
                  </button>
                  <button
                    type="button"
                    onClick={openNewTeamForm}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Roster</span>
                  </button>
                </div>
              </div>

              {(showTeamTemplates || teams.length === 0) && (
                <TeamTemplatesGallery
                  existingAgents={agents}
                  existingTeams={teams}
                  isConnected={isConnected}
                  deployingTeamId={deployingTemplateId}
                  onDeployTeam={handleDeployTeamTemplate}
                />
              )}

              {teams.length === 0 ? (
                <div className="p-6 rounded-[var(--radius-base)] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 text-center space-y-2.5">
                  <div className="text-xs text-[var(--text-secondary)]">
                    Want a custom roster from scratch? Pick your own saved agents and lead speaker.
                  </div>
                  <button
                    type="button"
                    onClick={openNewTeamForm}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Assemble Custom Roster</span>
                  </button>
                </div>
              ) : (
                teams.map((tm) => {
                  const isTeamRunOpen = runningTeamId === tm.id;
                  return (
                  <div
                    key={tm.id}
                    className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3 hover:border-[var(--border-strong)] transition-colors"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 space-y-2 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-[var(--text-primary)]">
                            {tm.name}
                          </span>
                          <span className="text-[10px] font-mono text-[var(--text-muted)] px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                            {tm.id}
                          </span>
                          <span className="text-[10px] font-mono text-[var(--text-muted)]">
                            {tm.members.length} member{tm.members.length > 1 ? 's' : ''}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {tm.members.map((m) => {
                            const isLead = m === tm.lead;
                            const ag = agents.find((a) => a.name === m);
                            return (
                              <div
                                key={m}
                                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[11px] font-mono border ${
                                  isLead
                                    ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--text-primary)]'
                                    : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {isLead ? (
                                    <Crown className="w-3 h-3 text-[var(--accent)] shrink-0" />
                                  ) : (
                                    <Bot className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                                  )}
                                  <span className="truncate">{m}</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0 text-[10px] text-[var(--text-muted)]">
                                  {ag ? (
                                    <>
                                      <span className="truncate max-w-[110px]">{ag.model}</span>
                                      {ag.tool_policy?.mode === 'read_only' && (
                                        <span className="px-1 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                                          ro
                                        </span>
                                      )}
                                      {ag.enabled === false && (
                                        <span className="text-amber-400">paused</span>
                                      )}
                                    </>
                                  ) : (
                                    <span className="text-amber-400">missing</span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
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
                          disabled={!isConnected}
                          onClick={() => {
                            setRunningTeamId(isTeamRunOpen ? null : tm.id);
                            setTeamRunPrompt('');
                          }}
                          title="Dispatch a background task to this team's lead"
                          className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap disabled:opacity-40 cursor-pointer ${
                            isTeamRunOpen
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Play className="w-3 h-3" />
                          <span>Run</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTeamId(null);
                            setTeamName(`${tm.name}-copy`);
                            setTeamMembers([...tm.members]);
                            setTeamLead(tm.lead);
                            setTeamFormOpen(true);
                          }}
                          aria-label={`Clone team ${tm.name}`}
                          title="Duplicate team roster"
                          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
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

                    {isTeamRunOpen && (
                      <form
                        onSubmit={(e) => handleDispatchTeamTask(e, tm)}
                        className="p-3 rounded-[var(--radius-sm)] border border-[var(--accent)]/40 bg-[var(--bg-canvas)] space-y-2"
                      >
                        <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-secondary)]">
                          <span>Dispatch background task · team {tm.name} (lead: agent/{tm.lead})</span>
                          <button
                            type="button"
                            onClick={() => setRunningTeamId(null)}
                            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={teamRunPrompt}
                            onChange={(e) => setTeamRunPrompt(e.target.value)}
                            placeholder={`Give ${tm.name} a goal to delegate and execute...`}
                            className="flex-1 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                          />
                          <button
                            type="submit"
                            disabled={!teamRunPrompt.trim() || dispatchingTeamRun}
                            className="px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                          >
                            {dispatchingTeamRun ? 'Running...' : 'Dispatch'}
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-[var(--border-subtle)] text-xs">
                      <span className="text-[var(--text-muted)]">Linked Project</span>
                      <CustomSelect
                        size="sm"
                        align="right"
                        disabled={!isConnected}
                        value={tm.project || ''}
                        onChange={async (val) => {
                          const nextProject = val || null;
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
                        options={[
                          { value: '', label: 'No project (global)' },
                          ...projects.map((p) => ({
                            value: p.id,
                            label: p.name,
                          })),
                        ]}
                      />
                    </div>
                  </div>
                  );
                })
              )}
            </div>

            <AnimatePresence mode="wait">
            {teamFormOpen && (
            <motion.form
              key={editingTeamId || 'new-team'}
              initial={{ opacity: 0, x: 18, scale: 0.985 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 14, scale: 0.985 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onSubmit={handleSaveTeam}
              className="lg:col-span-5 p-5 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  {editingTeamId ? `Edit Roster (${editingTeamId})` : 'Assemble Team Roster'}
                </div>
                <button
                  type="button"
                  onClick={resetTeamForm}
                  aria-label="Close team form"
                  title="Close"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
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
                  <CustomSelect
                    mono
                    value={teamLead || teamMembers[0]}
                    onChange={setTeamLead}
                    options={teamMembers.map((m) => ({ value: m, label: m }))}
                  />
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
            </motion.form>
            )}
            </AnimatePresence>
          </div>
          </div>
        )}

        {/* SKILLS TAB */}
        {tab === 'skills' && (
          <SkillsPanel
            config={config}
            isConnected={isConnected}
            skills={skills}
            onRefresh={onRefresh}
            onStatus={setStatusMsg}
          />
        )}
      </div>

      {/* Portable Agent & Skill Pack Export / Import Modal */}
      {packModal.open && (
        <Suspense fallback={null}>
          <AgentPackModal
            isOpen={packModal.open}
            initialMode={packModal.mode}
            initialAgentName={packModal.agentName}
            config={config}
            isConnected={isConnected}
            agents={agents}
            skills={skills}
            onClose={() => setPackModal((prev) => ({ ...prev, open: false }))}
            onImported={async (summary) => {
              await onRefresh();
              setStatusMsg(summary);
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
