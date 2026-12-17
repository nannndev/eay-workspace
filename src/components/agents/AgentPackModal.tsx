import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  Loader2,
  Package,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { GatewayAgent, GatewayConfig, GatewaySkill } from '../../types/gateway';
import {
  ParsedAgentPackResult,
  collectLinkedSkills,
  parseAgentPack,
  serializeAgentPackJson,
  serializeAgentPackMarkdown,
} from '../../lib/agents/agentBundle';
import { toggleSkill, upsertAgent, upsertSkill } from '../../lib/gateway';
import { CustomSelect } from '../ui/CustomSelect';

interface AgentPackModalProps {
  isOpen: boolean;
  initialMode?: 'export' | 'import';
  initialAgentName?: string | null;
  config: GatewayConfig;
  isConnected: boolean;
  agents: GatewayAgent[];
  skills: GatewaySkill[];
  onClose: () => void;
  onImported: (summary: string) => Promise<void> | void;
}

type ExportScope = 'all' | 'single-agent' | 'skills-only';
type ExportFormat = 'json' | 'markdown';

export const AgentPackModal: React.FC<AgentPackModalProps> = ({
  isOpen,
  initialMode = 'export',
  initialAgentName = null,
  config,
  isConnected,
  agents,
  skills,
  onClose,
  onImported,
}) => {
  const [mode, setMode] = useState<'export' | 'import'>(initialMode);
  const [exportScope, setExportScope] = useState<ExportScope>(
    initialAgentName ? 'single-agent' : 'all'
  );
  const [selectedAgentName, setSelectedAgentName] = useState<string>(
    initialAgentName || agents[0]?.name || ''
  );
  const [exportFormat, setExportFormat] = useState<ExportFormat>('json');
  const [packTitle, setPackTitle] = useState('');
  const [copied, setCopied] = useState(false);

  // Import state
  const [importText, setImportText] = useState('');
  const [selectedImportAgents, setSelectedImportAgents] = useState<Set<string>>(new Set());
  const [selectedImportSkills, setSelectedImportSkills] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync modal defaults when opened
  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    if (initialAgentName) {
      setExportScope('single-agent');
      setSelectedAgentName(initialAgentName);
      setPackTitle(`agent-${initialAgentName}-pack`);
    } else {
      setExportScope(agents.length > 0 ? 'all' : 'skills-only');
      setSelectedAgentName(agents[0]?.name || '');
      setPackTitle('eay-workspace-pack');
    }
    setImportNotice('');
  }, [isOpen, initialMode, initialAgentName, agents]);

  const existingAgentNames = useMemo(
    () => new Set(agents.map((a) => a.name.toLowerCase())),
    [agents]
  );
  const existingSkillNames = useMemo(
    () => new Set(skills.map((s) => s.name.toLowerCase())),
    [skills]
  );

  // Compute export bundle contents
  const exportSelection = useMemo(() => {
    if (exportScope === 'skills-only') {
      return { targetAgents: [] as GatewayAgent[], targetSkills: skills };
    }
    if (exportScope === 'single-agent') {
      const target = agents.find((a) => a.name === selectedAgentName);
      if (!target) return { targetAgents: [] as GatewayAgent[], targetSkills: [] as GatewaySkill[] };
      return {
        targetAgents: [target],
        targetSkills: collectLinkedSkills([target], skills),
      };
    }
    return { targetAgents: agents, targetSkills: skills };
  }, [exportScope, selectedAgentName, agents, skills]);

  const exportOutput = useMemo(() => {
    const label = packTitle.trim() || 'Eay Agent & Skill Pack';
    if (exportFormat === 'markdown') {
      return serializeAgentPackMarkdown(
        exportSelection.targetAgents,
        exportSelection.targetSkills,
        label
      );
    }
    return serializeAgentPackJson(
      exportSelection.targetAgents,
      exportSelection.targetSkills,
      label
    );
  }, [exportFormat, exportSelection, packTitle]);

  // Parse import text live
  const parsedImport = useMemo<{
    result: ParsedAgentPackResult | null;
    error: string | null;
  }>(() => {
    if (!importText.trim()) return { result: null, error: null };
    try {
      return { result: parseAgentPack(importText), error: null };
    } catch (err) {
      return {
        result: null,
        error: err instanceof Error ? err.message : 'Failed to parse pack.',
      };
    }
  }, [importText]);

  // Auto-select all parsed items when input changes
  useEffect(() => {
    if (!parsedImport.result) {
      setSelectedImportAgents(new Set());
      setSelectedImportSkills(new Set());
      return;
    }
    setSelectedImportAgents(new Set(parsedImport.result.agents.map((a) => a.name)));
    setSelectedImportSkills(new Set(parsedImport.result.skills.map((s) => s.name)));
  }, [parsedImport.result]);

  const handleCopyExport = () => {
    navigator.clipboard.writeText(exportOutput).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleDownloadExport = () => {
    const slug = (packTitle.trim() || 'eay-pack')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'eay-pack';
    const ext = exportFormat === 'markdown' ? '.eay-pack.md' : '.eay-pack.json';
    const mime = exportFormat === 'markdown' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8';
    const blob = new Blob([exportOutput], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportText(text);
    setImportNotice('');
    e.target.value = '';
  };

  const handleRunImport = async () => {
    if (!parsedImport.result || !isConnected) return;
    const skillsToImport = parsedImport.result.skills.filter((s) =>
      selectedImportSkills.has(s.name)
    );
    const agentsToImport = parsedImport.result.agents.filter((a) =>
      selectedImportAgents.has(a.name)
    );
    if (skillsToImport.length === 0 && agentsToImport.length === 0) return;

    setImporting(true);
    setImportNotice('');
    let importedSkills = 0;
    let importedAgents = 0;
    const failures: string[] = [];

    try {
      // Import skills first so agents referencing them resolve immediately
      for (const sk of skillsToImport) {
        try {
          await upsertSkill(config, {
            name: sk.name,
            description: sk.description,
            prompt: sk.prompt,
          });
          if (sk.enabled === false) {
            await toggleSkill(config, sk.name, false).catch(() => {});
          }
          importedSkills += 1;
        } catch (err) {
          failures.push(`skill/${sk.name}: ${err instanceof Error ? err.message : 'failed'}`);
        }
      }

      for (const ag of agentsToImport) {
        try {
          await upsertAgent(config, ag);
          importedAgents += 1;
        } catch (err) {
          failures.push(`agent/${ag.name}: ${err instanceof Error ? err.message : 'failed'}`);
        }
      }

      const summary = `Imported ${importedAgents} agent${importedAgents === 1 ? '' : 's'} & ${importedSkills} skill${importedSkills === 1 ? '' : 's'}${
        failures.length > 0 ? ` (${failures.length} failed)` : ''
      }.`;
      await onImported(summary);
      if (failures.length === 0) {
        setImportText('');
        onClose();
      } else {
        setImportNotice(`${summary} Errors: ${failures.join('; ')}`);
      }
    } finally {
      setImporting(false);
    }
  };

  const selectedCount = selectedImportAgents.size + selectedImportSkills.size;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4 text-[var(--icon-accent)]" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">
                    Agent &amp; Skill Pack Share
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">
                    Export or import portable JSON &amp; Markdown packs across gateways
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs">
                  <button
                    type="button"
                    onClick={() => setMode('export')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[calc(var(--radius-sm)-2px)] font-medium transition-colors cursor-pointer ${
                      mode === 'export'
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('import')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[calc(var(--radius-sm)-2px)] font-medium transition-colors cursor-pointer ${
                      mode === 'import'
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close pack modal"
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {mode === 'export' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        Pack Scope
                      </label>
                      <CustomSelect
                        value={exportScope}
                        onChange={(val) => setExportScope(val as ExportScope)}
                        options={[
                          {
                            value: 'all',
                            label: `All (${agents.length} agents · ${skills.length} skills)`,
                          },
                          ...(agents.length > 0
                            ? [
                                {
                                  value: 'single-agent',
                                  label: 'Single Agent + Linked Skills',
                                },
                              ]
                            : []),
                          {
                            value: 'skills-only',
                            label: `Skills Only (${skills.length})`,
                          },
                        ]}
                      />
                    </div>

                    {exportScope === 'single-agent' && agents.length > 0 ? (
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                          Agent Profile
                        </label>
                        <CustomSelect
                          mono
                          value={selectedAgentName}
                          onChange={(val) => {
                            setSelectedAgentName(val);
                            setPackTitle(`agent-${val}-pack`);
                          }}
                          options={agents.map((ag) => ({
                            value: ag.name,
                            label: `agent/${ag.name}`,
                          }))}
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                          Pack Name
                        </label>
                        <input
                          type="text"
                          value={packTitle}
                          onChange={(e) => setPackTitle(e.target.value)}
                          placeholder="my-team-pack"
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        Format
                      </label>
                      <div className="grid grid-cols-2 gap-1 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs">
                        <button
                          type="button"
                          onClick={() => setExportFormat('json')}
                          className={`inline-flex items-center justify-center gap-1 py-1 rounded-[calc(var(--radius-sm)-2px)] font-mono cursor-pointer transition-colors ${
                            exportFormat === 'json'
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <FileCode2 className="w-3 h-3" />
                          <span>JSON</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setExportFormat('markdown')}
                          className={`inline-flex items-center justify-center gap-1 py-1 rounded-[calc(var(--radius-sm)-2px)] font-mono cursor-pointer transition-colors ${
                            exportFormat === 'markdown'
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <FileText className="w-3 h-3" />
                          <span>Markdown</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Summary Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs">
                    <div className="flex items-center gap-3 font-mono text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <Bot className="w-3.5 h-3.5 text-[var(--icon-agents)]" />
                        {exportSelection.targetAgents.length} agent
                        {exportSelection.targetAgents.length === 1 ? '' : 's'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-[var(--icon-accent)]" />
                        {exportSelection.targetSkills.length} skill
                        {exportSelection.targetSkills.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-[var(--text-muted)]">
                      {exportFormat === 'json' ? 'eay-agent-pack/v1 (.eay-pack.json)' : 'Lossless Markdown (.eay-pack.md)'}
                    </span>
                  </div>

                  {/* Live Preview */}
                  <pre className="p-3.5 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] font-mono text-[11px] leading-relaxed text-[var(--text-secondary)] max-h-80 overflow-auto m-0">
                    {exportOutput}
                  </pre>
                </>
              ) : (
                <>
                  {!isConnected && (
                    <div className="px-3.5 py-2.5 rounded-[var(--radius-sm)] border border-amber-500/35 bg-amber-500/10 text-xs text-amber-300 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Connect to eay-gateway to save imported agents and skills.</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-[var(--text-secondary)]">
                      Paste or upload an <code className="font-mono">.eay-pack.json</code>,{' '}
                      <code className="font-mono">.eay-pack.md</code>, or standalone{' '}
                      <code className="font-mono">SKILL.md</code> file.
                    </div>
                    <div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json,.md,.markdown,.txt"
                        onChange={handleUploadFile}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Choose File…</span>
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={6}
                    value={importText}
                    onChange={(e) => {
                      setImportText(e.target.value);
                      setImportNotice('');
                    }}
                    placeholder='Paste JSON pack ({"format": "eay-agent-pack/v1", ...}), Markdown pack, or SKILL.md here...'
                    className="w-full px-3 py-2.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)] resize-y"
                  />

                  {parsedImport.error && (
                    <div className="px-3 py-2 rounded-[var(--radius-sm)] border border-red-500/35 bg-red-500/10 text-xs text-red-300 font-mono">
                      {parsedImport.error}
                    </div>
                  )}

                  {importNotice && (
                    <div className="px-3 py-2 rounded-[var(--radius-sm)] border border-amber-500/35 bg-amber-500/10 text-xs text-amber-300">
                      {importNotice}
                    </div>
                  )}

                  {parsedImport.result && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono text-[var(--text-secondary)]">
                          Detected:{' '}
                          <span className="text-[var(--accent)] font-semibold">
                            {parsedImport.result.detectedFormat}
                          </span>
                        </span>
                        <span className="text-[11px] font-mono text-[var(--text-muted)]">
                          {parsedImport.result.agents.length} agent
                          {parsedImport.result.agents.length === 1 ? '' : 's'} ·{' '}
                          {parsedImport.result.skills.length} skill
                          {parsedImport.result.skills.length === 1 ? '' : 's'} ready
                        </span>
                      </div>

                      {parsedImport.result.warnings.length > 0 && (
                        <div className="px-3 py-2 rounded-[var(--radius-sm)] bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 space-y-0.5">
                          {parsedImport.result.warnings.map((w, i) => (
                            <div key={i}>• {w}</div>
                          ))}
                        </div>
                      )}

                      {/* Selectable Agents */}
                      {parsedImport.result.agents.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                            Agents ({selectedImportAgents.size}/{parsedImport.result.agents.length})
                          </div>
                          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                            {parsedImport.result.agents.map((ag) => {
                              const checked = selectedImportAgents.has(ag.name);
                              const isUpdate = existingAgentNames.has(ag.name.toLowerCase());
                              return (
                                <label
                                  key={ag.name}
                                  className="flex items-start justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] cursor-pointer hover:border-[var(--border-strong)]"
                                >
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() =>
                                        setSelectedImportAgents((prev) => {
                                          const next = new Set(prev);
                                          if (next.has(ag.name)) next.delete(ag.name);
                                          else next.add(ag.name);
                                          return next;
                                        })
                                      }
                                      className="mt-0.5 accent-[var(--accent)]"
                                    />
                                    <div className="min-w-0">
                                      <div className="text-xs font-mono font-semibold text-[var(--text-primary)] break-all" title={ag.model}>
                                        agent/{ag.name}{' '}
                                        <span className="font-normal text-[var(--text-muted)]">
                                          · {ag.model}
                                        </span>
                                      </div>
                                      {ag.description && (
                                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                                          {ag.description}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono shrink-0 ${
                                      isUpdate
                                        ? 'bg-amber-500/15 text-amber-300'
                                        : 'bg-emerald-500/15 text-emerald-400'
                                    }`}
                                  >
                                    {isUpdate ? 'UPDATE' : 'NEW'}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Selectable Skills */}
                      {parsedImport.result.skills.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                            Skills ({selectedImportSkills.size}/{parsedImport.result.skills.length})
                          </div>
                          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                            {parsedImport.result.skills.map((sk) => {
                              const checked = selectedImportSkills.has(sk.name);
                              const isUpdate = existingSkillNames.has(sk.name.toLowerCase());
                              return (
                                <label
                                  key={sk.name}
                                  className="flex items-start justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] cursor-pointer hover:border-[var(--border-strong)]"
                                >
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() =>
                                        setSelectedImportSkills((prev) => {
                                          const next = new Set(prev);
                                          if (next.has(sk.name)) next.delete(sk.name);
                                          else next.add(sk.name);
                                          return next;
                                        })
                                      }
                                      className="mt-0.5 accent-[var(--accent)]"
                                    />
                                    <div className="min-w-0">
                                      <div className="text-xs font-mono font-semibold text-[var(--text-primary)] truncate">
                                        +{sk.name}
                                      </div>
                                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                                        {sk.description || sk.prompt.slice(0, 90)}
                                      </div>
                                    </div>
                                  </div>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono shrink-0 ${
                                      isUpdate
                                        ? 'bg-amber-500/15 text-amber-300'
                                        : 'bg-emerald-500/15 text-emerald-400'
                                    }`}
                                  >
                                    {isUpdate ? 'UPDATE' : 'NEW'}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between gap-3">
              <span className="text-[11px] text-[var(--text-muted)] font-mono">
                {mode === 'export'
                  ? `${exportOutput.length.toLocaleString()} chars`
                  : `${selectedCount} item${selectedCount === 1 ? '' : 's'} selected`}
              </span>
              <div className="flex items-center gap-2">
                {mode === 'export' ? (
                  <>
                    <button
                      type="button"
                      onClick={handleCopyExport}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copied ? 'Copied' : 'Copy Pack'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadExport}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>
                        Download {exportFormat === 'markdown' ? '.eay-pack.md' : '.eay-pack.json'}
                      </span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={!isConnected || importing || selectedCount === 0}
                    onClick={handleRunImport}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
                  >
                    {importing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {importing ? 'Importing…' : `Import Selected (${selectedCount})`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
