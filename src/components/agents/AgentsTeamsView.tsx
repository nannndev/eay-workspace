import React, { Suspense, lazy, useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Bot, Package, Plus, Search, Sparkles, X } from 'lucide-react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import {
  useAgents,
  useAnalytics,
  useCombos,
  useMcpServers,
  useModels,
  useProjects,
  useProviders,
  useSkills,
  useSubagentTree,
  useTeams,
  useUsageLogs,
} from '../../hooks/gateway/gatewayQueries';
import { GatewayAgent } from '../../types/gateway';
import { AgentTemplateBlueprint } from '../../lib/agents/agentTeamTemplates';
import { upsertAgent } from '../../lib/gateway';
import { GatewayAgentStats } from '../gateway/GatewayAgentStats';
import { SkillsPanel } from './skills/SkillsPanel';
import { AgentTemplatesGallery } from './TemplatesGallery';
import { AgentCard } from './AgentCard';
import { AgentFormSession, AgentProfileForm } from './profile/AgentProfileForm';
import { AgentRolePreset, EMPTY_AGENT_STARTER_PRESETS } from './agentConstants';
import { AgentPersonalityLibrary } from './personality/AgentPersonalityLibrary';
import { TeamsTabPanel } from './TeamsTabPanel';

const AgentPackModal = lazy(() =>
  import('./AgentPackModal').then((m) => ({ default: m.AgentPackModal }))
);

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

  const [tab, setTab] = useState<'agents' | 'personality' | 'teams' | 'skills'>('agents');
  const [agentSearch, setAgentSearch] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [packModal, setPackModal] = useState<{
    open: boolean;
    mode: 'export' | 'import';
    agentName: string | null;
  }>({ open: false, mode: 'export', agentName: null });
  const [showAgentTemplates, setShowAgentTemplates] = useState(false);
  const [deployingTemplateId, setDeployingTemplateId] = useState<string | null>(null);
  const [agentForm, setAgentForm] = useState<AgentFormSession | null>(null);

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

  const openNewAgentForm = () => {
    setAgentForm({
      key: Date.now(),
      editingAgentName: null,
      sourceAgent: null,
    });
  };

  const openEditOrDuplicateAgent = (ag: GatewayAgent, asDuplicate = false) => {
    setAgentForm({
      key: Date.now(),
      editingAgentName: asDuplicate ? null : ag.name,
      sourceAgent: ag,
      asDuplicate,
    });
  };

  const openAgentFromTemplate = (preset: AgentRolePreset) => {
    setAgentForm({
      key: Date.now(),
      editingAgentName: null,
      sourceAgent: null,
      templatePreset: preset,
    });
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

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)] p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Sub-navigation bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] m-0">
              Agents, Rosters &amp; Skills
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-1 m-0">
              Configure reusable agent personalities, delegation rosters (x-eay-team), and context skills (x-eay-skills).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            {(
              [
                { id: 'agents', label: `Agents (${agents.length})` },
                { id: 'personality', label: 'Agent Personality' },
                { id: 'teams', label: `Teams (${teams.length})` },
                { id: 'skills', label: `Skills (${skills.length})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              <div className={`${agentForm ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-3`}>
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
                      openAgentFromTemplate(tpl);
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
                      {EMPTY_AGENT_STARTER_PRESETS.map((tpl) => (
                        <button
                          key={tpl.name}
                          type="button"
                          onClick={() => openAgentFromTemplate(tpl)}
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
                  filteredAgents.map((ag) => (
                    <AgentCard
                      key={ag.name}
                      agent={ag}
                      config={config}
                      isConnected={isConnected}
                      isEditing={agentForm?.editingAgentName === ag.name}
                      usageLogs={usageLogs}
                      analytics={analytics}
                      subagentTree={subagentTree}
                      gatewayHealth={gatewayHealth}
                      latencyHistory={latencyHistory}
                      events={events}
                      lastHeartbeatTs={lastHeartbeatTs}
                      onLaunchAgentSession={onLaunchAgentSession}
                      onExportPack={(agentName) =>
                        setPackModal({ open: true, mode: 'export', agentName })
                      }
                      onDuplicate={(target) => openEditOrDuplicateAgent(target, true)}
                      onEdit={(target) => openEditOrDuplicateAgent(target, false)}
                      onDeleted={(deletedName) => {
                        if (agentForm?.editingAgentName === deletedName) setAgentForm(null);
                      }}
                      onRefresh={onRefresh}
                      onStatus={setStatusMsg}
                    />
                  ))
                )}
              </div>

              {/* Create / Edit form (animated on-demand) */}
              <AnimatePresence mode="wait">
                {agentForm && (
                  <AgentProfileForm
                    formSession={agentForm}
                    config={config}
                    isConnected={isConnected}
                    models={models}
                    combos={combos}
                    providers={providers}
                    mcpServers={mcpServers}
                    skills={skills}
                    onClose={() => setAgentForm(null)}
                    onManageSkills={() => setTab('skills')}
                    onRefresh={onRefresh}
                    onStatus={setStatusMsg}
                  />
                )}
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* AGENT PERSONALITY LIBRARY TAB */}
        {tab === 'personality' && (
          <AgentPersonalityLibrary
            config={config}
            isConnected={isConnected}
            agents={agents}
            onRefresh={onRefresh}
            onStatus={setStatusMsg}
            onCreateAgentWithPreset={(seed) => {
              setTab('agents');
              openAgentFromTemplate({
                name: seed.name,
                model: 'auto',
                description: seed.description,
                personality: seed.personality,
                mode: 'all',
                approval: 'manual_for_writes',
                maxSubagents: 2,
                temperature: seed.temperature,
                characterId: seed.characterId,
              });
            }}
          />
        )}

        {/* TEAMS TAB */}
        {tab === 'teams' && (
          <TeamsTabPanel
            config={config}
            isConnected={isConnected}
            agents={agents}
            teams={teams}
            projects={projects}
            onLaunchAgentSession={onLaunchAgentSession}
            onRefresh={onRefresh}
            onStatus={setStatusMsg}
          />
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
