import React, { useCallback } from 'react';
import { deleteWorkspaceSession, saveAssistantThread, streamChatCompletion } from '../../lib/gateway';
import {
  ASSISTANT_AGENT_MODEL,
  AssistantMessage,
  AssistantThread,
  AssistantToolStep,
  UiContext,
  buildAssistantMessages,
  deriveAssistantTitle,
  newAssistantThread,
} from '../../lib/workspace/assistantThread';
import {
  analyzeChatSentiment,
  detectChatGesture,
  reactionForSentiment,
  type EyaGesture,
  type EyaReaction,
  type EyaSentiment,
} from '../../lib/workspace/eyaReactions';
import { msgId } from '../../lib/assistant/assistantPanelUtils';
import type { GatewayConfig } from '../../types/gateway';

export interface UseAssistantPanelRunParams {
  config: GatewayConfig;
  isConnected: boolean;
  uiContext: UiContext;
  thread: AssistantThread;
  setThread: React.Dispatch<React.SetStateAction<AssistantThread>>;
  setThreads: React.Dispatch<React.SetStateAction<AssistantThread[]>>;
  setHistoryOpen: React.Dispatch<React.SetStateAction<boolean>>;
  input: string;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  busy: boolean;
  setBusy: React.Dispatch<React.SetStateAction<boolean>>;
  setActiveRunId: React.Dispatch<React.SetStateAction<string | null>>;
  setError: React.Dispatch<React.SetStateAction<string>>;
  setCopiedId: React.Dispatch<React.SetStateAction<string | null>>;
  setJustCompleted: React.Dispatch<React.SetStateAction<boolean>>;
  setJustAnsweredId: React.Dispatch<React.SetStateAction<string | null>>;
  setSubmitPulseNonce: React.Dispatch<React.SetStateAction<number>>;
  setSentiment: React.Dispatch<React.SetStateAction<EyaSentiment>>;
  abortRef: React.RefObject<AbortController | null>;
  happyTimerRef: React.RefObject<number | null>;
  answeredTimerRef: React.RefObject<number | null>;
  lastStreamGestureRef: React.RefObject<EyaGesture | null>;
  prevErrorStepCountRef: React.RefObject<number>;
  streamWincedRef: React.RefObject<boolean>;
  runIdRef: React.RefObject<string | null>;
  nearBottomRef: React.RefObject<boolean>;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  liveStepsRef: React.RefObject<AssistantToolStep[]>;
  triggerReaction: (kind: EyaReaction, nextSentiment?: EyaSentiment) => void;
  triggerGesture: (kind: EyaGesture, durationMs?: number) => void;
}

