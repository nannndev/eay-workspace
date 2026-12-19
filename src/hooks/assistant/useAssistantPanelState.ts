import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGateway } from '../gateway/useGatewayConnection';
import { useAssistantSettings } from '../gateway/gatewayQueries';
import { listAssistantThreads } from '../../lib/gateway';
import {
  AssistantThread,
  AssistantToolStep,
  UiContext,
  buildAssistantExplorePrompts,
  buildAssistantQuickPrompts,
  extractAssistantRunSteps,
  newAssistantThread,
  sortAssistantThreads,
} from '../../lib/workspace/assistantThread';
import type { GatewayApproval, GatewayEvent } from '../../types/gateway';
import type { EyaMood } from '../../lib/assistant/eyaCharacterData';
import type { AssistantLiveState } from '../../components/assistant/Eya';
import type { EyaGesture, EyaReaction, EyaSentiment } from '../../lib/workspace/eyaReactions';
import { MAX_WIDTH, MIN_WIDTH, WIDTH_STORAGE_KEY, loadSavedWidth } from '../../lib/assistant/assistantPanelUtils';
import { useAssistantPanelRun } from './useAssistantPanelRun';

export interface UseAssistantPanelStateParams {
  open: boolean;
  onClose: () => void;
  uiContext: UiContext;
  approvals: GatewayApproval[];
  propLiveEvents: GatewayEvent[] | undefined;
  motionPreset: string;
  onStateChange: ((state: AssistantLiveState) => void) | undefined;
}

