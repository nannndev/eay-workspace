import { useCallback, useRef, useState } from 'react';
import {
  CanvasArtifact,
  GatewayConfig,
  MessageAttachment,
  WorkspaceMessage,
  WorkspaceSession,
} from '../types/gateway';
import { cancelSubagent, streamChatCompletion } from '../lib/gatewayClient';
import { extractArtifactsFromMarkdown } from '../lib/workspaceStore';

type SessionUpdater = (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;

/**
 * Sends one chat turn to the gateway and streams the reply into the session: adds the user
 * message and an assistant placeholder, appends tokens/reasoning/usage as they arrive, then
 * records duration and the first code artifact. Stop aborts the stream and cancels any
 * delegated subagent tree spawned under the active runId.
 */
export function useChatStream(config: GatewayConfig, onUpdateSession: SessionUpdater) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeRunIdRef = useRef<string | null>(null);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    const runToCancel = activeRunIdRef.current;
    if (runToCancel) {
      cancelSubagent(config, runToCancel).catch(() => {});
    }
    setIsStreaming(false);
  }, [config]);

  /** `baseMessages` is the history to continue from (shorter than the session when scrubbed back). */
  const send = useCallback(
    async (
      session: WorkspaceSession,
      baseMessages: WorkspaceMessage[],
      promptText: string,
      attachments: MessageAttachment[]
    ) => {
      const userMsg: WorkspaceMessage = {
        id: `msg_${Date.now()}_u`,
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

      onUpdateSession((prev) => ({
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
        onUpdateSession((prev) => ({
          ...prev,
          messages: prev.messages.map((m) => (m.id === assistantId ? { ...m, ...patch } : m)),
        }));

      setIsStreaming(true);
      setActiveRunId(runId);
      activeRunIdRef.current = runId;
      const startedAt = performance.now();
      const elapsed = () => Math.round(performance.now() - startedAt);
      const controller = new AbortController();
      abortRef.current = controller;

      const messages = [...baseMessages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
        attachments: m.attachments,
      }));

      let content = '';
      let reasoning = '';
      let model = session.model;

      try {
        await streamChatCompletion({
          config,
          model: session.model,
          protocol: session.protocol,
          messages,
          sessionId: session.id,
          runId,
          projectId: session.projectId,
          teamId: session.teamId,
          skills: session.skills,
          mcpServers: session.mcpServers,
          reasoningEffort: session.reasoningEffort,
          redactSecrets: session.redactSecrets,
          maxContextChars: session.maxContextChars,
          temperature: session.temperature,
          signal: controller.signal,
          onToken: (t) => {
            if (t.content) content += t.content;
            if (t.reasoning) reasoning += t.reasoning;
            if (t.model) model = t.model;
            patchAssistant({ content, reasoning, model });
          },
          onUsage: (usage) => patchAssistant({ usage }),
        });

        const durationMs = elapsed();
        const extracted = extractArtifactsFromMarkdown(content);
        onUpdateSession((prev) => {
          const art: CanvasArtifact | null = extracted[0]
            ? { ...extracted[0], id: `art_${Math.random().toString(36).slice(2, 9)}`, updatedAt: Date.now() }
            : null;
          return {
            ...prev,
            artifacts: art ? [...prev.artifacts, art] : prev.artifacts,
            activeArtifactId: art ? art.id : prev.activeArtifactId,
            messages: prev.messages.map((m) => (m.id === assistantId ? { ...m, durationMs } : m)),
            updatedAt: Date.now(),
          };
        });
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          patchAssistant({ content: content || 'Generation stopped.', durationMs: elapsed() });
        } else {
          patchAssistant({
            error: err instanceof Error ? err.message : 'Request failed',
            durationMs: elapsed(),
          });
        }
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
        activeRunIdRef.current = null;
      }
    },
    [config, onUpdateSession]
  );

  return { isStreaming, activeRunId, send, stop };
}
