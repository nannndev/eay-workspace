import { useEffect, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CortexKnowledgeInput,
  CortexSettings,
  approveAllCortexProposals,
  approveCortexProposal,
  bootstrapCortex,
  createCortexKnowledge,
  deleteCortexKnowledge,
  generateCortexSummaries,
  getCortexCore,
  getCortexGraph,
  getCortexStatus,
  getCortexTargetDetail,
  listCortexKnowledge,
  listCortexProposals,
  rebuildCortex,
  rejectAllCortexProposals,
  rejectCortexProposal,
  searchCortex,
  updateCortexKnowledge,
  updateCortexSettings,
  verifyCortexKnowledge,
} from '../../lib/gateway';
import { gwKey } from '../gateway/gatewayQueries';
import { useGateway } from '../gateway/useGatewayConnection';

/** Activity phases eay-core emits for Cortex changes (agents proposing, reviews, rebuilds). */
export const CORTEX_SSE_PHASES = new Set([
  'cortex_rebuilt',
  'cortex_settings',
  'cortex_summaries',
  'cortex_knowledge_created',
  'cortex_knowledge_updated',
  'cortex_knowledge_deleted',
  'cortex_knowledge_approved',
  'cortex_knowledge_rejected',
]);

/** Just the Cortex status (shares the cache with `useProjectCortex`). For the composer chip. */
export function useCortexStatus(projectId: string | null | undefined, hasRoot: boolean) {
  const { config, isConnected } = useGateway();
  return useQuery({
    queryKey: [...gwKey(config, 'projectCortex'), projectId || '', 'status'],
    queryFn: () => getCortexStatus(config, projectId!),
    enabled: isConnected && hasRoot && Boolean(projectId),
    staleTime: 30_000,
  });
}

/** Code dependency graph (`folder` or `file` level), refreshed live on `cortex_*` SSE phases. */
export function useCortexFilesGraph(
  projectId: string,
  enabled: boolean,
  level: 'folder' | 'file',
  focus?: string
) {
  const { config, isConnected, liveEvents } = useGateway();
  const queryClient = useQueryClient();
  const projectKey = useMemo(() => [...gwKey(config, 'projectCortex'), projectId] as const, [config, projectId]);

  const latestCortexEvent = useMemo(() => {
    for (const ev of liveEvents) {
      if (ev.phase && (ev.phase.startsWith('cortex_') || CORTEX_SSE_PHASES.has(ev.phase))) {
        return ev.id || `${ev.ts}-${ev.phase}`;
      }
    }
    return null;
  }, [liveEvents]);

  useEffect(() => {
    if (latestCortexEvent) {
      void queryClient.invalidateQueries({ queryKey: [...projectKey, 'graph'] });
      void queryClient.invalidateQueries({ queryKey: [...projectKey, 'fileSymbols'] });
    }
  }, [latestCortexEvent, queryClient, projectKey]);

  return useQuery({
    queryKey: [...projectKey, 'graph', level, focus || ''],
    queryFn: () => getCortexGraph(config, projectId, { level, focus }),
    enabled: isConnected && enabled && Boolean(projectId),
  });
}

/** Symbols in a specific file, fetched from Cortex search. */
export function useCortexFileSymbols(projectId: string, filePath: string | null, enabled: boolean) {
  const { config, isConnected } = useGateway();
  return useQuery({
    queryKey: [...gwKey(config, 'projectCortex'), projectId, 'fileSymbols', filePath || ''],
    queryFn: async () => {
      if (!filePath) return [];
      const hits = await searchCortex(config, projectId, filePath, 100);
      return hits.filter((h) => h.kind === 'symbol' && h.path === filePath);
    },
    enabled: isConnected && enabled && Boolean(projectId) && Boolean(filePath),
  });
}

/**
 * Project Cortex data from eay-core: status, Core, Knowledge and the proposal inbox, refreshed
 * live from `cortex_*` activity events. Disabled when the project has no folder.
 */
