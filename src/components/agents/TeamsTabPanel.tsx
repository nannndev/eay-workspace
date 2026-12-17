import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bot,
  Copy,
  Crown,
  MessageSquarePlus,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  GatewayAgent,
  GatewayConfig,
  GatewayProject,
  GatewayTeam,
} from '../../types/gateway';
import { TeamTemplateBlueprint } from '../../lib/agents/agentTeamTemplates';
import {
  deleteTeam,
  linkTeamToProject,
  saveTeam,
  spawnSubagent,
  upsertAgent,
} from '../../lib/gateway';
import { CustomSelect } from '../ui/CustomSelect';
import { TeamTemplatesGallery } from './TemplatesGallery';

interface TeamsTabPanelProps {
  config: GatewayConfig;
  isConnected: boolean;
  agents: GatewayAgent[];
  teams: GatewayTeam[];
  projects: GatewayProject[];
  onLaunchAgentSession: (model: string, teamId?: string | null) => void;
  onRefresh: () => Promise<void>;
  onStatus: (msg: string) => void;
}

export const TeamsTabPanel: React.FC<TeamsTabPanelProps> = ({
  config,
  isConnected,
  agents,
  teams,
  projects,
  onLaunchAgentSession,
  onRefresh,
  onStatus,
}) => {
  const [showTeamTemplates, setShowTeamTemplates] = useState(false);
  const [deployingTemplateId, setDeployingTemplateId] = useState<string | null>(null);
  const [runningTeamId, setRunningTeamId] = useState<string | null>(null);
  const [teamRunPrompt, setTeamRunPrompt] = useState('');
  const [dispatchingTeamRun, setDispatchingTeamRun] = useState(false);

  const [busy, setBusy] = useState(false);
  const [teamFormOpen, setTeamFormOpen] = useState(false);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [teamName, setTeamName] = useState('');
  const [teamLead, setTeamLead] = useState('');
  const [teamMembers, setTeamMembers] = useState<string[]>([]);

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

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim() || teamMembers.length === 0) return;
    setBusy(true);
    onStatus('');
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
      onStatus(wasEditing ? 'Team roster updated.' : 'Team roster saved.');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Failed to save team.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeployTeamTemplate = async (tpl: TeamTemplateBlueprint) => {
    if (!isConnected) return;
    setDeployingTemplateId(tpl.id);
    onStatus('');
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
      onStatus(
        createdCount > 0
          ? `Deployed team "${tpl.rosterName}" and created ${createdCount} specialist agent${createdCount > 1 ? 's' : ''}.`
          : `Deployed team "${tpl.rosterName}" using existing agents.`
      );
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Failed to deploy team template.');
    } finally {
      setDeployingTemplateId(null);
    }
  };

  const handleDispatchTeamTask = async (e: React.FormEvent, tm: GatewayTeam) => {
    e.preventDefault();
    if (!teamRunPrompt.trim() || !isConnected) return;
    setDispatchingTeamRun(true);
    onStatus('');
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
      onStatus(
        `Dispatched task to team "${tm.name}" (lead: agent/${tm.lead}). Watch live progress in Agent Tree.`
      );
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Failed to dispatch team task.');
    } finally {
      setDispatchingTeamRun(false);
    }
  };

  return (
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
                                    <span className="break-all" title={ag.model}>{ag.model}</span>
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
                        <span>
                          Dispatch background task · team {tm.name} (lead: agent/{tm.lead})
                        </span>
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
                          onStatus(
                            nextProject
                              ? `Linked team ${tm.name} to project ${nextProject}.`
                              : `Unlinked team ${tm.name} from project.`
                          );
                        } catch (err) {
                          onStatus(
                            err instanceof Error ? err.message : 'Failed to link project.'
                          );
                        }
                      }}
                      options={[
                        { value: '', label: 'Global (all projects)' },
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
  );
};
