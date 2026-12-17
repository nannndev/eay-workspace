import { useCallback, useRef, useState } from 'react';
import {
  CanvasArtifact,
  GatewayConfig,
  MessageAttachment,
  ReasoningEffort,
  WorkspaceMessage,
  WorkspaceSession,
} from '../../types/gateway';
import {
  cancelSubagent,
  createProjectCheckpoint,
  streamChatCompletion,
} from '../../lib/gateway';
import { extractArtifactsFromMarkdown } from '../../lib/workspace/workspaceStore';
import { getWebMode } from '../../lib/workspace/webMode';
import { getWorkspaceModeGuidance } from '../../lib/workspace/modeGuidance';

type SessionUpdater = (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
type SessionByIdUpdater = (
  sessionId: string,
  updater: (prev: WorkspaceSession) => WorkspaceSession
) => void;

interface ActiveStreamEntry {
  runId: string;
  controller: AbortController;
}

/**
 * Manages concurrent per-session chat streams against the gateway: each session gets its own
 * AbortController, active runId, and targeted state updates so switching to another session
 * lets you chat in parallel while the previous session continues streaming cleanly in the background.
 */
export function useChatStream(
  config: GatewayConfig,
  onUpdateSession: SessionUpdater,
  onUpdateSessionById?: SessionByIdUpdater
) {
  const [activeRunsBySession, setActiveRunsBySession] = useState<Record<string, string>>({});
  const streamsRef = useRef<Map<string, ActiveStreamEntry>>(new Map());

  const stop = useCallback(
    (sessionId?: string) => {
      const targetIds = sessionId ? [sessionId] : Array.from(streamsRef.current.keys());
      for (const sid of targetIds) {
        const entry = streamsRef.current.get(sid);
        if (!entry) continue;
        entry.controller.abort();
        streamsRef.current.delete(sid);
        if (entry.runId) {
          cancelSubagent(config, entry.runId).catch(() => { });
        }
      }
      setActiveRunsBySession((prev) => {
        const next = { ...prev };
        for (const sid of targetIds) {
          delete next[sid];
        }
        return next;
      });
    },
    [config]
  );

  const isSessionStreaming = useCallback(
    (sessionId: string) => Boolean(activeRunsBySession[sessionId]),
    [activeRunsBySession]
  );

  const getActiveRunId = useCallback(
    (sessionId: string) => activeRunsBySession[sessionId] || null,
    [activeRunsBySession]
  );

  /** `baseMessages` is the history to continue from (shorter than the session when scrubbed back). */
  const send = useCallback(
    async (
      session: WorkspaceSession,
      baseMessages: WorkspaceMessage[],
      promptText: string,
      attachments: MessageAttachment[],
      options?: { reasoningEffort?: ReasoningEffort }
    ) => {
      const targetSessionId = session.id;
      const updateTarget = (updater: (prev: WorkspaceSession) => WorkspaceSession) => {
        if (onUpdateSessionById) {
          onUpdateSessionById(targetSessionId, updater);
        } else {
          onUpdateSession(updater);
        }
      };

      // Abort any stale stream on this exact session before starting a new one
      const existing = streamsRef.current.get(targetSessionId);
      if (existing) {
        existing.controller.abort();
        streamsRef.current.delete(targetSessionId);
      }

      const userMsgId = `msg_${Date.now()}_u`;
      const userMsg: WorkspaceMessage = {
        id: userMsgId,
        role: 'user',
        content: promptText,
        attachments: attachments.length > 0 ? [...attachments] : undefined,
        createdAt: Date.now(),
      };
      const runId = `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const assistantId = `msg_${Date.now()}_a`;
      const title =
        baseMessages.length === 0 && promptText
          ? promptText.slice(0, 44) + (promptText.length > 44 ? '...' : '')
          : session.title;

      // Commit the user message, assistant placeholder, and active run state synchronously
      // before any async work (like project checkpoint creation) so new sessions transition
      // immediately and sent messages never appear stuck or delayed.
      updateTarget((prev) => ({
        ...prev,
        title,
        messages: [
          ...baseMessages,
          userMsg,
          {
            id: assistantId,
            role: 'assistant',
            content: '',
            reasoning: '',
            model: session.model,
            runId,
            createdAt: Date.now(),
          },
        ],
        updatedAt: Date.now(),
      }));

      const patchAssistant = (patch: Partial<WorkspaceMessage>) =>
        updateTarget((prev) => ({
          ...prev,
          messages: prev.messages.map((m) => (m.id === assistantId ? { ...m, ...patch } : m)),
        }));

      const startedAt = performance.now();
      const elapsed = () => Math.round(performance.now() - startedAt);
      const controller = new AbortController();
      streamsRef.current.set(targetSessionId, { runId, controller });
      setActiveRunsBySession((prev) => ({ ...prev, [targetSessionId]: runId }));

      const baseFormattedMessages = [...baseMessages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
        attachments: m.attachments,
      }));
      const modeGuidance = getWorkspaceModeGuidance(session.mode);
      const hasSystemMsg = baseFormattedMessages.some((m) => m.role === 'system');
      const messages =
        modeGuidance && !hasSystemMsg
          ? [{ role: 'system' as const, content: modeGuidance }, ...baseFormattedMessages]
          : baseFormattedMessages;

      let content = '';
      let reasoning = '';
      let model = session.model;
      let hasFlushedFirstToken = false;
      let pendingTokenFlush = false;
      let flushRafId: number | null = null;
      let flushTimerId: number | null = null;

      const clearPendingFlushTimers = () => {
        if (flushRafId !== null && typeof window !== 'undefined') {
          window.cancelAnimationFrame(flushRafId);
          flushRafId = null;
        }
        if (flushTimerId !== null && typeof window !== 'undefined') {
          window.clearTimeout(flushTimerId);
          flushTimerId = null;
        }
      };

      const flushPendingTokens = () => {
        clearPendingFlushTimers();
        if (!pendingTokenFlush) return;
        pendingTokenFlush = false;
        patchAssistant({ content, reasoning, model });
      };

      const scheduleTokenFlush = () => {
        pendingTokenFlush = true;
        // Commit the very first token immediately for zero-latency TTFT
        if (!hasFlushedFirstToken) {
          hasFlushedFirstToken = true;
          flushPendingTokens();
          return;
        }
        if (flushRafId !== null || flushTimerId !== null) return;
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          flushRafId = window.requestAnimationFrame(() => {
            flushRafId = null;
            flushPendingTokens();
          });
          // Fallback if tab is backgrounded and rAF is throttled
          flushTimerId = window.setTimeout(() => {
            flushTimerId = null;
            flushPendingTokens();
          }, 48);
        } else {
          flushPendingTokens();
        }
      };

      try {
        if (session.projectId) {
          const checkpoint = await createProjectCheckpoint(config, session.projectId, {
            label: (promptText || 'Attachment turn').slice(0, 64),
            session_id: targetSessionId,
            message_id: userMsgId,
          }).catch(() => null);

          if (controller.signal.aborted) {
            const abortErr = new Error('Generation stopped.');
            abortErr.name = 'AbortError';
            throw abortErr;
          }

          if (checkpoint?.id) {
            updateTarget((prev) => ({
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === userMsgId ? { ...m, checkpointId: checkpoint.id } : m
              ),
            }));
          }
        }

        await streamChatCompletion({
          config,
          model: session.model,
          protocol: session.protocol,
          messages,
          sessionId: targetSessionId,
          runId,
          projectId: session.projectId,
          teamId: session.teamId,
          skills: session.skills,
          mcpServers: session.mcpServers,
          reasoningEffort: options?.reasoningEffort ?? session.reasoningEffort,
          executionMode: session.executionMode,
          webSearch: getWebMode(session) !== 'off',
          deepResearch: getWebMode(session) === 'deep',
          cortexOff: session.cortexOff,
          redactSecrets: session.redactSecrets,
          maxContextChars: session.maxContextChars,
          temperature: session.temperature,
          signal: controller.signal,
          onToken: (t) => {
            if (t.content) content += t.content;
            if (t.reasoning) reasoning += t.reasoning;
            if (t.model) model = t.model;
            scheduleTokenFlush();
          },
          onUsage: (usage) => {
            flushPendingTokens();
            patchAssistant({ usage });
          },
        });

        flushPendingTokens();
        const durationMs = elapsed();
        const extracted = extractArtifactsFromMarkdown(content);
        updateTarget((prev) => {
          const extractedFirst = extracted[0] || null;
          let nextArtifacts = prev.artifacts;
          let nextActiveArtifactId = prev.activeArtifactId;

          if (extractedFirst) {
            const matchingExisting = prev.artifacts.find(
              (a) => a.title.toLowerCase() === extractedFirst.title.toLowerCase()
            );
            if (matchingExisting) {
              nextArtifacts = prev.artifacts.map((a) =>
                a.id === matchingExisting.id
                  ? {
                      ...a,
                      content: extractedFirst.content,
                      language: extractedFirst.language,
                      kind: extractedFirst.kind,
                      updatedAt: Date.now(),
                    }
                  : a
              );
              nextActiveArtifactId = matchingExisting.id;
            } else {
              const art: CanvasArtifact = {
                ...extractedFirst,
                id: `art_${Math.random().toString(36).slice(2, 9)}`,
                updatedAt: Date.now(),
              };
              nextArtifacts = [...prev.artifacts, art];
              nextActiveArtifactId = art.id;
            }
          }

          return {
            ...prev,
            artifacts: nextArtifacts,
            activeArtifactId: nextActiveArtifactId,
            messages: prev.messages.map((m) =>
              m.id === assistantId ? { ...m, content, reasoning, model, durationMs } : m
            ),
            updatedAt: Date.now(),
          };
        });
      } catch (err) {
        clearPendingFlushTimers();
        pendingTokenFlush = false;
        if ((err as Error)?.name === 'AbortError') {
          patchAssistant({
            content: content || 'Generation stopped.',
            reasoning,
            model,
            durationMs: elapsed(),
          });
        } else {
          patchAssistant({
            content,
            reasoning,
            model,
            error: err instanceof Error ? err.message : 'Request failed',
            durationMs: elapsed(),
          });
        }
      } finally {
        clearPendingFlushTimers();
        if (streamsRef.current.get(targetSessionId)?.runId === runId) {
          streamsRef.current.delete(targetSessionId);
          setActiveRunsBySession((prev) => {
            if (prev[targetSessionId] !== runId) return prev;
            const next = { ...prev };
            delete next[targetSessionId];
            return next;
          });
        }
      }
    },
    [config, onUpdateSession, onUpdateSessionById]
  );

  return {
    activeRunsBySession,
    isSessionStreaming,
    getActiveRunId,
    send,
    stop,
  };
}

export type ChatStreamController = ReturnType<typeof useChatStream>;
