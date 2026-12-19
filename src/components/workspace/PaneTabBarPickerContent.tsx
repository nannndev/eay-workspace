import { GitBranch, Plus } from 'lucide-react';
import { WorkspaceSession } from '../../types/gateway';
import { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import { renderFileIcon } from '../../lib/files/fileIcons';
import { WorkspaceLeafPane } from '../../lib/workspace/layout/workspaceLayout';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';
import { SESSION_MODE_META } from '../../lib/workspace/layout/paneTabBarSessionModeMeta';
import type { PaneTabBarProps } from './PaneTabBar';

export interface PaneTabBarPickerContentParams {
  pane: WorkspaceLeafPane;
  projectSessions: WorkspaceSession[];
  openTabIds: Set<string>;
  openWorkspaceFiles: ProjectWorkspaceFilesController['openFiles'];
  onNewChatInPane?: PaneTabBarProps['onNewChatInPane'];
  onOpenExistingSessionInPane: PaneTabBarProps['onOpenExistingSessionInPane'];
  onOpenFileInPane?: PaneTabBarProps['onOpenFileInPane'];
}

// Plain render function (not a component) so the popover subtree stays identical to the inline original.
export const renderPaneTabBarPickerContent = (
  {
    pane,
    projectSessions,
    openTabIds,
    openWorkspaceFiles,
    onNewChatInPane,
    onOpenExistingSessionInPane,
    onOpenFileInPane,
  }: PaneTabBarPickerContentParams,
  closeMenu: () => void
) => (
  <div className="py-1">
    {onNewChatInPane && (
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          closeMenu();
          onNewChatInPane(pane.id);
        }}
        className="w-full px-2.5 py-1.5 text-left text-[11.5px] font-medium text-[var(--accent)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5 shrink-0" />
        <span>New Chat Session</span>
      </button>
    )}

    {projectSessions.length > 0 && (
      <>
        <div className="px-2.5 pt-1.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] border-t border-[var(--border-subtle)]/70 mt-1">
          Chat Sessions
        </div>
        {projectSessions.map((s) => {
          const meta = SESSION_MODE_META[s.mode] || SESSION_MODE_META.general;
          const Icon = meta.icon;
          const alreadyInPane = openTabIds.has(`session:${s.id}`);
          return (
            <button
              key={s.id}
              type="button"
              role="menuitem"
              onClick={() => {
                closeMenu();
                onOpenExistingSessionInPane(pane.id, s.id);
              }}
              className="w-full px-2.5 py-1.5 text-left text-[11.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
            >
              {s.parentSessionId ? (
                <GitBranch className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
              ) : (
                <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: meta.color }} />
              )}
              <span className={`truncate flex-1 ${NAME_PRIVACY_CLASS}`}>
                {s.title || 'Untitled chat'}
              </span>
              {alreadyInPane && (
                <span className="text-[9.5px] font-mono text-[var(--text-muted)] shrink-0">
                  open
                </span>
              )}
            </button>
          );
        })}
      </>
    )}

    {openWorkspaceFiles.length > 0 && onOpenFileInPane && (
      <>
        <div className="px-2.5 pt-1.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] border-t border-[var(--border-subtle)]/70 mt-1">
          Open Files
        </div>
        {openWorkspaceFiles.map((f) => {
          const name = f.path.split('/').pop() || f.path;
          const alreadyInPane = openTabIds.has(`file:${f.path}`);
          return (
            <button
              key={f.path}
              type="button"
              role="menuitem"
              onClick={() => {
                closeMenu();
                onOpenFileInPane(pane.id, f.path);
              }}
              className="w-full px-2.5 py-1.5 text-left text-[11.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
            >
              {renderFileIcon(f.path, 'w-3.5 h-3.5 shrink-0')}
              <span className="truncate flex-1">{name}</span>
              {alreadyInPane && (
                <span className="text-[9.5px] font-mono text-[var(--text-muted)] shrink-0">
                  open
                </span>
              )}
            </button>
          );
        })}
      </>
    )}
  </div>
);
