import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GatewayAgent, GatewayConfig, GatewaySkill } from '../../types/gateway';
import {
  ParsedAgentPackResult,
  collectLinkedSkills,
  parseAgentPack,
  serializeAgentPackJson,
  serializeAgentPackMarkdown,
} from '../../lib/agents/agentBundle';
import { toggleSkill, upsertAgent, upsertSkill } from '../../lib/gateway';

export type ExportScope = 'all' | 'single-agent' | 'skills-only';
export type ExportFormat = 'json' | 'markdown';

interface AgentPackModalStateArgs {
  isOpen: boolean;
  initialMode: 'export' | 'import';
  initialAgentName: string | null;
  config: GatewayConfig;
  isConnected: boolean;
  agents: GatewayAgent[];
  skills: GatewaySkill[];
  onClose: () => void;
  onImported: (summary: string) => Promise<void> | void;
}

/** State, export/import derivations and handlers for AgentPackModal. */
export function useAgentPackModalState({
  isOpen,
  initialMode,
  initialAgentName,
  config,
  isConnected,
  agents,
  skills,
  onClose,
  onImported,
}: AgentPackModalStateArgs) {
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

  return {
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
  };
}
