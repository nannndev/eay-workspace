import React from 'react';
import { GatewayConfig, GatewaySubagentRun } from '../../types/gateway';
import {
  answerApproval,
  cancelSubagent,
  deleteSubagent,
  getSubagentDetail,
  spawnSubagent,
} from '../../lib/gateway';
import { UnifiedTreeNode } from '../../lib/agentTree/layout';

/** Node actions for AgentTreeCanvas: collapse, select, approve, cancel, detail, delete and spawn. */
export function buildAgentTreeCanvasActions({
  config,
  isConnected,
  onRefresh,
  rootTree,
  selectedNode,
  collapsedIds,
  setCollapsedIds,
  setSelectedNodeId,
  setInspectorOpen,
  setSimApproved,
  setSimStep,
  setQuickSpawnOpen,
  quickSpawnParentId,
  setQuickSpawnParentId,
  quickSpawnApiKey,
  spawnPrompt,
  setSpawnPrompt,
  setSpawning,
  setSpawnNotice,
  setFetchedDetail,
  setLoadingDetail,
}: {
  config: GatewayConfig;
  isConnected: boolean;
  onRefresh: () => Promise<void>;
  rootTree: UnifiedTreeNode;
  selectedNode: UnifiedTreeNode | null;
  collapsedIds: Set<string>;
  setCollapsedIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setSelectedNodeId: React.Dispatch<React.SetStateAction<string | null>>;
  setInspectorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSimApproved: React.Dispatch<React.SetStateAction<boolean | null>>;
  setSimStep: React.Dispatch<React.SetStateAction<number>>;
  setQuickSpawnOpen: React.Dispatch<React.SetStateAction<boolean>>;
  quickSpawnParentId: string;
  setQuickSpawnParentId: React.Dispatch<React.SetStateAction<string>>;
  quickSpawnApiKey: string;
  spawnPrompt: string;
  setSpawnPrompt: React.Dispatch<React.SetStateAction<string>>;
  setSpawning: React.Dispatch<React.SetStateAction<boolean>>;
  setSpawnNotice: React.Dispatch<React.SetStateAction<string>>;
  setFetchedDetail: React.Dispatch<React.SetStateAction<GatewaySubagentRun | null>>;
  setLoadingDetail: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleCollapseAll = () => {
    if (collapsedIds.size > 0) {
      setCollapsedIds(new Set());
      return;
    }
    const collapsible = new Set<string>();
    const walk = (n: UnifiedTreeNode) => {
      if (n.state !== 'root' && n.children.length > 0) collapsible.add(n.id);
      n.children.forEach(walk);
    };
    walk(rootTree);
    setCollapsedIds(collapsible);
  };

  const handleSelectNode = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    setFetchedDetail(null);
    setInspectorOpen(true);
  };

  const handleApprove = async (node: UnifiedTreeNode, approve: boolean) => {
    if (node.isSimulated) {
      setSimApproved(approve);
      setSimStep(5);
      return;
    }
    if (!node.approval) return;
    await answerApproval(config, node.approval.id, approve);
    await onRefresh();
  };

  const handleCancel = async (node: UnifiedTreeNode) => {
    if (node.isSimulated || !node.runId) return;
    await cancelSubagent(config, node.runId);
    await onRefresh();
  };

  const handleFetchDetail = async (node: UnifiedTreeNode) => {
    if (node.isSimulated || !node.runId || !isConnected) return;
    setLoadingDetail(true);
    try {
      const detail = await getSubagentDetail(config, node.runId);
      setFetchedDetail(detail);
    } catch (err) {
      setSpawnNotice(err instanceof Error ? err.message : 'Failed to fetch run detail.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleDeleteRun = async (node: UnifiedTreeNode) => {
    if (node.isSimulated || !node.runId || !isConnected) return;
    try {
      await deleteSubagent(config, node.runId);
      setFetchedDetail(null);
      setInspectorOpen(false);
      setSelectedNodeId(null);
      await onRefresh();
    } catch (err) {
      setSpawnNotice(err instanceof Error ? err.message : 'Failed to delete run.');
    }
  };

  const handleSpawnSubagent = async (
    e: React.FormEvent,
    customRole?: string,
    customModel?: string
  ) => {
    e.preventDefault();
    if (!spawnPrompt.trim() || !isConnected) return;
    setSpawning(true);
    setSpawnNotice('');
    try {
      const targetModel =
        customModel ||
        (selectedNode?.agentConfig
          ? `agent/${selectedNode.agentConfig.name}`
          : selectedNode && selectedNode.state !== 'root'
          ? selectedNode.model
          : 'auto');
      const targetRole =
        customRole || selectedNode?.agentConfig?.name || selectedNode?.name || 'Worker';
      const parentRunId =
        quickSpawnParentId ||
        (!selectedNode?.isSimulated && selectedNode?.runId ? selectedNode.runId : undefined);
      const effectiveApiKey = quickSpawnApiKey.trim() || config.virtualKey.trim() || undefined;
      await spawnSubagent(config, {
        role: targetRole,
        model: targetModel,
        prompt: spawnPrompt.trim(),
        mcp: selectedNode?.agentConfig?.mcp,
        skills: selectedNode?.agentConfig?.skills,
        ...(parentRunId ? { parent_id: parentRunId } : {}),
        ...(effectiveApiKey ? { api_key: effectiveApiKey } : {}),
      });
      setSpawnPrompt('');
      setQuickSpawnParentId('');
      setQuickSpawnOpen(false);
      setSpawnNotice(`Dispatched ${targetRole}.`);
      await onRefresh();
    } catch (err) {
      setSpawnNotice(err instanceof Error ? err.message : 'Spawn failed.');
    } finally {
      setSpawning(false);
    }
  };

  return {
    toggleCollapse,
    handleToggleCollapseAll,
    handleSelectNode,
    handleApprove,
    handleCancel,
    handleFetchDetail,
    handleDeleteRun,
    handleSpawnSubagent,
  };
}
