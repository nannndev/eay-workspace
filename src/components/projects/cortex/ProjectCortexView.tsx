import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  GatewayConfig,
  GatewayProject,
  GatewayProjectDetail,
  GatewayProjectFootprint,
  WorkspaceSession,
} from '../../../types/gateway';
import {
  ProjectGitStatusResponse,
  getProjectMemory,
} from '../../../lib/gateway';
import { useProjectTasks } from '../../../hooks/tasks/useProjectTasks';
import { buildProjectCortexViewActions } from '../../../hooks/projects/buildProjectCortexViewActions';
import { useToast } from '../../ui/ToastProvider';
import {
  CortexCustomMemory,
  CortexGraphNode,
  CortexLayoutMode,
  CortexMetadataState,
  CortexNodeKind,
  buildCortexGraph,
  mergeCortexIntoMetadata,
  readCortexFromMetadata,
} from '../../../lib/projects/cortexModel';
import { ProjectCortexCanvas } from './ProjectCortexCanvas';
import { CortexControlPanel } from './CortexControlPanel';
import { CortexFilesGraph } from './CortexFilesGraph';
import { ProjectCortexViewHud } from './ProjectCortexViewHud';
import { ProjectCortexViewInspector } from './ProjectCortexViewInspector';
import { ProjectCortexViewAddMemoryModal } from './ProjectCortexViewAddMemoryModal';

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

  const {
    handleTogglePin,
    handleSaveNodeEdits,
    handleChangeNodeKind,
    handleChangeNodeStrength,
    handleAddTag,
    handleRemoveTag,
    handlePruneNode,
    handleCompleteLink,
    handleRemoveManualLink,
    handleCreateMemory,
    handleSeedStarter,
    handleCopyText,
  } = buildProjectCortexViewActions({
    project,
    onSaveProjectMetadata,
    toast,
    cortexState,
    setCortexState,
    setSavingMeta,
    selectedNode,
    setSelectedNodeId,
    setLinkSourceId,
    editTitle,
    editContent,
    editTagInput,
    setEditTagInput,
    setCopiedKey,
    setAddModalOpen,
    newKind,
    newTitle,
    setNewTitle,
    newContent,
    setNewContent,
    newTagsInput,
    setNewTagsInput,
    newPinned,
    setNewPinned,
  });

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
      <ProjectCortexViewHud
        project={project}
        graph={graph}
        fullView={fullView}
        toggleFullView={toggleFullView}
        activeView={activeView}
        setActiveView={setActiveView}
        layoutMode={layoutMode}
        setLayoutMode={setLayoutMode}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        minStrength={minStrength}
        setMinStrength={setMinStrength}
        topPanelCollapsed={topPanelCollapsed}
        setTopPanelCollapsed={setTopPanelCollapsed}
        handleCopyText={handleCopyText}
        copiedKey={copiedKey}
        setAddModalOpen={setAddModalOpen}
        activeKinds={activeKinds}
        setActiveKinds={setActiveKinds}
        toggleKindFilter={toggleKindFilter}
        curatedMemoryCount={curatedMemoryCount}
        savingMeta={savingMeta}
        handleSeedStarter={handleSeedStarter}
      />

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
          <ProjectCortexViewInspector
            selectedNode={selectedNode}
            setSelectedNodeId={setSelectedNodeId}
            savingMeta={savingMeta}
            handleTogglePin={handleTogglePin}
            editTitle={editTitle}
            setEditTitle={setEditTitle}
            editContent={editContent}
            setEditContent={setEditContent}
            editTagInput={editTagInput}
            setEditTagInput={setEditTagInput}
            handleSaveNodeEdits={handleSaveNodeEdits}
            handleChangeNodeKind={handleChangeNodeKind}
            handleChangeNodeStrength={handleChangeNodeStrength}
            handleAddTag={handleAddTag}
            handleRemoveTag={handleRemoveTag}
            onOpenLocalSession={onOpenLocalSession}
            onSelectTab={onSelectTab}
            selectedConnections={selectedConnections}
            setLinkSourceId={setLinkSourceId}
            handleRemoveManualLink={handleRemoveManualLink}
            handleCopyText={handleCopyText}
            copiedKey={copiedKey}
            confirmPrune={confirmPrune}
            setConfirmPrune={setConfirmPrune}
            handlePruneNode={handlePruneNode}
          />
        )}
      </div>
      )}

      {/* Capture New Memory Modal */}
      {addModalOpen && (
        <ProjectCortexViewAddMemoryModal
          setAddModalOpen={setAddModalOpen}
          handleCreateMemory={handleCreateMemory}
          newKind={newKind}
          setNewKind={setNewKind}
          newTitle={newTitle}
          setNewTitle={setNewTitle}
          newContent={newContent}
          setNewContent={setNewContent}
          newTagsInput={newTagsInput}
          setNewTagsInput={setNewTagsInput}
          newPinned={newPinned}
          setNewPinned={setNewPinned}
          savingMeta={savingMeta}
        />
      )}
    </div>
  );
};
