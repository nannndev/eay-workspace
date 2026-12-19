import React, { useCallback, useRef, useState } from 'react';
import {
  CanvasArtifact,
  MessageAttachment,
  WorkspaceMessage,
  WorkspaceSession,
} from '../../types/gateway';
import {
  AppearancePreferences,
  DEFAULT_WHIP_SETTINGS,
  StickmanWhipSettings,
} from '../../types/theme';
import {
  BusySendMode,
  loadBusySendMode,
  loadSessionDraft,
  saveBusySendMode,
  saveSessionDraft,
} from '../../lib/workspace/workspaceStore';

/** Per-pane UI state for ChatSessionPane: draft input, queue, scrubber, undo buffer, panels and whip prefs. */
export function useChatSessionPaneState({
  session,
  appearance,
  onUpdateAppearance,
}: {
  session: WorkspaceSession;
  appearance: AppearancePreferences;
  onUpdateAppearance?: (patch: Partial<AppearancePreferences>) => void;
}) {
  const [input, setInputState] = useState<string>(() => loadSessionDraft(session.id));
  const [broadcastOn, setBroadcastOn] = useState(false);
  const [busySendMode, setBusySendMode] = useState<BusySendMode>(() => loadBusySendMode());
  const [queuedBySession, setQueuedBySession] = useState<
    Record<string, Array<{ id: string; text: string; attachments: MessageAttachment[] }>>
  >({});
  const sessionIdRef = useRef(session.id);
  sessionIdRef.current = session.id;

  const toggleBusySendMode = React.useCallback(() => {
    setBusySendMode((prev) => {
      const next: BusySendMode = prev === 'queue' ? 'interrupt' : 'queue';
      saveBusySendMode(next);
      return next;
    });
  }, []);

  const currentQueue = queuedBySession[session.id] || [];

  const setInput = React.useCallback((next: string | ((prev: string) => string)) => {
    setInputState((prev) => {
      const value = typeof next === 'function' ? next(prev) : next;
      saveSessionDraft(sessionIdRef.current, value);
      return value;
    });
  }, []);
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [activityHistoryOpen, setActivityHistoryOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('eay_workspace_activity_history_open_v1') === '1';
    } catch {
      return false;
    }
  });
  const [activityExpanded, setActivityExpanded] = useState(false);
  const [mediaStudio, setMediaStudio] = useState<{
    open: boolean;
    tab: 'images' | 'tts' | 'transcribe' | 'protocols';
    text: string;
  }>({ open: false, tab: 'images', text: '' });
  const [copiedOriginCmd, setCopiedOriginCmd] = useState(false);
  const [scrubCount, setScrubCount] = useState<number | null>(null);
  const [hasDockedQuestion, setHasDockedQuestion] = useState(false);
  const [showComposerOverride, setShowComposerOverride] = useState(false);
  const [pendingResearchClarify, setPendingResearchClarify] = useState<{
    prompt: string;
    attachments: MessageAttachment[];
  } | null>(null);
  const [undoBuffer, setUndoBuffer] = useState<{
    sessionId: string;
    messages: WorkspaceMessage[];
    artifacts: CanvasArtifact[];
    activeArtifactId: string | null;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const toggleActivityHistory = () => {
    setActivityHistoryOpen((prev) => {
      const next = !prev;
      if (!next) setActivityExpanded(false);
      try {
        localStorage.setItem('eay_workspace_activity_history_open_v1', next ? '1' : '0');
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const [localStickmanWhipOn, setLocalStickmanWhipOn] = useState<boolean>(
    () => appearance.stickmanWhipOn ?? false
  );
  const [localStickmanWhipSettings, setLocalStickmanWhipSettings] = useState<StickmanWhipSettings>(
    () => appearance.stickmanWhipSettings ?? DEFAULT_WHIP_SETTINGS
  );
  const stickmanWhipOn = onUpdateAppearance
    ? appearance.stickmanWhipOn ?? false
    : localStickmanWhipOn;
  const stickmanWhipSettings = onUpdateAppearance
    ? appearance.stickmanWhipSettings ?? DEFAULT_WHIP_SETTINGS
    : localStickmanWhipSettings;

  const toggleStickmanWhip = useCallback(() => {
    const next = !stickmanWhipOn;
    if (onUpdateAppearance) {
      onUpdateAppearance({ stickmanWhipOn: next });
    } else {
      setLocalStickmanWhipOn(next);
    }
  }, [onUpdateAppearance, stickmanWhipOn]);

  const disableStickmanWhip = useCallback(() => {
    if (onUpdateAppearance) {
      onUpdateAppearance({ stickmanWhipOn: false });
    } else {
      setLocalStickmanWhipOn(false);
    }
  }, [onUpdateAppearance]);

  const updateStickmanWhipSettings = useCallback(
    (patch: Partial<StickmanWhipSettings>) => {
      const next: StickmanWhipSettings = {
        ...DEFAULT_WHIP_SETTINGS,
        ...stickmanWhipSettings,
        ...patch,
      };
      if (onUpdateAppearance) {
        onUpdateAppearance({ stickmanWhipSettings: next });
      } else {
        setLocalStickmanWhipSettings(next);
      }
    },
    [onUpdateAppearance, stickmanWhipSettings]
  );

  return {
    input,
    setInputState,
    setInput,
    broadcastOn,
    setBroadcastOn,
    busySendMode,
    toggleBusySendMode,
    currentQueue,
    setQueuedBySession,
    attachments,
    setAttachments,
    inspectOpen,
    setInspectOpen,
    activityHistoryOpen,
    setActivityHistoryOpen,
    activityExpanded,
    setActivityExpanded,
    mediaStudio,
    setMediaStudio,
    copiedOriginCmd,
    setCopiedOriginCmd,
    scrubCount,
    setScrubCount,
    hasDockedQuestion,
    setHasDockedQuestion,
    showComposerOverride,
    setShowComposerOverride,
    pendingResearchClarify,
    setPendingResearchClarify,
    undoBuffer,
    setUndoBuffer,
    messagesEndRef,
    textareaRef,
    toggleActivityHistory,
    stickmanWhipOn,
    stickmanWhipSettings,
    toggleStickmanWhip,
    disableStickmanWhip,
    updateStickmanWhipSettings,
  };
}