export function useProjectCortex(projectId: string, hasRoot: boolean) {
  const { config, isConnected, liveEvents } = useGateway();
  const queryClient = useQueryClient();
  const key = useMemo(() => [...gwKey(config, 'projectCortex'), projectId] as const, [config, projectId]);
  const enabled = isConnected && hasRoot;

  const status = useQuery({ queryKey: [...key, 'status'], queryFn: () => getCortexStatus(config, projectId), enabled });
  const core = useQuery({ queryKey: [...key, 'core'], queryFn: () => getCortexCore(config, projectId), enabled });
  const knowledge = useQuery({
    queryKey: [...key, 'knowledge'],
    queryFn: () => listCortexKnowledge(config, projectId),
    enabled,
  });
  const proposals = useQuery({
    queryKey: [...key, 'proposals'],
    queryFn: () => listCortexProposals(config, projectId),
    enabled,
  });

  // Agents file proposals mid-session; refresh as soon as the gateway says something changed.
  const latestCortexEvent = useMemo(() => {
    for (const ev of liveEvents) {
      if (ev.phase && CORTEX_SSE_PHASES.has(ev.phase)) return ev.id || `${ev.ts}-${ev.phase}`;
    }
    return null;
  }, [liveEvents]);
  useEffect(() => {
    if (latestCortexEvent) void queryClient.invalidateQueries({ queryKey: key });
  }, [latestCortexEvent, queryClient, key]);

  const onSuccess = () => queryClient.invalidateQueries({ queryKey: key });
  const rebuild = useMutation({ mutationFn: () => rebuildCortex(config, projectId), onSuccess });
  const updateSettings = useMutation({
    mutationFn: (patch: Partial<CortexSettings>) => updateCortexSettings(config, projectId, patch),
    onSuccess,
  });
  const createKnowledge = useMutation({
    mutationFn: (input: CortexKnowledgeInput) => createCortexKnowledge(config, projectId, input),
    onSuccess,
  });
  const updateKnowledge = useMutation({
    mutationFn: ({ id, input }: { id: string; input: CortexKnowledgeInput }) =>
      updateCortexKnowledge(config, projectId, id, input),
    onSuccess,
  });
  const deleteKnowledge = useMutation({ mutationFn: (id: string) => deleteCortexKnowledge(config, projectId, id), onSuccess });
  const approveProposal = useMutation({
    mutationFn: ({ id, edited }: { id: string; edited?: CortexKnowledgeInput }) =>
      approveCortexProposal(config, projectId, id, edited),
    onSuccess,
  });
  const rejectProposal = useMutation({ mutationFn: (id: string) => rejectCortexProposal(config, projectId, id), onSuccess });
  const generateSummaries = useMutation({
    mutationFn: (maxFiles?: number) => generateCortexSummaries(config, projectId, maxFiles),
    onSuccess,
  });
  const bootstrap = useMutation({
    mutationFn: () => bootstrapCortex(config, projectId),
    onSuccess,
  });
  const verifyKnowledge = useMutation({
    mutationFn: (id: string) => verifyCortexKnowledge(config, projectId, id),
    onSuccess,
  });
  const approveAllProposals = useMutation({
    mutationFn: () => approveAllCortexProposals(config, projectId),
    onSuccess,
  });
  const rejectAllProposals = useMutation({
    mutationFn: () => rejectAllCortexProposals(config, projectId),
    onSuccess,
  });

  const runSearch = (query: string, limit = 20) => searchCortex(config, projectId, query, limit);
  const inspectTarget = (query: string) => getCortexTargetDetail(config, projectId, query);

  return {
    status,
    core,
    knowledge,
    proposals,
    rebuild,
    bootstrap,
    updateSettings,
    createKnowledge,
    updateKnowledge,
    deleteKnowledge,
    verifyKnowledge,
    approveProposal,
    rejectProposal,
    approveAllProposals,
    rejectAllProposals,
    generateSummaries,
    runSearch,
    inspectTarget,
  };
}
