import React from 'react';
import { GitBranch, GripVertical } from 'lucide-react';
import { WorkspaceSession } from '../../types/gateway';
import { renderFileIcon } from '../../lib/files/fileIcons';
import {
  WorkspaceDndActiveData,
  WorkspaceDndOverData,
  describeActiveDropHint,
} from '../../lib/workspace/layout/workspaceDnd';
import { SESSION_MODE_META } from './PaneTabBar';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';

interface WorkspaceViewDragPreviewProps {
  activeDndItem: WorkspaceDndActiveData | null;
  overDndTarget: WorkspaceDndOverData | null;
  swapModifierActive: boolean;
  sessionsById: Map<string, WorkspaceSession>;
}

/** Contents of WorkspaceView's DragOverlay: the floating chip shown while dragging a tab or pane. */
export const WorkspaceViewDragPreview: React.FC<WorkspaceViewDragPreviewProps> = ({
  activeDndItem,
  overDndTarget,
  swapModifierActive,
  sessionsById,
}) => (
  <>
    {activeDndItem ? (() => {
      const actionHint = describeActiveDropHint(
        activeDndItem,
        overDndTarget,
        swapModifierActive
      );
      if (activeDndItem.kind === 'pane-handle') {
        const activeSess =
          activeDndItem.activeTab?.kind === 'session'
            ? sessionsById.get(activeDndItem.activeTab.sessionId)
            : undefined;
        const label =
          activeDndItem.activeTab?.kind === 'session'
            ? activeSess?.title || 'Chat'
            : activeDndItem.activeTab?.kind === 'file'
            ? activeDndItem.activeTab.filePath.split('/').pop() ||
              activeDndItem.activeTab.filePath
            : 'Pane';
        return (
          <div className="pointer-events-none h-8 px-2.5 rounded-[var(--radius-sm)] border border-[var(--accent)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xl inline-flex items-center gap-2 text-xs font-medium">
            <GripVertical className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span className={`truncate max-w-[180px] ${NAME_PRIVACY_CLASS}`}>
              {label}
            </span>
            {activeDndItem.tabCount > 1 && (
              <span className="text-[10px] font-mono text-[var(--text-muted)]">
                +{activeDndItem.tabCount - 1}
              </span>
            )}
            {actionHint && (
              <span className="ml-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-mono">
                {actionHint}
              </span>
            )}
          </div>
        );
      }

      const tab = activeDndItem.tab;
      const sess = tab.kind === 'session' ? sessionsById.get(tab.sessionId) : undefined;
      const modeMeta =
        sess && sess.mode
          ? SESSION_MODE_META[sess.mode] || SESSION_MODE_META.general
          : SESSION_MODE_META.general;
      const ModeIcon = modeMeta.icon;
      const label =
        tab.kind === 'session'
          ? sess?.title || 'Chat'
          : tab.filePath.split('/').pop() || tab.filePath;

      return (
        <div className="pointer-events-none h-7 px-2.5 rounded-[var(--radius-sm)] border border-[var(--accent)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xl inline-flex items-center gap-1.5 text-[11.5px] font-medium">
          {tab.kind === 'session' ? (
            sess?.parentSessionId ? (
              <GitBranch className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
            ) : (
              <ModeIcon
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: modeMeta.color }}
              />
            )
          ) : (
            renderFileIcon(tab.filePath, 'w-3.5 h-3.5 shrink-0')
          )}
          <span
            className={`truncate max-w-[180px] ${
              tab.kind === 'session' ? NAME_PRIVACY_CLASS : ''
            }`}
          >
            {label}
          </span>
          {actionHint && (
            <span className="ml-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-mono">
              {actionHint}
            </span>
          )}
        </div>
      );
    })() : null}
  </>
);
