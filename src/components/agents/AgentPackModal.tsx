import React from 'react';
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
import { CustomSelect } from '../ui/CustomSelect';
import { ExportScope, useAgentPackModalState } from '../../hooks/agents/useAgentPackModalState';
import { AgentPackModalImportSelection } from './AgentPackModalImportSelection';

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
  const {
    mode,
    setMode,
    exportScope,
    setExportScope,
    selectedAgentName,
    setSelectedAgentName,
    exportFormat,
    setExportFormat,
    packTitle,
    setPackTitle,
    copied,
    importText,
    setImportText,
    selectedImportAgents,
    setSelectedImportAgents,
    selectedImportSkills,
    setSelectedImportSkills,
    importing,
    importNotice,
    setImportNotice,
    fileInputRef,
    existingAgentNames,
    existingSkillNames,
    exportSelection,
    exportOutput,
    parsedImport,
    handleCopyExport,
    handleDownloadExport,
    handleUploadFile,
    handleRunImport,
    selectedCount,
  } = useAgentPackModalState({
    isOpen,
    initialMode,
    initialAgentName,
    config,
    isConnected,
    agents,
    skills,
    onClose,
    onImported,
  });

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
                    <AgentPackModalImportSelection
                      parsedImport={parsedImport}
                      selectedImportAgents={selectedImportAgents}
                      setSelectedImportAgents={setSelectedImportAgents}
                      selectedImportSkills={selectedImportSkills}
                      setSelectedImportSkills={setSelectedImportSkills}
                      existingAgentNames={existingAgentNames}
                      existingSkillNames={existingSkillNames}
                    />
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
