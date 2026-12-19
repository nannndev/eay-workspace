import React, { Suspense, lazy } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { GatewaySessionSummary, WorkspaceSession } from '../../../types/gateway';
import { AppearancePreferences } from '../../../types/theme';
import { ProjectWorkspaceFilesController } from '../../../hooks/files/useProjectWorkspaceFiles';

const SessionActivityHistoryPanel = lazy(() =>
  import('../activityHistory/SessionActivityHistoryPanel').then((m) => ({
    default: m.SessionActivityHistoryPanel,
  }))
);

interface ChatSessionPaneActivityHistoryProps {
  activityHistoryOpen: boolean;
  setActivityHistoryOpen: React.Dispatch<React.SetStateAction<boolean>>;
  activityExpanded: boolean;
  setActivityExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  appearance: AppearancePreferences;
  session: WorkspaceSession;
  allSessions: WorkspaceSession[];
  gatewaySessions: GatewaySessionSummary[];
  projectName?: string | null;
  workspaceFiles?: ProjectWorkspaceFilesController;
  onSelectSession?: (sessionId: string) => void;
  onOpenGatewaySession?: (summary: GatewaySessionSummary) => void;
}

/** Animated, lazily loaded session activity history panel above the chat area. */
export const ChatSessionPaneActivityHistory: React.FC<ChatSessionPaneActivityHistoryProps> = ({
  activityHistoryOpen,
  setActivityHistoryOpen,
  activityExpanded,
  setActivityExpanded,
  appearance,
  session,
  allSessions,
  gatewaySessions,
  projectName,
  workspaceFiles,
  onSelectSession,
  onOpenGatewaySession,
}) => (
  <AnimatePresence initial={false}>
    {activityHistoryOpen && (
      <motion.div
        key="workspace-activity-history"
        className={activityExpanded ? 'flex-1 min-h-0 flex flex-col' : undefined}
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{
          duration: appearance.motionPreset === 'reduced' ? 0.01 : 0.16,
          ease: [0.16, 1, 0.3, 1],
        }}
      >
        <Suspense fallback={null}>
          <SessionActivityHistoryPanel
            session={session}
            allSessions={allSessions}
            gatewaySessions={gatewaySessions}
            projectName={projectName || workspaceFiles?.displayTitle}
            onSelectSession={onSelectSession}
            onOpenGatewaySession={onOpenGatewaySession}
            expanded={activityExpanded}
            onToggleExpanded={() => setActivityExpanded((v) => !v)}
            onClose={() => {
              setActivityExpanded(false);
              setActivityHistoryOpen(false);
              try {
                localStorage.setItem('eay_workspace_activity_history_open_v1', '0');
              } catch {
                // Ignore storage restrictions
              }
            }}
          />
        </Suspense>
      </motion.div>
    )}
  </AnimatePresence>
);
