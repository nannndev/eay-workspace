import React from 'react';
import { GatewayProject } from '../../types/gateway';
import type { ToastKind } from '../../components/ui/ToastProvider';
import {
  CortexCustomMemory,
  CortexGraphNode,
  CortexMetadataState,
  createStarterCortexMemories,
  mergeCortexIntoMetadata,
} from '../../lib/projects/cortexModel';
import { EDITABLE_KINDS } from '../../lib/projects/projectCortexViewKinds';

interface UseProjectCortexViewActionsArgs {
  project: GatewayProject;
  onSaveProjectMetadata: (metadata: Record<string, unknown>) => Promise<void>;
  toast: (message: string, kind?: ToastKind) => void;
  cortexState: CortexMetadataState;
  setCortexState: React.Dispatch<React.SetStateAction<CortexMetadataState>>;
  setSavingMeta: React.Dispatch<React.SetStateAction<boolean>>;
  selectedNode: CortexGraphNode | null;
  setSelectedNodeId: React.Dispatch<React.SetStateAction<string | null>>;
  setLinkSourceId: React.Dispatch<React.SetStateAction<string | null>>;
  editTitle: string;
  editContent: string;
  editTagInput: string;
  setEditTagInput: React.Dispatch<React.SetStateAction<string>>;
  setCopiedKey: React.Dispatch<React.SetStateAction<string | null>>;
  setAddModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  newKind: CortexCustomMemory['kind'];
  newTitle: string;
  setNewTitle: React.Dispatch<React.SetStateAction<string>>;
  newContent: string;
  setNewContent: React.Dispatch<React.SetStateAction<string>>;
  newTagsInput: string;
  setNewTagsInput: React.Dispatch<React.SetStateAction<string>>;
  newPinned: boolean;
  setNewPinned: React.Dispatch<React.SetStateAction<boolean>>;
}

/** Optimistic Cortex metadata mutations (pin, edit, tag, prune, link, create, seed) and clipboard copy. */
export function useProjectCortexViewActions({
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
}: UseProjectCortexViewActionsArgs) {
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

  return {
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
  };
}
