import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Plus, Power, Sparkles, X } from 'lucide-react';
import {
  GatewayAgent,
  GatewayConfig,
  GatewayMcpServer,
  GatewayModel,
  GatewayProvider,
  GatewaySkill,
  ToolPolicy,
} from '../../../types/gateway';
import { listMcpServerTools, upsertAgent } from '../../../lib/gateway';
import { GatewayModelCombobox } from '../GatewayModelCombobox';
import { AGENT_ROLE_PRESETS, AgentRolePreset } from '../agentConstants';
import { AgentToolPolicyEditor } from './AgentToolPolicyEditor';
import { AgentProfileFormGuardrails } from './AgentProfileFormGuardrails';
import { AgentProfileFormMcpSection } from './AgentProfileFormMcpSection';
import { AgentProfileFormSkillsSection } from './AgentProfileFormSkillsSection';
import { AgentCharacterPicker } from '../AgentCharacterAvatar';
import {
  CharacterId,
  getSavedAgentCharacterId,
  saveAgentCharacter,
} from '../../../lib/agents/agentCharacters';

export interface AgentFormSession {
  key: number;
  editingAgentName: string | null;
  sourceAgent: GatewayAgent | null;
  asDuplicate?: boolean;
  templatePreset?: AgentRolePreset | null;
}

interface AgentProfileFormProps {
  formSession: AgentFormSession;
  config: GatewayConfig;
  isConnected: boolean;
  models: GatewayModel[];
  combos: Record<string, string[]>;
  providers: GatewayProvider[];
  mcpServers: GatewayMcpServer[];
  skills: GatewaySkill[];
  onClose: () => void;
  onManageSkills: () => void;
  onRefresh: () => Promise<void>;
  onStatus: (msg: string) => void;
}

