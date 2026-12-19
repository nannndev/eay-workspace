import React, { Suspense, lazy } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CanvasArtifact, WorkspaceSession } from '../../types/gateway';
import { useResizablePanel } from '../../hooks/ui/useResizablePanel';
import { ResizeHandle } from '../ui/ResizeHandle';

const CanvasPanel = lazy(() =>
  import('./canvas/CanvasPanel').then((m) => ({ default: m.CanvasPanel }))
);

interface WorkspaceViewCanvasDockProps {
  showCanvas: boolean;
  onToggleCanvas: (open: boolean) => void;
  canvasResize: ReturnType<typeof useResizablePanel>;
  focusedSession: WorkspaceSession;
  pendingLiveUrl: { id: number; url: string } | null;
  setPendingLiveUrl: React.Dispatch<React.SetStateAction<{ id: number; url: string } | null>>;
  handleUpdateSessionForId: (
    sessionId: string,
    updater: (prev: WorkspaceSession) => WorkspaceSession
  ) => void;
  handleOpenArtifact: (art: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  handleSendArtifactToPrompt: (artifact: CanvasArtifact) => void;
  focusChatTabForPrompt: () => void;
  setLocalPendingPrompt: React.Dispatch<
    React.SetStateAction<{ id: number; prompt: string } | null>
  >;
}

/** Resizable, animated AI Canvas scratchpad docked to the right of the workspace. */
export const WorkspaceViewCanvasDock: React.FC<WorkspaceViewCanvasDockProps> = ({
  showCanvas,
  onToggleCanvas,
  canvasResize,
  focusedSession,
  pendingLiveUrl,
  setPendingLiveUrl,
  handleUpdateSessionForId,
  handleOpenArtifact,
  handleSendArtifactToPrompt,
  focusChatTabForPrompt,
  setLocalPendingPrompt,
}) => (
  <>
    {/* Optional Docked AI Canvas Scratchpad */}
    {showCanvas && (
      <div className="hidden lg:flex">
        <ResizeHandle
          orientation="vertical"
          isDragging={canvasResize.isDragging}
          {...canvasResize.handleProps}
          label="Resize canvas panel (double-click to reset)"
        />
      </div>
    )}
    <AnimatePresence initial={false}>
      {showCanvas ? (
        <motion.div
          key="workspace-canvas-panel"
          initial={{ opacity: 0, x: 32 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 28 }}
          transition={
            canvasResize.isDragging
              ? { duration: 0 }
              : { type: 'spring', stiffness: 360, damping: 32 }
          }
          style={{ width: canvasResize.size }}
          className="fixed inset-0 z-30 lg:static lg:z-auto lg:shrink-0 flex flex-col bg-[var(--bg-surface)] max-w-full"
        >
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
                Loading Canvas…
              </div>
            }
          >
            <CanvasPanel
              mode={focusedSession.mode}
              artifacts={focusedSession.artifacts}
              activeArtifactId={focusedSession.activeArtifactId}
              pendingLiveUrl={pendingLiveUrl}
              onConsumePendingLiveUrl={() => setPendingLiveUrl(null)}
              onSelectArtifact={(id) =>
                handleUpdateSessionForId(focusedSession.id, (prev) => ({
                  ...prev,
                  activeArtifactId: id,
                }))
              }
              onCreateArtifact={handleOpenArtifact}
              onUpdateArtifact={(id, patch) =>
                handleUpdateSessionForId(focusedSession.id, (prev) => ({
                  ...prev,
                  artifacts: prev.artifacts.map((a) =>
                    a.id === id ? { ...a, ...patch, updatedAt: Date.now() } : a
                  ),
                }))
              }
              onDeleteArtifact={(id) =>
                handleUpdateSessionForId(focusedSession.id, (prev) => {
                  const next = prev.artifacts.filter((a) => a.id !== id);
                  return {
                    ...prev,
                    artifacts: next,
                    activeArtifactId:
                      prev.activeArtifactId === id
                        ? next[0]?.id || null
                        : prev.activeArtifactId,
                  };
                })
              }
              onSendArtifactToPrompt={handleSendArtifactToPrompt}
              onSendPromptToChat={(prompt) => {
                focusChatTabForPrompt();
                setLocalPendingPrompt({ id: Date.now(), prompt });
              }}
              onClose={() => onToggleCanvas(false)}
            />
          </Suspense>
        </motion.div>
      ) : null}
    </AnimatePresence>
  </>
);
