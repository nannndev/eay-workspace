import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BrainCircuit,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileText,
  FolderTree,
  Layers,
  Link2,
  Maximize2,
  Minimize2,
  Orbit,
  Pin,
  PinOff,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import {
  GatewayConfig,
  GatewayProject,
  GatewayProjectDetail,
  GatewayProjectFootprint,
  WorkspaceSession,
} from '../../types/gateway';
import {
  ProjectGitStatusResponse,
  getProjectMemory,
} from '../../lib/gateway';
import { useProjectTasks } from '../../hooks/tasks/useProjectTasks';
import { useToast } from '../ui/ToastProvider';
import {
  CORTEX_KIND_META,
  CortexCustomMemory,
  CortexGraphNode,
  CortexLayoutMode,
  CortexMetadataState,
  CortexNodeKind,
  buildCortexGraph,
  compileCortexToMarkdown,
  createStarterCortexMemories,
  mergeCortexIntoMetadata,
  readCortexFromMetadata,
} from '../../lib/projects/cortexModel';
import { ProjectCortexCanvas } from './ProjectCortexCanvas';
import { CortexControlPanel } from './CortexControlPanel';
import { CortexFilesGraph } from './CortexFilesGraph';

interface ProjectCortexViewProps {
  config: GatewayConfig;
  project: GatewayProject;
  detail?: GatewayProjectDetail | null;
  footprint?: GatewayProjectFootprint | null;
  gitStatus?: ProjectGitStatusResponse | null;
  localSessions: WorkspaceSession[];
  onSaveProjectMetadata: (metadata: Record<string, unknown>) => Promise<void>;
  onFootprintChanged: () => void;
  onOpenLocalSession: (sessionId: string) => void;
  onSelectTab: (tab: string) => void;
  onOpenProjectFile?: (path: string, options?: { split?: boolean }) => void;
  onAskAgentPrompt?: (prompt: string) => void;
  isFullView?: boolean;
  onToggleFullView?: () => void;
}

const EDITABLE_KINDS: Array<CortexCustomMemory['kind']> = [
  'decision',
  'convention',
  'fact',
  'constraint',
];

const FILTER_KINDS: CortexNodeKind[] = [
  'decision',
  'convention',
  'fact',
  'constraint',
  'rule',
  'file',
  'task',
  'session',
];