export const AgentProfileForm: React.FC<AgentProfileFormProps> = ({
  formSession,
  config,
  isConnected,
  models,
  combos,
  providers,
  mcpServers,
  skills,
  onClose,
  onManageSkills,
  onRefresh,
  onStatus,
}) => {
  const { editingAgentName, sourceAgent, asDuplicate, templatePreset } = formSession;

  const [busy, setBusy] = useState(false);
  const [agentName, setAgentName] = useState('');
  const [agentCharacter, setAgentCharacter] = useState<CharacterId | null>(null);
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

  useEffect(() => {
    if (sourceAgent) {
      setAgentName(asDuplicate ? `${sourceAgent.name}-copy` : sourceAgent.name);
      setAgentCharacter(getSavedAgentCharacterId(sourceAgent.name));
      setAgentDesc(sourceAgent.description || '');
      setAgentModel(sourceAgent.model || 'auto');
      setAgentPersonality(sourceAgent.personality || '');
      setAgentTemp(sourceAgent.temperature ?? 0.3);
      setAgentMaxTokens(sourceAgent.max_tokens ? String(sourceAgent.max_tokens) : '');
      setAgentEnabled(sourceAgent.enabled ?? true);
      setAgentSkills(sourceAgent.skills || []);
      setAgentMcp(sourceAgent.mcp || []);
      setPolicyMode(sourceAgent.tool_policy?.mode || 'all');
      setPolicyApproval(sourceAgent.tool_policy?.approval || 'auto');
      setMaxSubagents(sourceAgent.tool_policy?.max_subagents ?? 0);
      const allowItems = sourceAgent.tool_policy?.allow || [];
      const denyItems = sourceAgent.tool_policy?.deny || [];
      setPolicyAllowList(allowItems);
      setPolicyDenyList(denyItems);
      setCustomAllowInput('');
      setCustomDenyInput('');
      setAdvancedPolicyOpen(allowItems.length > 0 || denyItems.length > 0);
      return;
    }

    if (templatePreset) {
      setAgentName(templatePreset.name);
      setAgentCharacter(templatePreset.characterId ?? null);
      setAgentDesc(templatePreset.description);
      setAgentModel(templatePreset.model);
      setAgentPersonality(templatePreset.personality);
      setAgentTemp(templatePreset.temperature ?? 0.3);
      setAgentMaxTokens('');
      setAgentEnabled(true);
      setAgentSkills([]);
      setAgentMcp([]);
      setPolicyMode(templatePreset.mode);
      setPolicyApproval(templatePreset.approval);
      setMaxSubagents(templatePreset.maxSubagents);
      setPolicyAllowList([]);
      setPolicyDenyList([]);
      setCustomAllowInput('');
      setCustomDenyInput('');
      setAdvancedPolicyOpen(false);
      return;
    }

    setAgentName('');
    setAgentCharacter(null);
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
  }, [formSession.key, sourceAgent, asDuplicate, templatePreset]);

  const applyRolePreset = (preset: AgentRolePreset) => {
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
  };

  const handleDiscoverMcpTools = async (serverName: string) => {
    if (!isConnected) return;
    setLoadingMcpServer(serverName);
    try {
      const tools = await listMcpServerTools(config, serverName);
      setDiscoveredMcpTools((prev) => ({ ...prev, [serverName]: tools }));
      setAdvancedPolicyOpen(true);
    } catch (err) {
      onStatus(
        err instanceof Error ? err.message : `Failed to discover tools for MCP '${serverName}'.`
      );
    } finally {
      setLoadingMcpServer(null);
    }
  };

  const handleSaveAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentName.trim()) return;
    setBusy(true);
    onStatus('');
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
      saveAgentCharacter(agentName.trim(), agentCharacter);
      const savedName = editingAgentName;
      onClose();
      await onRefresh();
      onStatus(savedName ? `Updated agent/${savedName}.` : 'Agent profile saved.');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Failed to save agent.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.form
      key={editingAgentName || `new-agent-${formSession.key}`}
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
            onClick={onClose}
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
          <span className="text-[var(--text-secondary)] font-medium">Quick Role Presets</span>
          <span className="text-[10px] text-[var(--text-muted)]">
            {editingAgentName ? 'Applies prompt & tool policy' : '1-click starter template'}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {AGENT_ROLE_PRESETS.map((tpl) => {
            const isSelectedPreset = agentDesc === tpl.description && policyMode === tpl.mode;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyRolePreset(tpl)}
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

      {/* Character Avatar Picker */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[var(--text-secondary)] font-medium">Character Avatar</span>
          <span className="text-[10px] text-[var(--text-muted)]">
            Reacts live to thinking, tool runs &amp; approvals
          </span>
        </div>
        <AgentCharacterPicker
          agentName={agentName || editingAgentName || 'eay'}
          value={agentCharacter}
          onChange={setAgentCharacter}
        />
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
            onChange={(e) => setAgentName(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))}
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
                    prev.includes(s.snippet.trim()) ? prev : `${prev.trim()}${s.snippet}`.trim()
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
      <AgentProfileFormGuardrails
        policyMode={policyMode}
        setPolicyMode={setPolicyMode}
        policyApproval={policyApproval}
        setPolicyApproval={setPolicyApproval}
        maxSubagents={maxSubagents}
        setMaxSubagents={setMaxSubagents}
        agentTemp={agentTemp}
        setAgentTemp={setAgentTemp}
        agentMaxTokens={agentMaxTokens}
        setAgentMaxTokens={setAgentMaxTokens}
      />

      {/* Section 3: Interactive Tool Allow / Deny Filter */}
      <AgentToolPolicyEditor
        open={advancedPolicyOpen}
        onToggleOpen={() => setAdvancedPolicyOpen((v) => !v)}
        allowList={policyAllowList}
        denyList={policyDenyList}
        customAllowInput={customAllowInput}
        customDenyInput={customDenyInput}
        onChangeAllowList={setPolicyAllowList}
        onChangeDenyList={setPolicyDenyList}
        onChangeCustomAllowInput={setCustomAllowInput}
        onChangeCustomDenyInput={setCustomDenyInput}
        mcpServers={mcpServers}
        discoveredMcpTools={discoveredMcpTools}
      />

      {/* Section 4: Workspace Project Tools & External MCP Connectors */}
      <AgentProfileFormMcpSection
        agentMcp={agentMcp}
        setAgentMcp={setAgentMcp}
        policyMode={policyMode}
        mcpServers={mcpServers}
        loadingMcpServer={loadingMcpServer}
        discoveredMcpTools={discoveredMcpTools}
        isConnected={isConnected}
        handleDiscoverMcpTools={handleDiscoverMcpTools}
      />

      {/* Section 5: Attached Context Skills */}
      <AgentProfileFormSkillsSection
        skills={skills}
        agentSkills={agentSkills}
        setAgentSkills={setAgentSkills}
        onManageSkills={onManageSkills}
      />

      <button
        type="submit"
        disabled={busy || !isConnected || !agentName.trim()}
        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>{editingAgentName ? 'Update Agent Profile' : 'Save Agent Profile'}</span>
      </button>
    </motion.form>
  );
};