/** All state, refs, effects and handlers of AssistantPanel, in their original order (moved verbatim). */
export function useAssistantPanelState({
  open,
  onClose,
  uiContext,
  approvals,
  propLiveEvents,
  motionPreset,
  onStateChange,
}: UseAssistantPanelStateParams) {
  const gw = useGateway();
  const { config, isConnected } = gw;
  const liveEvents = propLiveEvents ?? gw.liveEvents;
  const { data: settings } = useAssistantSettings();

  const [threads, setThreads] = useState<AssistantThread[]>([]);
  const [thread, setThread] = useState<AssistantThread>(() => newAssistantThread());
  const [historyOpen, setHistoryOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [justCompleted, setJustCompleted] = useState(false);
  const [justAnsweredId, setJustAnsweredId] = useState<string | null>(null);
  const [submitPulseNonce, setSubmitPulseNonce] = useState(0);
  const [templateTab, setTemplateTab] = useState<'suggested' | 'explore'>('suggested');
  const [sentiment, setSentiment] = useState<EyaSentiment>('neutral');
  const [reaction, setReaction] = useState<{ kind: EyaReaction; nonce: number } | null>(null);
  const [gesture, setGesture] = useState<{ kind: EyaGesture; nonce: number } | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [panelWidth, setPanelWidth] = useState<number>(loadSavedWidth);
  const [resizing, setResizing] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const happyTimerRef = useRef<number | null>(null);
  const answeredTimerRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const gestureTimerRef = useRef<number | null>(null);
  const lastStreamGestureRef = useRef<EyaGesture | null>(null);
  const prevErrorStepCountRef = useRef(0);
  const streamWincedRef = useRef(false);
  const runIdRef = useRef<string | null>(null);
  const loadedRef = useRef(false);
  const nearBottomRef = useRef(true);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const liveStepsRef = useRef<AssistantToolStep[]>([]);

  const reducedMotion = motionPreset === 'reduced';

  // Load saved threads from gateway on first open
  useEffect(() => {
    if (!open || !isConnected || loadedRef.current) return;
    loadedRef.current = true;
    listAssistantThreads(config)
      .then((all) => {
        const sorted = sortAssistantThreads(all);
        setThreads(sorted);
        if (sorted[0]) setThread(sorted[0]);
      })
      .catch(() => {});
  }, [open, isConnected, config]);

  // Focus composer when opened
  useEffect(() => {
    if (open && !historyOpen) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [open, historyOpen]);

  // Close history overlay or drawer on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      if (historyOpen) {
        setHistoryOpen(false);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, historyOpen, onClose]);

  useEffect(() => {
    return () => {
      if (happyTimerRef.current !== null) window.clearTimeout(happyTimerRef.current);
    };
  }, []);

  // Auto-resize composer textarea up to 140px
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [input, open]);

  const triggerReaction = useCallback((kind: EyaReaction, nextSentiment?: EyaSentiment) => {
    if (nextSentiment) setSentiment(nextSentiment);
    setReaction((prev) => ({ kind, nonce: (prev?.nonce ?? 0) + 1 }));
    if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = window.setTimeout(() => {
      setReaction(null);
    }, 1600);
  }, []);

  const triggerGesture = useCallback((kind: EyaGesture, durationMs = 4600) => {
    setGesture((prev) => ({ kind, nonce: (prev?.nonce ?? 0) + 1 }));
    if (gestureTimerRef.current !== null) window.clearTimeout(gestureTimerRef.current);
    gestureTimerRef.current = window.setTimeout(() => {
      setGesture(null);
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (happyTimerRef.current !== null) window.clearTimeout(happyTimerRef.current);
      if (answeredTimerRef.current !== null) window.clearTimeout(answeredTimerRef.current);
      if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
      if (gestureTimerRef.current !== null) window.clearTimeout(gestureTimerRef.current);
    };
  }, []);

  // Extract live tool/UI-action steps for the current streaming run
  const liveRunSteps = useMemo(
    () => (busy ? extractAssistantRunSteps(liveEvents, activeRunId) : []),
    [busy, liveEvents, activeRunId]
  );
  liveStepsRef.current = liveRunSteps;

  // Wince immediately when a tool step in the live assistant run fails
  useEffect(() => {
    const errorCount = liveRunSteps.filter((s) => s.status === 'error').length;
    if (errorCount > prevErrorStepCountRef.current) {
      triggerReaction('wince', 'error');
    }
    prevErrorStepCountRef.current = errorCount;
  }, [liveRunSteps, triggerReaction]);

  // Smart auto-scroll when near bottom
  const lastMsgContentLen = thread.messages[thread.messages.length - 1]?.content.length ?? 0;
  useEffect(() => {
    if (nearBottomRef.current) {
      endRef.current?.scrollIntoView?.({ block: 'end' });
    }
  }, [thread.messages.length, lastMsgContentLen, busy, liveRunSteps.length]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNear = distFromBottom < 72;
    nearBottomRef.current = isNear;
    setShowScrollBottom(!isNear && thread.messages.length > 0);
  };

  const scrollToLatest = () => {
    nearBottomRef.current = true;
    setShowScrollBottom(false);
    endRef.current?.scrollIntoView?.({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'end' });
  };

  // Drag left border to resize drawer width on desktop
  const handleStartResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setResizing(true);
    const startX = e.clientX;
    const startWidth = panelWidth;

    const onMove = (ev: PointerEvent) => {
      const next = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startWidth + (startX - ev.clientX)));
      setPanelWidth(next);
    };
    const onUp = () => {
      setResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      try {
        localStorage.setItem(WIDTH_STORAGE_KEY, String(Math.round(panelWidth)));
      } catch {
        // ignore storage errors
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Persist width after resize settles
  useEffect(() => {
    if (resizing) return;
    try {
      localStorage.setItem(WIDTH_STORAGE_KEY, String(Math.round(panelWidth)));
    } catch {
      // ignore storage errors
    }
  }, [panelWidth, resizing]);

  const { runPrompt, send, retryLastTurn, newChat, handleDeleteThread, handleCopyMessage } = useAssistantPanelRun({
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
  });

  // Approvals for this panel's current run (the assistant asks before changes).
  const pending = approvals.filter(
    (a) => a.agent === 'eay-assistant' || (runIdRef.current && a.run_id === runIdRef.current)
  );

  const quickPrompts = useMemo(() => buildAssistantQuickPrompts(uiContext), [uiContext]);
  const explorePrompts = useMemo(() => buildAssistantExplorePrompts(uiContext), [uiContext]);
  const visibleTemplates = templateTab === 'suggested' ? quickPrompts : explorePrompts;

  const activeThemeLabel = useMemo(
    () => uiContext.themes.find((t) => t.id === uiContext.theme)?.name || uiContext.theme,
    [uiContext.themes, uiContext.theme]
  );

  const eyaMood: EyaMood = !isConnected
    ? 'offline'
    : error
    ? 'error'
    : pending.length > 0
    ? 'approval'
    : busy
    ? 'thinking'
    : justCompleted
    ? 'happy'
    : input.trim().length > 0
    ? 'listening'
    : 'idle';

  const activeToolLabel = useMemo(() => {
    const running = [...liveRunSteps].reverse().find((s) => s.status === 'running');
    return running?.label;
  }, [liveRunSteps]);

  const isListening = input.trim().length > 0;
  const pendingCount = pending.length;

  useEffect(() => {
    onStateChange?.({
      mood: eyaMood,
      streaming: busy,
      listening: isListening,
      justCompleted,
      pendingApprovalsCount: pendingCount,
      error,
      activeToolLabel,
      sentiment,
      reaction: reaction?.kind ?? null,
      reactionNonce: reaction?.nonce ?? 0,
      gesture: gesture?.kind ?? null,
      gestureNonce: gesture?.nonce ?? 0,
      lastActivityAt: Date.now(),
    });
  }, [
    onStateChange,
    eyaMood,
    busy,
    isListening,
    justCompleted,
    pendingCount,
    error,
    activeToolLabel,
    sentiment,
    reaction,
    gesture,
  ]);

  return {
    config,
    isConnected,
    settings,
    threads,
    thread,
    setThread,
    historyOpen,
    setHistoryOpen,
    input,
    setInput,
    busy,
    setBusy,
    setActiveRunId,
    error,
    setError,
    copiedId,
    justAnsweredId,
    submitPulseNonce,
    templateTab,
    setTemplateTab,
    reaction,
    gesture,
    showScrollBottom,
    panelWidth,
    setPanelWidth,
    resizing,
    abortRef,
    scrollContainerRef,
    endRef,
    inputRef,
    reducedMotion,
    triggerReaction,
    liveRunSteps,
    handleScroll,
    scrollToLatest,
    handleStartResize,
    runPrompt,
    send,
    retryLastTurn,
    newChat,
    handleDeleteThread,
    handleCopyMessage,
    pending,
    visibleTemplates,
    activeThemeLabel,
    eyaMood,
    activeToolLabel,
  };
}