/** Send / retry / new-chat / delete / copy handlers for AssistantPanel (moved verbatim). */
export function useAssistantPanelRun({
  config,
  isConnected,
  uiContext,
  thread,
  setThread,
  setThreads,
  setHistoryOpen,
  input,
  setInput,
  busy,
  setBusy,
  setActiveRunId,
  setError,
  setCopiedId,
  setJustCompleted,
  setJustAnsweredId,
  setSubmitPulseNonce,
  setSentiment,
  abortRef,
  happyTimerRef,
  answeredTimerRef,
  lastStreamGestureRef,
  prevErrorStepCountRef,
  streamWincedRef,
  runIdRef,
  nearBottomRef,
  inputRef,
  liveStepsRef,
  triggerReaction,
  triggerGesture,
}: UseAssistantPanelRunParams) {
  const persist = useCallback(
    (saved: AssistantThread) => {
      setThreads((prev) => {
        const next = [saved, ...prev.filter((item) => item.id !== saved.id)];
        return next.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      });
      void saveAssistantThread(config, saved).catch(() => {});
    },
    [config]
  );

  const runPrompt = useCallback(
    async (rawText: string, baseThread: AssistantThread) => {
      const text = rawText.trim();
      if (!text || busy || !isConnected) return;

      setInput('');
      setError('');
      setHistoryOpen(false);
      setSubmitPulseNonce((n) => n + 1);
      nearBottomRef.current = true;

      // Immediately react to keyword gestures in the user's submitted prompt (e.g. "idea" -> lightbulb, "cool" -> sunglasses)
      const promptGesture = detectChatGesture(text);
      if (promptGesture) {
        triggerGesture(promptGesture);
      }

      const startedAt = Date.now();
      const user: AssistantMessage = {
        id: msgId(),
        role: 'user',
        content: text,
        createdAt: startedAt,
      };
      const reply: AssistantMessage = {
        id: msgId(),
        role: 'assistant',
        content: '',
        createdAt: startedAt,
      };

      const nextTitle =
        baseThread.messages.length === 0 || baseThread.title === 'Workspace Assistant'
          ? deriveAssistantTitle(text)
          : baseThread.title;

      const withUser: AssistantThread = {
        ...baseThread,
        title: nextTitle,
        messages: [...baseThread.messages, user],
        updatedAt: startedAt,
      };

      setThread({ ...withUser, messages: [...withUser.messages, reply] });

      const controller = new AbortController();
      const nextRunId = `assistant-run-${startedAt}`;
      abortRef.current = controller;
      runIdRef.current = nextRunId;
      streamWincedRef.current = false;
      lastStreamGestureRef.current = promptGesture;
      prevErrorStepCountRef.current = 0;
      setSentiment('neutral');
      setActiveRunId(nextRunId);
      setBusy(true);

      let content = '';
      let hadStreamError = false;
      try {
        await streamChatCompletion({
          config,
          model: ASSISTANT_AGENT_MODEL,
          messages: buildAssistantMessages(withUser, uiContext),
          sessionId: withUser.id,
          runId: nextRunId,
          // The agent's own skills/policy apply; no extra skill catalog in this panel.
          skills: ['none'],
          signal: controller.signal,
          onToken: (d) => {
            if (!d.content) return;
            content += d.content;
            // Trigger context-sensitive gesture accessories live as keywords stream in
            const streamGesture = detectChatGesture(content);
            if (streamGesture && streamGesture !== lastStreamGestureRef.current) {
              lastStreamGestureRef.current = streamGesture;
              triggerGesture(streamGesture);
            }
            // React early if an error/failure appears mid-stream
            if (!streamWincedRef.current && content.length >= 16) {
              const midSentiment = analyzeChatSentiment(content);
              if (midSentiment === 'error') {
                streamWincedRef.current = true;
                triggerReaction('wince', 'error');
              }
            }
            setThread((t) => ({
              ...t,
              messages: t.messages.map((m) => (m.id === reply.id ? { ...m, content } : m)),
            }));
          },
        });
      } catch (e) {
        if (!controller.signal.aborted) {
          hadStreamError = true;
          setError(e instanceof Error ? e.message : String(e));
          triggerReaction('wince', 'error');
        }
      } finally {
        const finishedAt = Date.now();
        const completedSteps: AssistantToolStep[] = liveStepsRef.current.map((s) =>
          s.status === 'running' ? { ...s, status: 'done' } : s
        );
        setBusy(false);
        setActiveRunId(null);
        abortRef.current = null;

        const final: AssistantThread = {
          ...withUser,
          messages: content
            ? [
                ...withUser.messages,
                {
                  ...reply,
                  content,
                  durationMs: finishedAt - startedAt,
                  ...(completedSteps.length > 0 ? { toolSteps: completedSteps } : {}),
                },
              ]
            : withUser.messages,
          updatedAt: finishedAt,
        };
        setThread(final);
        persist(final);

        if (content && !controller.signal.aborted && !hadStreamError) {
          const finalGesture = detectChatGesture(content);
          if (finalGesture) {
            triggerGesture(finalGesture, 4800);
          }

          const finalSentiment = analyzeChatSentiment(content);
          setSentiment(finalSentiment);
          const nextReaction = reactionForSentiment(finalSentiment);
          if (nextReaction) {
            triggerReaction(nextReaction, finalSentiment);
          }

          // Highlight the newly landed answer with a smooth completion reveal
          setJustAnsweredId(reply.id);
          if (answeredTimerRef.current !== null) window.clearTimeout(answeredTimerRef.current);
          answeredTimerRef.current = window.setTimeout(() => {
            setJustAnsweredId((cur) => (cur === reply.id ? null : cur));
          }, 2400);

          if (finalSentiment !== 'error') {
            setJustCompleted(true);
            if (happyTimerRef.current !== null) window.clearTimeout(happyTimerRef.current);
            happyTimerRef.current = window.setTimeout(() => setJustCompleted(false), 3200);
          }
        }
      }
    },
    [busy, config, isConnected, persist, triggerGesture, triggerReaction, uiContext]
  );

  const send = () => void runPrompt(input, thread);

  const retryLastTurn = () => {
    if (busy || !isConnected) return;
    const msgs = thread.messages;
    if (msgs.length === 0) return;

    // Find the last user prompt and rewind right before it
    let lastUserIdx = -1;
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx === -1) return;
    const promptText = msgs[lastUserIdx].content;
    const rewound: AssistantThread = {
      ...thread,
      messages: msgs.slice(0, lastUserIdx),
      updatedAt: Date.now(),
    };
    void runPrompt(promptText, rewound);
  };

  const newChat = () => {
    abortRef.current?.abort();
    setBusy(false);
    setActiveRunId(null);
    setThread(newAssistantThread());
    setError('');
    setHistoryOpen(false);
    inputRef.current?.focus();
  };

  const handleDeleteThread = (threadId: string) => {
    setThreads((prev) => prev.filter((item) => item.id !== threadId));
    if (thread.id === threadId) {
      setThread(newAssistantThread());
      setError('');
    }
    void deleteWorkspaceSession(config, threadId).catch(() => {});
  };

  const handleCopyMessage = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === id ? null : cur));
    }, 1500);
  };

  return { runPrompt, send, retryLastTurn, newChat, handleDeleteThread, handleCopyMessage };
}
