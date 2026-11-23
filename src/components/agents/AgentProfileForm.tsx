import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { FolderGit2, Globe, Loader2, Plus, Power, RefreshCw, Sparkles, X } from 'lucide-react';
import {
  GatewayAgent,
  GatewayConfig,
  GatewayMcpServer,
  GatewayModel,
  GatewayProvider,
  GatewaySkill,
  ToolPolicy,
} from '../../types/gateway';
import { listMcpServerTools, upsertAgent } from '../../lib/gateway';
import { CustomSelect } from '../ui/CustomSelect';
import { GatewayModelCombobox } from './GatewayModelCombobox';
import { AGENT_ROLE_PRESETS, AgentRolePreset } from './agentConstants';
import { AgentToolPolicyEditor } from './AgentToolPolicyEditor';
import { AgentCharacterPicker } from './AgentCharacterAvatar';
import {
  CharacterId,
  getSavedAgentCharacterId,
  saveAgentCharacter,
} from '../../lib/agents/agentCharacters';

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
      <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Tool Mode</label>
            <CustomSelect
              mono
              value={policyMode}
              onChange={(val) => setPolicyMode(val as NonNullable<ToolPolicy['mode']>)}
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
              onChange={(val) => setPolicyApproval(val as NonNullable<ToolPolicy['approval']>)}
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

        {/* Max Subagents Selector */}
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

        {/* Temperature & Max Tokens */}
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
          <button
            type="button"
            onClick={() =>
              setAgentMcp((prev) => (prev.includes('*') ? prev.filter((x) => x !== '*') : ['*']))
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
                    <span className="text-[9px] text-[var(--text-muted)]">({discoveredCount})</span>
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
              onClick={onManageSkills}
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
              onClick={onManageSkills}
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
                  {!sk.enabled && <span className="text-[9px] text-[var(--text-muted)]">(paused)</span>}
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
  );
};