export const ProjectCortexView: React.FC<ProjectCortexViewProps> = ({
  config,
  project,
  detail,
  footprint,
  gitStatus,
  localSessions,
  onSaveProjectMetadata,
  onFootprintChanged,
  onOpenLocalSession,
  onSelectTab,
  onOpenProjectFile,
  onAskAgentPrompt,
  isFullView,
  onToggleFullView,
}) => {
  const { toast } = useToast();
  const { tasks } = useProjectTasks(project.id);

  const [memoryMd, setMemoryMd] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);

  const [activeView, setActiveView] = useState<'network' | 'files'>('network');
  const [layoutMode, setLayoutMode] = useState<CortexLayoutMode>('constellation');
  const [topPanelCollapsed, setTopPanelCollapsed] = useState(false);
  const [localFullView, setLocalFullView] = useState(false);

  const fullView = isFullView ?? localFullView;
  const toggleFullView = () => {
    if (onToggleFullView) onToggleFullView();
    else setLocalFullView((v) => !v);
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [activeKinds, setActiveKinds] = useState<Set<CortexNodeKind> | null>(null);
  const [minStrength, setMinStrength] = useState(0);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [linkSourceId, setLinkSourceId] = useState<string | null>(null);

  // Local optimistic cortex metadata state
  const [cortexState, setCortexState] = useState<CortexMetadataState>(() =>
    readCortexFromMetadata(project.metadata)
  );

  useEffect(() => {
    setCortexState(readCortexFromMetadata(project.metadata));
  }, [project.id, project.metadata]);

  // Load `.eay/memory.md` if project has a disk root
  useEffect(() => {
    let cancelled = false;
    if (!project.root) {
      setMemoryMd('');
      return;
    }
    getProjectMemory(config, project.id)
      .then((res) => {
        if (!cancelled) setMemoryMd(res.content || '');
      })
      .catch(() => {
        if (!cancelled) setMemoryMd('');
      });
    return () => {
      cancelled = true;
    };
  }, [config, project.id, project.root, footprint?.memory_bytes]);

  const effectiveProject = useMemo<GatewayProject>(
    () => ({
      ...project,
      metadata: mergeCortexIntoMetadata(project.metadata, cortexState),
    }),
    [project, cortexState]
  );

  const graph = useMemo(
    () =>
      buildCortexGraph({
        project: effectiveProject,
        memoryMarkdown: memoryMd,
        detail,
        footprint,
        tasks,
        localSessions,
        gitChanges: gitStatus?.changes || [],
      }),
    [effectiveProject, memoryMd, detail, footprint, tasks, localSessions, gitStatus?.changes]
  );

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) || null,
    [graph.nodes, selectedNodeId]
  );

  // Inspector editing state
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editTagInput, setEditTagInput] = useState('');
  const [confirmPrune, setConfirmPrune] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // New Memory Modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newKind, setNewKind] = useState<CortexCustomMemory['kind']>('decision');
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newTagsInput, setNewTagsInput] = useState('');
  const [newPinned, setNewPinned] = useState(true);

  useEffect(() => {
    if (!fullView) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !addModalOpen && !selectedNodeId) {
        if (onToggleFullView) onToggleFullView();
        else setLocalFullView(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullView, addModalOpen, selectedNodeId, onToggleFullView]);

  useEffect(() => {
    if (selectedNode) {
      setEditTitle(selectedNode.title);
      setEditContent(selectedNode.content);
      setEditTagInput('');
      setConfirmPrune(false);
    }
  }, [selectedNode?.id, selectedNode?.title, selectedNode?.content]);

  const persistCortex = async (next: CortexMetadataState, successMsg?: string) => {
    const prev = cortexState;
    setCortexState(next);
    setSavingMeta(true);
    try {
      const merged = mergeCortexIntoMetadata(project.metadata, next);
      await onSaveProjectMetadata(merged);
      if (successMsg) toast(successMsg, 'success');
    } catch (err) {
      setCortexState(prev);
      toast(err instanceof Error ? err.message : 'Failed to save Cortex memory', 'error');
    } finally {
      setSavingMeta(false);
    }
  };

  const upsertCustomMemory = (
    node: CortexGraphNode,
    patch: Partial<CortexCustomMemory>
  ): CortexMetadataState => {
    const existingIdx = cortexState.memories.findIndex((m) => m.id === node.id);
    if (existingIdx >= 0) {
      const memories = cortexState.memories.map((m, idx) =>
        idx === existingIdx ? { ...m, ...patch, updatedAt: Date.now() } : m
      );
      return { ...cortexState, memories };
    }
    const kind = EDITABLE_KINDS.includes(node.kind as CortexCustomMemory['kind'])
      ? (node.kind as CortexCustomMemory['kind'])
      : 'fact';
    const promoted: CortexCustomMemory = {
      id: node.id,
      kind,
      title: node.title,
      content: node.content,
      tags: [...node.tags],
      pinned: node.pinned,
      strength: node.strength,
      linkedIds: [],
      updatedAt: Date.now(),
      ...patch,
    };
    return { ...cortexState, memories: [...cortexState.memories, promoted] };
  };

  const handleTogglePin = async (node: CortexGraphNode) => {
    if (node.kind === 'nucleus') return;
    const nextPinned = !node.pinned;
    if (node.editable) {
      const next = upsertCustomMemory(node, {
        pinned: nextPinned,
        strength: nextPinned ? Math.max(0.92, node.strength) : Math.min(0.75, node.strength),
      });
      await persistCortex(
        next,
        nextPinned ? `Pinned "${node.title}" to inner orbit.` : `Unpinned "${node.title}".`
      );
      return;
    }
    const pinnedSet = new Set(cortexState.pinnedNodeIds);
    if (nextPinned) pinnedSet.add(node.id);
    else pinnedSet.delete(node.id);
    await persistCortex(
      { ...cortexState, pinnedNodeIds: Array.from(pinnedSet) },
      nextPinned ? `Pinned "${node.title}" to active context.` : `Unpinned "${node.title}".`
    );
  };

  const handleSaveNodeEdits = async () => {
    if (!selectedNode || !selectedNode.editable) return;
    const trimmedTitle = editTitle.trim();
    if (!trimmedTitle) return;
    if (trimmedTitle === selectedNode.title && editContent === selectedNode.content) return;
    const next = upsertCustomMemory(selectedNode, {
      title: trimmedTitle,
      content: editContent,
    });
    await persistCortex(next, 'Memory updated.');
  };

  const handleChangeNodeKind = async (kind: CortexCustomMemory['kind']) => {
    if (!selectedNode || !selectedNode.editable) return;
    const next = upsertCustomMemory(selectedNode, { kind });
    await persistCortex(next);
  };

  const handleChangeNodeStrength = async (strength: number) => {
    if (!selectedNode || !selectedNode.editable) return;
    const next = upsertCustomMemory(selectedNode, { strength });
    await persistCortex(next);
  };

  const handleAddTag = async () => {
    if (!selectedNode || !selectedNode.editable) return;
    const clean = editTagInput.trim().toLowerCase().replace(/^#+/, '').replace(/,/g, '');
    setEditTagInput('');
    if (!clean || selectedNode.tags.includes(clean)) return;
    const next = upsertCustomMemory(selectedNode, {
      tags: [...selectedNode.tags, clean],
    });
    await persistCortex(next);
  };

  const handleRemoveTag = async (tag: string) => {
    if (!selectedNode || !selectedNode.editable) return;
    const next = upsertCustomMemory(selectedNode, {
      tags: selectedNode.tags.filter((t) => t !== tag),
    });
    await persistCortex(next);
  };

  const handlePruneNode = async (node: CortexGraphNode) => {
    if (node.kind === 'nucleus') return;
    const isInMeta = cortexState.memories.some((m) => m.id === node.id);
    const next: CortexMetadataState = {
      memories: isInMeta
        ? cortexState.memories.filter((m) => m.id !== node.id)
        : cortexState.memories,
      pinnedNodeIds: cortexState.pinnedNodeIds.filter((id) => id !== node.id),
      mutedNodeIds: isInMeta
        ? cortexState.mutedNodeIds
        : Array.from(new Set([...cortexState.mutedNodeIds, node.id])),
      customLinks: cortexState.customLinks.filter(
        (l) => l.source !== node.id && l.target !== node.id
      ),
    };
    setSelectedNodeId(null);
    await persistCortex(next, `Removed "${node.title}" from Project Cortex.`);
  };

  const handleCompleteLink = async (sourceId: string, targetId: string) => {
    setLinkSourceId(null);
    if (sourceId === targetId) return;
    const exists = cortexState.customLinks.some(
      (l) =>
        (l.source === sourceId && l.target === targetId) ||
        (l.source === targetId && l.target === sourceId)
    );
    if (exists) {
      toast('Those nodes are already linked.', 'info');
      return;
    }
    const next: CortexMetadataState = {
      ...cortexState,
      customLinks: [...cortexState.customLinks, { source: sourceId, target: targetId, label: 'linked' }],
    };
    await persistCortex(next, 'Synaptic memory link created.');
  };

  const handleRemoveManualLink = async (aId: string, bId: string) => {
    const next: CortexMetadataState = {
      ...cortexState,
      customLinks: cortexState.customLinks.filter(
        (l) =>
          !((l.source === aId && l.target === bId) || (l.source === bId && l.target === aId))
      ),
      memories: cortexState.memories.map((m) =>
        m.id === aId || m.id === bId
          ? { ...m, linkedIds: m.linkedIds.filter((x) => x !== aId && x !== bId) }
          : m
      ),
    };
    await persistCortex(next, 'Link removed.');
  };

  const handleCreateMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const tags = Array.from(
      new Set(
        newTagsInput
          .split(/[,\s]+/)
          .map((t) => t.trim().toLowerCase().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );
    const created: CortexCustomMemory = {
      id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: newKind,
      title,
      content: newContent.trim(),
      tags,
      pinned: newPinned,
      strength: newPinned ? 1 : 0.82,
      linkedIds: [],
      updatedAt: Date.now(),
    };
    const next: CortexMetadataState = {
      ...cortexState,
      memories: [...cortexState.memories, created],
    };
    setAddModalOpen(false);
    setNewTitle('');
    setNewContent('');
    setNewTagsInput('');
    setNewPinned(true);
    setSelectedNodeId(created.id);
    await persistCortex(next, `Captured "${created.title}" into Cortex.`);
  };

  const handleSeedStarter = async () => {
    const starter = createStarterCortexMemories(project.name);
    const next: CortexMetadataState = {
      ...cortexState,
      memories: [...cortexState.memories, ...starter],
      customLinks: [
        ...cortexState.customLinks,
        { source: starter[0].id, target: starter[1].id, label: 'enforces' },
        { source: starter[0].id, target: starter[2].id, label: 'guards' },
      ],
    };
    await persistCortex(next, 'Seeded 4 starter architecture memories.');
  };

  const handleCopyText = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedKey(key);
      toast(label, 'info');
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
    } catch {
      // ignore
    }
  };

  const toggleKindFilter = (kind: CortexNodeKind) => {
    setActiveKinds((prev) => {
      if (!prev) return new Set([kind]);
      const next = new Set(prev);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next.size === 0 ? null : next;
    });
  };

  const selectedConnections = useMemo(() => {
    if (!selectedNode) return [];
    const out: Array<{ node: CortexGraphNode; edgeKind: string; label?: string; manual: boolean }> =
      [];
    const seen = new Set<string>();
    for (const e of graph.edges) {
      const otherId =
        e.source === selectedNode.id
          ? e.target
          : e.target === selectedNode.id
            ? e.source
            : null;
      if (!otherId || seen.has(otherId)) continue;
      const other = graph.nodes.find((n) => n.id === otherId);
      if (!other || other.kind === 'nucleus') continue;
      seen.add(otherId);
      out.push({
        node: other,
        edgeKind: e.kind,
        label: e.label,
        manual: e.kind === 'manual',
      });
    }
    return out;
  }, [selectedNode, graph.edges, graph.nodes]);

  const curatedMemoryCount =
    graph.countsByKind.decision +
    graph.countsByKind.convention +
    graph.countsByKind.fact +
    graph.countsByKind.constraint;

  return (
    <div className="flex-1 flex flex-col min-h-0 h-full bg-[var(--bg-canvas)] overflow-hidden">
      {/* What agents actually receive (served by eay-core) — hidden in Full View or when collapsed */}
      <AnimatePresence initial={false}>
        {!fullView && !topPanelCollapsed && (
          <motion.div
            key="cortex-top-panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="shrink-0 max-h-[50%] overflow-auto"
          >
            <CortexControlPanel projectId={project.id} hasRoot={Boolean(project.root)} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Cortex Mission HUD */}
      <div className="shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-sm">
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-2">
          {/* Left: Project badge (in Full View) + Animated Layout Lens Tabs + Search */}
          <div className="flex items-center gap-2.5 flex-wrap">
            {fullView && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11.5px] font-semibold text-[var(--text-primary)]">
                <BrainCircuit className="w-3.5 h-3.5 text-[var(--accent)]" />
                {project.name}
              </span>
            )}

            <div
              className="inline-flex items-center p-0.5 rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
              role="tablist"
              aria-label="Cortex layout lenses"
            >
              {(
                [
                  { id: 'constellation', label: 'Constellation', icon: BrainCircuit },
                  { id: 'orbit', label: 'Orbits', icon: Orbit },
                  { id: 'clusters', label: 'Clusters', icon: Layers },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const isActive = activeView === 'network' && layoutMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setActiveView('network');
                      setLayoutMode(id);
                    }}
                    className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[12px] font-medium transition-colors cursor-pointer ${
                      isActive
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="cortex-lens-tab-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-[7px] bg-[var(--bg-elevated)] shadow-xs border border-[var(--border-subtle)]/80"
                      />
                    )}
                    <Icon className="w-3.5 h-3.5 relative z-10" />
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'files'}
                onClick={() => setActiveView('files')}
                className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[12px] font-medium transition-colors cursor-pointer ${
                  activeView === 'files'
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                {activeView === 'files' && (
                  <motion.span
                    layoutId="cortex-lens-tab-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-[7px] bg-[var(--bg-elevated)] shadow-xs border border-[var(--border-subtle)]/80"
                  />
                )}
                <FolderTree className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">Files</span>
              </button>
            </div>

            {activeView === 'network' && (
              <>

            <div className="relative min-w-[190px] w-56">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search memory, #tag, file…"
                aria-label="Search Cortex memories"
                className="w-full pl-8 pr-7 py-1 text-[12px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  aria-label="Clear search"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Activation Threshold Quick Toggle */}
            <div className="hidden lg:inline-flex items-center gap-1 text-[11px]">
              {(
                [
                  { label: 'All', val: 0 },
                  { label: 'Active', val: 0.6 },
                  { label: 'Pinned', val: 0.9 },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setMinStrength(opt.val)}
                  className={`px-2 py-1 rounded-[6px] transition-colors cursor-pointer ${
                    minStrength === opt.val
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
              </>
            )}
          </div>

          {/* Right: Top Panel Collapse · Full View Toggle · Copy Context · Add Memory */}
          <div className="flex items-center gap-2 flex-wrap">
            {!fullView && (
              <button
                type="button"
                onClick={() => setTopPanelCollapsed((v) => !v)}
                aria-expanded={!topPanelCollapsed}
                title={topPanelCollapsed ? 'Show Knowledge & Review Inbox panel' : 'Collapse top Knowledge panel'}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-[8px] text-[11.5px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              >
                {topPanelCollapsed ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5" />
                )}
                <span className="hidden md:inline">{topPanelCollapsed ? 'Show Inbox' : 'Hide Inbox'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleFullView}
              aria-pressed={fullView}
              title={fullView ? 'Exit Full View (Esc)' : 'Expand Cortex canvas to full workspace view'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[12px] font-medium border transition-colors cursor-pointer ${
                fullView
                  ? 'border-[var(--accent)] bg-[var(--accent)]/14 text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              {fullView ? (
                <Minimize2 className="w-3.5 h-3.5 text-[var(--accent)]" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{fullView ? 'Exit Full View' : 'Full View'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleCopyText(
                  compileCortexToMarkdown(project.name, graph.nodes),
                  'brief',
                  'Copied compiled Cortex context briefing.'
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[12px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              title="Copy compiled Cortex Markdown briefing"
            >
              {copiedKey === 'brief' ? (
                <Check className="w-3.5 h-3.5 text-[var(--status-ok)]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Copy Context</span>
            </button>

            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[12px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Memory
            </button>
          </div>
        </div>

        {/* Sub-Strip: Category Spotlight Filters & Empty Starter Action */}
        {activeView === 'network' && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-1.5 border-t border-[var(--border-subtle)]/60 text-[11px]">
          <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter memory categories">
            {FILTER_KINDS.map((kind) => {
              const count = graph.countsByKind[kind];
              if (count === 0) return null;
              const meta = CORTEX_KIND_META[kind];
              const active = activeKinds?.has(kind) ?? false;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => toggleKindFilter(kind)}
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold ring-1 ring-[var(--border-strong)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/60'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ background: meta.color }}
                  />
                  <span>{meta.shortLabel}</span>
                  <span className="font-mono tabular-nums text-[10.5px] text-[var(--text-muted)]">
                    {count}
                  </span>
                </button>
              );
            })}

            {activeKinds && (
              <button
                type="button"
                onClick={() => setActiveKinds(null)}
                className="px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Show all
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            {curatedMemoryCount === 0 && (
              <button
                type="button"
                disabled={savingMeta}
                onClick={handleSeedStarter}
                className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--accent-secondary)] hover:underline disabled:opacity-40 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                Seed starter architecture memories
              </button>
            )}
            <span className="font-mono tabular-nums text-[10.5px] text-[var(--text-muted)]">
              {graph.nodes.length - 1} memories · {graph.edges.length} synapses
            </span>
          </div>
        </div>
        )}
      </div>

      {/* Main Split Area: Files Dependency Graph OR Constellation + Contextual Side Inspector */}
      {activeView === 'files' ? (
        <CortexFilesGraph
          projectId={project.id}
          hasRoot={Boolean(project.root)}
          onOpenProjectFile={onOpenProjectFile}
          onAskAgentPrompt={onAskAgentPrompt}
        />
      ) : (
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        <ProjectCortexCanvas
          graph={graph}
          layoutMode={layoutMode}
          selectedNodeId={selectedNodeId}
          searchQuery={searchQuery}
          activeKinds={activeKinds}
          minStrength={minStrength}
          linkSourceId={linkSourceId}
          onSelectNode={setSelectedNodeId}
          onCompleteLink={handleCompleteLink}
          onCancelLink={() => setLinkSourceId(null)}
        />

        {/* Contextual Node Inspector Drawer */}
        {selectedNode && (
          <aside
            aria-label="Cortex node inspector"
            className="w-full sm:w-[360px] shrink-0 h-full flex flex-col border-l border-[var(--border-strong)] bg-[var(--bg-surface)] z-30 shadow-2xl absolute sm:static right-0 top-0"
          >
            {/* Inspector Header */}
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ background: CORTEX_KIND_META[selectedNode.kind].color }}
                />
                <span className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
                  {CORTEX_KIND_META[selectedNode.kind].label}
                </span>
                <span className="text-[10.5px] font-mono text-[var(--text-muted)] truncate">
                  · {selectedNode.sourceLabel}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {selectedNode.kind !== 'nucleus' && (
                  <button
                    type="button"
                    disabled={savingMeta}
                    onClick={() => handleTogglePin(selectedNode)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium transition-colors cursor-pointer ${
                      selectedNode.pinned
                        ? 'bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                    title={
                      selectedNode.pinned
                        ? 'Pinned to inner orbit (always injected)'
                        : 'Pin to inner orbit'
                    }
                  >
                    {selectedNode.pinned ? (
                      <>
                        <PinOff className="w-3 h-3" />
                        Pinned
                      </>
                    ) : (
                      <>
                        <Pin className="w-3 h-3" />
                        Pin
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(null)}
                  className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  aria-label="Close inspector"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Inspector Body */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
              {/* Title */}
              {selectedNode.editable ? (
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  onBlur={handleSaveNodeEdits}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                  aria-label="Memory title"
                  className="w-full text-[15px] font-semibold bg-transparent text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--border-strong)] rounded-[6px] px-1 -mx-1"
                />
              ) : (
                <h3 className="text-[15px] font-semibold text-[var(--text-primary)] leading-snug">
                  {selectedNode.title}
                </h3>
              )}

              {/* Orbit & Token Metadata Line */}
              <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                <span className="uppercase">{selectedNode.orbit} orbit</span>
                <span>·</span>
                <span>~{selectedNode.tokens} tokens</span>
                <span>·</span>
                <span>{Math.round(selectedNode.strength * 100)}% activation</span>
              </div>

              {/* Editable Category Selector */}
              {selectedNode.editable && (
                <div className="space-y-1.5">
                  <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Memory Type
                  </span>
                  <div className="grid grid-cols-4 gap-1">
                    {EDITABLE_KINDS.map((k) => {
                      const active = selectedNode.kind === k;
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => handleChangeNodeKind(k)}
                          className={`px-1.5 py-1 rounded-[6px] text-[11px] font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {CORTEX_KIND_META[k].shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Content Body */}
              <div className="space-y-1.5">
                <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Context Payload
                </span>
                {selectedNode.editable ? (
                  <textarea
                    rows={5}
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    onBlur={handleSaveNodeEdits}
                    placeholder="Write concise facts, decisions, or rules for agents…"
                    className="w-full px-3 py-2 text-[12.5px] leading-relaxed rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
                  />
                ) : (
                  <p className="px-3 py-2.5 text-[12.5px] leading-relaxed rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] whitespace-pre-wrap">
                    {selectedNode.content}
                  </p>
                )}
              </div>

              {/* Activation Weight Slider (Editable Memories) */}
              {selectedNode.editable && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium uppercase tracking-wider text-[var(--text-muted)]">
                      Recall Priority
                    </span>
                    <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                      {Math.round(selectedNode.strength * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={30}
                    max={100}
                    step={5}
                    value={Math.round(selectedNode.strength * 100)}
                    onChange={(e) => handleChangeNodeStrength(Number(e.target.value) / 100)}
                    aria-label="Recall priority"
                    className="w-full accent-[var(--accent-secondary)] cursor-pointer"
                  />
                </div>
              )}

              {/* Semantic Tags */}
              {(selectedNode.editable || selectedNode.tags.length > 0) && (
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    <Tag className="w-3 h-3" />
                    Semantic Tags
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedNode.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-secondary)]"
                      >
                        #{tag}
                        {selectedNode.editable && (
                          <button
                            type="button"
                            onClick={() => handleRemoveTag(tag)}
                            className="text-[var(--text-muted)] hover:text-[var(--status-err)]"
                            aria-label={`Remove tag ${tag}`}
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                  {selectedNode.editable && (
                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        value={editTagInput}
                        onChange={(e) => setEditTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault();
                            handleAddTag();
                          }
                        }}
                        placeholder="Add #tag to auto-link related nodes…"
                        className="flex-1 px-2.5 py-1 text-[11.5px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
                      />
                      <button
                        type="button"
                        disabled={!editTagInput.trim()}
                        onClick={handleAddTag}
                        className="px-2 py-1 rounded-[7px] text-[11px] font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-40"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Contextual Jump Buttons */}
              {(selectedNode.sessionId || selectedNode.taskId || selectedNode.kind === 'rule') && (
                <div className="flex flex-wrap gap-2">
                  {selectedNode.sessionId && (
                    <button
                      type="button"
                      onClick={() => onOpenLocalSession(selectedNode.sessionId!)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-[11.5px] font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open Chat Session
                    </button>
                  )}
                  {selectedNode.taskId && (
                    <button
                      type="button"
                      onClick={() => onSelectTab('tasks')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-[11.5px] font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open in Tasks
                    </button>
                  )}
                  {selectedNode.kind === 'rule' && (
                    <button
                      type="button"
                      onClick={() => onSelectTab('instructions')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-[11.5px] font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <FileText className="w-3 h-3" />
                      Edit Instructions
                    </button>
                  )}
                </div>
              )}

              {/* Synaptic Connections */}
              <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Synaptic Links ({selectedConnections.length})
                  </span>
                  {selectedNode.kind !== 'nucleus' && (
                    <button
                      type="button"
                      onClick={() =>
                        setLinkSourceId((curr) =>
                          curr === selectedNode.id ? null : selectedNode.id
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-secondary)] hover:underline cursor-pointer"
                    >
                      <Link2 className="w-3 h-3" />
                      Link node
                    </button>
                  )}
                </div>
                {selectedConnections.length === 0 ? (
                  <p className="text-[11.5px] text-[var(--text-muted)]">
                    No cross-links yet. Add shared #tags or click &ldquo;Link node&rdquo; to wire
                    related context.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {selectedConnections.map(({ node, label, manual }) => (
                      <div
                        key={node.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[7px] bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)] text-[12px]"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedNodeId(node.id)}
                          className="flex items-center gap-2 min-w-0 text-left hover:underline cursor-pointer"
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ background: CORTEX_KIND_META[node.kind].color }}
                          />
                          <span className="truncate text-[var(--text-primary)]">{node.title}</span>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {label && (
                            <span className="text-[10px] font-mono text-[var(--text-muted)]">
                              {label}
                            </span>
                          )}
                          {manual && (
                            <button
                              type="button"
                              onClick={() => handleRemoveManualLink(selectedNode.id, node.id)}
                              className="text-[var(--text-muted)] hover:text-[var(--status-err)]"
                              title="Remove manual link"
                              aria-label={`Unlink ${node.title}`}
                            >
                              <Unlink className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Inspector Footer Actions */}
            <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50">
              <button
                type="button"
                onClick={() =>
                  handleCopyText(
                    `## ${selectedNode.title}\n${selectedNode.content}`,
                    selectedNode.id,
                    'Copied memory snippet.'
                  )
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                {copiedKey === selectedNode.id ? (
                  <Check className="w-3 h-3 text-[var(--status-ok)]" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                Copy snippet
              </button>

              {selectedNode.kind !== 'nucleus' && (
                confirmPrune ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handlePruneNode(selectedNode)}
                      className="px-2 py-1 rounded-[6px] text-[11px] font-semibold bg-[rgba(239,68,68,0.14)] text-[var(--status-err)] cursor-pointer"
                    >
                      Confirm Forget
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmPrune(false)}
                      className="px-1.5 py-1 text-[11px] text-[var(--text-muted)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmPrune(true)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-[7px] text-[11.5px] font-medium text-[var(--status-err)] hover:bg-[rgba(239,68,68,0.1)] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Forget
                  </button>
                )
              )}
            </div>
          </aside>
        )}
      </div>
      )}

      {/* Capture New Memory Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          onClick={() => setAddModalOpen(false)}
        >
          <form
            onSubmit={handleCreateMemory}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70">
              <div className="flex items-center gap-2">
                <BrainCircuit className="w-4 h-4 text-[var(--accent-secondary)]" />
                <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Capture Cortex Memory
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div className="grid grid-cols-4 gap-1.5">
                {EDITABLE_KINDS.map((k) => {
                  const meta = CORTEX_KIND_META[k];
                  const active = newKind === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setNewKind(k)}
                      className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-[7px] text-[11.5px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ background: meta.color }}
                      />
                      {meta.shortLabel}
                    </button>
                  );
                })}
              </div>

              <input
                autoFocus
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Memory title (e.g. Auth uses PKCE + HttpOnly cookies)…"
                className="w-full px-3 py-2 text-[13.5px] font-medium rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
              />

              <textarea
                rows={4}
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Details, rationale, file references, or guardrails agents should remember…"
                className="w-full px-3 py-2 text-[12.5px] leading-relaxed rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
              />

              <input
                value={newTagsInput}
                onChange={(e) => setNewTagsInput(e.target.value)}
                placeholder="Tags separated by comma or space (e.g. auth, api, security)…"
                className="w-full px-3 py-1.5 text-[12px] font-mono rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
              />

              <label className="inline-flex items-center gap-2 text-[12px] text-[var(--text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={newPinned}
                  onChange={(e) => setNewPinned(e.target.checked)}
                  className="rounded border-[var(--border-strong)] accent-[var(--accent-secondary)]"
                />
                Pin to inner orbit (always injected into agent context)
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="px-3 py-1.5 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newTitle.trim() || savingMeta}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] text-[12px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Memory
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
