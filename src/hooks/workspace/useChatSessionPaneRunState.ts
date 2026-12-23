import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CanvasArtifact,
  GatewayApproval,
  GatewayConfig,
  GatewayEvent,
  GatewaySubagentRun,
  GatewayTeam,
  WorkspaceSession,
} from '../../types/gateway';
import { answerApproval, buildChatRequestSpec } from '../../lib/gateway';
import { isApprovalActive } from '../../lib/agents/approvalTimer';
import { detectWhipContext } from '../../lib/workspace/whip/smartWhip';
import { getWebMode } from '../../lib/workspace/webMode';
import {
  LOCAL_CANVAS_DEMO_HTML,
  computeRunLineageMaps,
} from '../../lib/workspace/workspaceRunLineage';
import { ChatStreamController } from './useChatStream';
import { useApprovals } from '../gateway/gatewayQueries';

/** Derived run state for ChatSessionPane: token stats, run lineage, live approvals, whip stall and request preview. */
export function useChatSessionPaneRunState({
  session,
  allSessions,
  chat,
  config,
  onOpenArtifact,
  onUpdateSession,
  isStreaming,
  activeRunId,
  liveEvents,
  subagentTree,
  teams,
  approvals,
  refetchApprovals,
  onRefreshApprovals,
  inspectOpen,
  input,
}: {
  session: WorkspaceSession;
  allSessions: WorkspaceSession[];
  chat: ChatStreamController;
  config: GatewayConfig;
  onOpenArtifact: (art: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  isStreaming: boolean;
  activeRunId: string | null;
  liveEvents: GatewayEvent[];
  subagentTree: GatewaySubagentRun[];
  teams: GatewayTeam[];
  approvals: GatewayApproval[];
  refetchApprovals: ReturnType<typeof useApprovals>['refetch'];
  onRefreshApprovals: () => void;
  inspectOpen: boolean;
  input: string;
}) {
  const sessionTokenStats = useMemo(() => {
    let prompt = 0;
    let completion = 0;
    let total = 0;
    for (const m of session.messages) {
      if (m.usage) {
        const p = m.usage.prompt_tokens || 0;
        const c = m.usage.completion_tokens || 0;
        const t = m.usage.total_tokens || p + c;
        prompt += p;
        completion += c;
        total += t;
      }
    }
    return { prompt, completion, total };
  }, [session.messages]);

  const branchesByMessageId = useMemo(() => {
    const map = new Map<string, WorkspaceSession[]>();
    for (const s of allSessions) {
      if (s.parentSessionId === session.id && s.forkedFromMessageId) {
        const list = map.get(s.forkedFromMessageId) || [];
        list.push(s);
        map.set(s.forkedFromMessageId, list);
      }
    }
    return map;
  }, [allSessions, session.id]);

  const handleRunLocalCanvasDemo = () => {
    onOpenArtifact({
      title: 'focus-timer.html',
      language: 'html',
      kind: 'html',
      content: LOCAL_CANVAS_DEMO_HTML,
    });
  };

  const activeTeam = useMemo(
    () => (session.teamId ? teams.find((t) => t.id === session.teamId) || null : null),
    [session.teamId, teams]
  );

  const messageRunIdSignature = useMemo(() => {
    let sig = '';
    for (let i = 0; i < session.messages.length; i++) {
      const rid = session.messages[i].runId;
      if (rid) sig += `${rid}|`;
    }
    return sig;
  }, [session.messages]);

  const { eventsByRunId, subagentsByRunId, activeLineageIds } = useMemo(
    () => computeRunLineageMaps(liveEvents, subagentTree, session.messages, activeRunId),
    // computeRunLineageMaps only inspects msg.runId; keying on messageRunIdSignature keeps Maps stable during text streaming
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [liveEvents, subagentTree, messageRunIdSignature, activeRunId]
  );

  const activeRunEvents = useMemo(
    () => (activeRunId ? eventsByRunId.get(activeRunId) || [] : []),
    [eventsByRunId, activeRunId]
  );

  const sessionRunIds = useMemo(() => {
    const ids = new Set<string>();
    if (activeRunId) ids.add(activeRunId);
    for (const id of activeLineageIds) ids.add(id);
    for (const m of session.messages) {
      if (m.runId) ids.add(m.runId);
    }
    return ids;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRunId, activeLineageIds, messageRunIdSignature]);

  useEffect(() => {
    if (!activeRunId || activeRunEvents.length === 0) return;
    onUpdateSession((prev) => {
      const target = prev.messages.find((m) => m.runId === activeRunId);
      if (!target || (target.toolEvents && target.toolEvents.length === activeRunEvents.length)) {
        return prev;
      }
      return {
        ...prev,
        messages: prev.messages.map((m) =>
          m.runId === activeRunId ? { ...m, toolEvents: activeRunEvents } : m
        ),
      };
    });
  }, [activeRunId, activeRunEvents, onUpdateSession]);

  const handleRetryTurn = (assistantMsgId: string, overrideModel?: string) => {
    if (isStreaming) return;
    const idx = session.messages.findIndex((m) => m.id === assistantMsgId);
    if (idx < 1) return;
    const prevUser = session.messages[idx - 1];
    if (!prevUser || prevUser.role !== 'user') return;
    const baseMessages = session.messages.slice(0, idx - 1);
    const nextSession = overrideModel ? { ...session, model: overrideModel } : session;
    if (overrideModel) {
      onUpdateSession((prev) => ({ ...prev, model: overrideModel }));
    }
    void chat.send(nextSession, baseMessages, prevUser.content, prevUser.attachments || []);
  };

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (approvals.length === 0) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (approvals.some((a) => !isApprovalActive(a, t))) {
        void refetchApprovals();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [approvals, refetchApprovals]);

  const activeRunApprovals = useMemo(() => {
    const live = approvals.filter((a) => isApprovalActive(a, nowMs));
    if (!activeRunId) return live;
    return live.filter(
      (a) => !a.run_id || a.run_id === activeRunId || activeLineageIds.has(a.run_id)
    );
  }, [approvals, activeRunId, activeLineageIds, nowMs]);

  const handleAnswerApproval = async (approvalId: string, approve: boolean) => {
    await answerApproval(config, approvalId, approve).catch(() => {});
    onRefreshApprovals();
  };

  // Smart Stickman Whip live stall detector: tracks latest streaming text/reasoning/event progress
  const lastAssistantMsg = session.messages[session.messages.length - 1];
  const liveProgressSignature = isStreaming
    ? `${activeRunId || ''}:${activeRunEvents.length}:${activeRunEvents[0]?.phase || ''}:${lastAssistantMsg?.content?.length || 0}:${lastAssistantMsg?.reasoning?.length || 0}`
    : '';
  const lastProgressAtRef = useRef<number>(Date.now());
  const [isWhipStalled, setIsWhipStalled] = useState(false);

  useEffect(() => {
    lastProgressAtRef.current = Date.now();
    setIsWhipStalled(false);
  }, [liveProgressSignature, isStreaming]);

  useEffect(() => {
    if (!isStreaming || activeRunApprovals.length > 0) {
      setIsWhipStalled(false);
      return;
    }
    const id = window.setInterval(() => {
      if (Date.now() - lastProgressAtRef.current >= 10000) {
        setIsWhipStalled(true);
      }
    }, 2000);
    return () => window.clearInterval(id);
  }, [isStreaming, activeRunApprovals.length]);

  const stickmanContextMode = useMemo(
    () =>
      detectWhipContext({
        activeRunEvents,
        hasPendingApprovals: activeRunApprovals.length > 0,
        isStalled: isWhipStalled,
      }),
    [activeRunEvents, activeRunApprovals.length, isWhipStalled]
  );

  const requestPreview = useMemo(() => {
    if (!inspectOpen) return null;
    const msgs = [
      ...session.messages.slice(-4).map((m) => ({ role: m.role, content: m.content })),
      ...(input.trim() ? [{ role: 'user' as const, content: input.trim() }] : []),
    ];
    return buildChatRequestSpec({
      config: config.adminToken ? { ...config, adminToken: '<admin-token>' } : config, // shown and copied as text
      model: session.model,
      protocol: session.protocol,
      messages: msgs.length > 0 ? msgs : [{ role: 'user', content: 'Hello gateway' }],
      sessionId: session.id,
      runId: 'run_preview',
      projectId: session.projectId,
      teamId: session.teamId,
      skills: session.skills,
      mcpServers: session.mcpServers,
      reasoningEffort: session.reasoningEffort,
      executionMode: session.executionMode,
      webSearch: getWebMode(session) !== 'off',
      deepResearch: getWebMode(session) === 'deep',
      cortexOff: session.cortexOff,
      redactSecrets: session.redactSecrets,
      maxContextChars: session.maxContextChars,
      temperature: session.temperature,
    });
  }, [inspectOpen, config, session, input]);

  return {
    sessionTokenStats,
    branchesByMessageId,
    handleRunLocalCanvasDemo,
    activeTeam,
    eventsByRunId,
    subagentsByRunId,
    activeRunEvents,
    sessionRunIds,
    handleRetryTurn,
    nowMs,
    activeRunApprovals,
    handleAnswerApproval,
    stickmanContextMode,
    requestPreview,
  };
}
