import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, ArrowDown, RotateCcw } from 'lucide-react';
import { answerApproval } from '../../lib/gateway';
import type { UiContext } from '../../lib/workspace/assistantThread';
import type { GatewayApproval, GatewayEvent } from '../../types/gateway';
import type { MotionPreset } from '../../types/theme';
import type { AssistantLiveState } from './Eya';
import { AssistantHistoryDrawer } from './AssistantHistoryDrawer';
import { AssistantApprovalCard } from './AssistantApprovalCard';
import { DEFAULT_WIDTH, MODE_LABELS } from '../../lib/assistant/assistantPanelUtils';
import { useAssistantPanelState } from '../../hooks/assistant/useAssistantPanelState';
import { AssistantPanelHeader } from './AssistantPanelHeader';
import { AssistantPanelEmptyState } from './AssistantPanelEmptyState';
import { AssistantPanelMessageList } from './AssistantPanelMessageList';
import { AssistantPanelComposer } from './AssistantPanelComposer';

export interface AssistantPanelProps {
  open: boolean;
  onClose: () => void;
  uiContext: UiContext;
  approvals: GatewayApproval[];
  onApprovalAnswered: () => void;
  onOpenSettings: () => void;
  liveEvents?: GatewayEvent[];
  isAscii?: boolean;
  motionPreset?: MotionPreset;
  /** Publishes live streaming/mood/activity state for external companions like sidebar Eya */
  onStateChange?: (state: AssistantLiveState) => void;
}

/** Global right-side drawer for the Workspace Assistant (`agent/eay-assistant`). */
export const AssistantPanel: React.FC<AssistantPanelProps> = ({
  open,
  onClose,
  uiContext,
  approvals,
  onApprovalAnswered,
  onOpenSettings,
  liveEvents: propLiveEvents,
  isAscii = false,
  motionPreset = 'smooth',
  onStateChange,
}) => {
  const {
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
  } = useAssistantPanelState({
    open,
    onClose,
    uiContext,
    approvals,
    propLiveEvents,
    motionPreset,
    onStateChange,
  });

  const subtitleParts: string[] = ['Copilot'];
  if (!isConnected) {
    subtitleParts.push('Offline');
  } else if (settings) {
    subtitleParts.push(MODE_LABELS[settings.mode] || settings.mode);
    if (settings.model) subtitleParts.push(settings.model);
  } else {
    subtitleParts.push('Connected');
  }

  const iconBtn =
    'p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer';

  const lastMessageId = thread.messages[thread.messages.length - 1]?.id;

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Mobile backdrop scrim */}
          <motion.div
            key="assistant-mobile-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/40 sm:hidden"
            aria-hidden="true"
          />

          <motion.aside
            key="assistant-drawer"
            aria-label="Workspace Assistant"
            initial={{ x: '100%', opacity: 0.5 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0.4 }}
            transition={{
              duration: reducedMotion ? 0.01 : 0.2,
              ease: [0.16, 1, 0.3, 1],
            }}
            style={{
              width: `min(100vw, ${panelWidth}px)`,
              willChange: 'transform, opacity',
            }}
            data-resizing={resizing ? 'true' : undefined}
            className="fixed right-0 top-0 bottom-0 z-50 flex flex-col bg-[var(--bg-surface)] border-l border-[var(--border-strong)] shadow-2xl"
          >
            {/* Desktop Left Resize Edge */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize assistant panel"
              title="Drag to resize (double-click to reset)"
              onPointerDown={handleStartResize}
              onDoubleClick={() => setPanelWidth(DEFAULT_WIDTH)}
              className="hidden sm:block absolute -left-1 top-0 bottom-0 w-2 z-40 cursor-col-resize group"
            >
              <div
                className={`mx-auto w-[2px] h-full transition-colors ${
                  resizing ? 'bg-[var(--accent)]' : 'bg-transparent group-hover:bg-[var(--accent)]/60'
                }`}
              />
            </div>

            <AssistantPanelHeader
              eyaMood={eyaMood}
              reaction={reaction}
              gesture={gesture}
              isAscii={isAscii}
              reducedMotion={reducedMotion}
              uiContext={uiContext}
              subtitleParts={subtitleParts}
              historyOpen={historyOpen}
              setHistoryOpen={setHistoryOpen}
              threads={threads}
              iconBtn={iconBtn}
              newChat={newChat}
              onOpenSettings={onOpenSettings}
              onClose={onClose}
              activeThemeLabel={activeThemeLabel}
            />

            {/* Thread History Overlay */}
            <AssistantHistoryDrawer
              open={historyOpen}
              threads={threads}
              activeThreadId={thread.id}
              reducedMotion={reducedMotion}
              onSelectThread={(selected) => {
                abortRef.current?.abort();
                setBusy(false);
                setActiveRunId(null);
                setThread(selected);
                setError('');
              }}
              onNewThread={newChat}
              onDeleteThread={handleDeleteThread}
              onClose={() => setHistoryOpen(false)}
            />

            {/* Scrollable Messages Viewport */}
            <div className="relative flex-1 min-h-0 flex flex-col">
              <div
                ref={scrollContainerRef}
                onScroll={handleScroll}
                className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4"
              >
                {thread.messages.length === 0 && (
                  <AssistantPanelEmptyState
                    eyaMood={eyaMood}
                    reaction={reaction}
                    gesture={gesture}
                    isAscii={isAscii}
                    reducedMotion={reducedMotion}
                    uiContext={uiContext}
                    templateTab={templateTab}
                    setTemplateTab={setTemplateTab}
                    visibleTemplates={visibleTemplates}
                    isConnected={isConnected}
                    busy={busy}
                    runPrompt={runPrompt}
                    thread={thread}
                  />
                )}

                <AssistantPanelMessageList
                  thread={thread}
                  lastMessageId={lastMessageId}
                  busy={busy}
                  justAnsweredId={justAnsweredId}
                  liveRunSteps={liveRunSteps}
                  reducedMotion={reducedMotion}
                  activeToolLabel={activeToolLabel}
                  handleCopyMessage={handleCopyMessage}
                  copiedId={copiedId}
                  isConnected={isConnected}
                  retryLastTurn={retryLastTurn}
                />

                <AnimatePresence initial={false}>
                  {pending.map((a) => (
                    <AssistantApprovalCard
                      key={a.id}
                      approval={a}
                      reducedMotion={reducedMotion}
                      onDecision={async (id, approve) => {
                        triggerReaction(approve ? 'nod' : 'wince', approve ? 'approval' : 'warning');
                        await answerApproval(config, id, approve).finally(onApprovalAnswered);
                      }}
                    />
                  ))}
                </AnimatePresence>

                {error && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-[var(--radius-sm)] border border-[var(--status-err)]/50 bg-[var(--bg-canvas)] flex items-start justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <AlertCircle className="w-3.5 h-3.5 text-[var(--status-err)] shrink-0 mt-0.5" />
                      <p className="text-xs text-[var(--status-err)] m-0 break-words leading-relaxed">
                        {error}
                      </p>
                    </div>
                    {isConnected && thread.messages.some((m) => m.role === 'user') && (
                      <button
                        type="button"
                        onClick={retryLastTurn}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>
                )}

                <div ref={endRef} />
              </div>

              {/* Floating Scroll-to-Latest Button */}
              <AnimatePresence>
                {showScrollBottom && (
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    transition={{ duration: reducedMotion ? 0.01 : 0.14 }}
                    onClick={scrollToLatest}
                    aria-label="Scroll to latest message"
                    className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-md hover:border-[var(--accent)] transition-colors cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3 text-[var(--accent)]" />
                    <span>Latest</span>
                  </motion.button>
                )}
              </AnimatePresence>
            </div>

            <AssistantPanelComposer
              isConnected={isConnected}
              onOpenSettings={onOpenSettings}
              submitPulseNonce={submitPulseNonce}
              reducedMotion={reducedMotion}
              send={send}
              inputRef={inputRef}
              input={input}
              setInput={setInput}
              busy={busy}
              abortRef={abortRef}
            />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
