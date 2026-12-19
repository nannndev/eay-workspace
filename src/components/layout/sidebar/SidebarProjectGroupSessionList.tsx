import React from 'react';
import { motion } from 'motion/react';
import {
  Code2,
  Compass,
  Copy,
  Database,
  FileJson,
  FileText,
  GitBranch,
  MessageSquare,
  Pencil,
  PenLine,
  Trash2,
} from 'lucide-react';
import {
  GatewayHealth,
  GatewaySessionSummary,
  NavSection,
  WorkspaceMode,
  WorkspaceSession,
} from '../../../types/gateway';
import { MODE_SHORT } from '../modes';
import type { useContextMenu } from '../../ui/ContextMenuProvider';
import {
  buildExportFilename,
  downloadTextFile,
  formatSessionAsJson,
  formatSessionAsMarkdown,
} from '../../../lib/workspace/sessionExport';
import { SessionStatusInfo, StatusIndicator } from './sidebarStatus';
import { NAME_PRIVACY_CLASS } from '../../../lib/ui/privacy';
import { DND_ITEM_TYPES, SidebarSessionDragItem } from '../../../lib/files/dndTypes';
import { beginNativeDrag, endNativeDrag } from '../../../lib/files/nativeDrag';
import type { SidebarProjectGroupItem } from './SidebarProjectGroup';

const DraggableSidebarSessionRow: React.FC<{
  sessionId: string;
  projectId: string | null;
  disabled?: boolean;
  onContextMenu: (e: React.MouseEvent) => void;
  className: string;
  children: React.ReactNode;
}> = ({ sessionId, projectId, disabled, onContextMenu, className, children }) => {
  const [isDragging, setIsDragging] = React.useState(false);

  return (
    <div
      draggable={!disabled}
      onDragStart={(ev) => {
        if (disabled) return;
        const dragItem: SidebarSessionDragItem = {
          type: DND_ITEM_TYPES.SIDEBAR_SESSION,
          sessionId,
          projectId,
        };
        beginNativeDrag(dragItem, ev.dataTransfer);
        setIsDragging(true);
      }}
      onDragEnd={() => {
        setIsDragging(false);
        endNativeDrag();
      }}
      onContextMenu={onContextMenu}
      className={`${className} ${isDragging ? 'opacity-45' : ''}`}
    >
      {children}
    </div>
  );
};

const SESSION_MODE_META: Record<
  WorkspaceMode,
  { icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; color: string }
> = {
  vibe: { icon: Code2, color: 'var(--icon-code)' },
  research: { icon: Compass, color: 'var(--icon-research)' },
  writing: { icon: PenLine, color: 'var(--icon-writing)' },
  general: { icon: MessageSquare, color: 'var(--icon-chat)' },
};

const ROW_ACTION =
  'p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[var(--bg-canvas)]/70 transition-all shrink-0 cursor-pointer';

interface SidebarProjectGroupSessionListProps {
  group: SidebarProjectGroupItem;
  localRows: WorkspaceSession[];
  gwRows: GatewaySessionSummary[];
  allSessions: WorkspaceSession[];
  sessionStatusMap: Map<string, SessionStatusInfo>;
  navSection: NavSection;
  activeSessionId: string;
  health: GatewayHealth;
  renaming: { key: string; value: string } | null;
  onSetRenaming: React.Dispatch<React.SetStateAction<{ key: string; value: string } | null>>;
  onCommitRename: () => void;
  onSelectSession: (projectId: string | null, sessionId: string) => void;
  onForkSession?: (sessionId: string) => void;
  onDeleteSession: (id: string) => void;
  onOpenGatewaySession: (summary: GatewaySessionSummary) => void;
  onDeleteGatewaySession: (id: string) => void;
  openContextMenu: ReturnType<typeof useContextMenu>['openContextMenu'];
}

/** Local workspace chats and external gateway sessions listed under one project group. */
export const SidebarProjectGroupSessionList: React.FC<SidebarProjectGroupSessionListProps> = ({
  group,
  localRows,
  gwRows,
  allSessions,
  sessionStatusMap,
  navSection,
  activeSessionId,
  health,
  renaming,
  onSetRenaming,
  onCommitRename,
  onSelectSession,
  onForkSession,
  onDeleteSession,
  onOpenGatewaySession,
  onDeleteGatewaySession,
  openContextMenu,
}) => {
  const renameInput = (
    <input
      autoFocus
      value={renaming?.value ?? ''}
      onChange={(e) => onSetRenaming((r) => (r ? { ...r, value: e.target.value } : r))}
      onBlur={onCommitRename}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onCommitRename();
        if (e.key === 'Escape') onSetRenaming(null);
      }}
      aria-label="Rename chat"
      className="flex-1 min-w-0 px-1.5 py-1 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--accent)] text-[var(--text-primary)] outline-none"
    />
  );

  const rowActions = (key: string, value: string, label: string, onDelete: () => void) => (
    <>
      <button
        type="button"
        onClick={() => onSetRenaming({ key, value })}
        aria-label={`Rename ${label}`}
        className={`${ROW_ACTION} hover:text-[var(--text-primary)]`}
      >
        <Pencil className="w-3 h-3" />
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Delete ${label}`}
        className={`${ROW_ACTION} hover:text-red-400`}
      >
        <Trash2 className="w-3 h-3" />
      </button>
    </>
  );
  return (
    <>
      {localRows.map((sess) => {
            const key = `local:${sess.id}`;
            const isSelected = navSection === 'workspace' && sess.id === activeSessionId;
            const status = sessionStatusMap.get(sess.id) || { kind: 'idle' };
            const modeMeta =
              SESSION_MODE_META[sess.mode as WorkspaceMode] || SESSION_MODE_META.general;
            const ModeIcon = modeMeta.icon;
            const isBranch = Boolean(sess.parentSessionId);
            const branchCount = allSessions.filter(
              (child) => child.parentSessionId === sess.id
            ).length;

            const handleSessionContextMenu = (ev: React.MouseEvent) => {
              openContextMenu(ev, {
                title: sess.title,
                subtitle: `${MODE_SHORT[sess.mode as WorkspaceMode]} · ${sess.messages.length} msgs`,
                headerIcon: isBranch ? (
                  <GitBranch className="w-3.5 h-3.5 text-[var(--accent)]" />
                ) : (
                  <ModeIcon className="w-3.5 h-3.5" style={{ color: modeMeta.color }} />
                ),
                items: [
                  {
                    id: 'sess-open',
                    label: 'Open Chat',
                    icon: <MessageSquare className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                    onSelect: () => onSelectSession(group.id, sess.id),
                  },
                  ...(onForkSession
                    ? [
                        {
                          id: 'sess-fork',
                          label: 'Branch / Fork Session',
                          disabled: sess.messages.length === 0,
                          icon: <GitBranch className="w-3.5 h-3.5 text-[var(--accent)]" />,
                          onSelect: () => onForkSession?.(sess.id),
                        },
                      ]
                    : []),
                  { type: 'separator', id: 'sep-sess-export' },
                  {
                    id: 'sess-export-md',
                    label: 'Export as Markdown (.md)',
                    disabled: sess.messages.length === 0,
                    icon: <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                    onSelect: () => {
                      const md = formatSessionAsMarkdown(sess, {
                        projectName: group.project?.name,
                      });
                      downloadTextFile(
                        buildExportFilename(sess.title, 'md'),
                        md,
                        'text/markdown;charset=utf-8'
                      );
                    },
                  },
                  {
                    id: 'sess-export-json',
                    label: 'Export as JSON (.json)',
                    disabled: sess.messages.length === 0,
                    icon: <FileJson className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                    onSelect: () => {
                      const json = formatSessionAsJson(sess, {
                        projectName: group.project?.name,
                      });
                      downloadTextFile(
                        buildExportFilename(sess.title, 'json'),
                        json,
                        'application/json;charset=utf-8'
                      );
                    },
                  },
                  { type: 'separator', id: 'sep-sess-manage' },
                  {
                    id: 'sess-rename',
                    label: 'Rename Chat',
                    icon: <Pencil className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                    onSelect: () => onSetRenaming({ key, value: sess.title }),
                  },
                  {
                    id: 'sess-copy-title',
                    label: 'Copy Title',
                    icon: <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                    onSelect: () => {
                      void navigator.clipboard?.writeText(sess.title).catch(() => {});
                    },
                  },
                  {
                    id: 'sess-delete',
                    label: 'Delete Chat',
                    danger: true,
                    icon: <Trash2 className="w-3.5 h-3.5" />,
                    onSelect: () => onDeleteSession(sess.id),
                  },
                ],
              });
            };

            return (
                <DraggableSidebarSessionRow
                  key={sess.id}
                  sessionId={sess.id}
                  projectId={sess.projectId}
                  disabled={renaming?.key === key}
                  onContextMenu={handleSessionContextMenu}
                  className={`group relative flex items-center gap-1.5 px-2 py-1.5 rounded-[var(--radius-sm)] transition-colors ${
                    isBranch ? 'ml-2.5' : ''
                  } ${
                    isSelected
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/80 hover:text-[var(--text-primary)]'
                  }`}
                >
                {isSelected && (
                  <motion.span
                    layoutId="sidebar-active-session"
                    transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                    className="pointer-events-none absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-strong)]/80 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                  >
                    <span className="absolute left-0 top-1 bottom-1 w-[2px] rounded-full bg-[var(--accent)]" />
                  </motion.span>
                )}

                {renaming?.key === key ? (
                  <div className="relative z-10 flex-1 min-w-0 flex items-center">
                    {renameInput}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectSession(group.id, sess.id)}
                    onDoubleClick={() => onSetRenaming({ key, value: sess.title })}
                    title={
                      isBranch
                        ? `Branched from ${sess.parentSessionTitle || 'parent thread'}${
                            typeof sess.forkedAtMessageCount === 'number'
                              ? ` at message #${sess.forkedAtMessageCount}`
                              : ''
                          }`
                        : sess.title
                    }
                    className="relative z-10 flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                  >
                    {isBranch ? (
                      <GitBranch className="w-3 h-3 shrink-0 text-[var(--accent)]" />
                    ) : (
                      <ModeIcon
                        className="w-3 h-3 shrink-0"
                        style={{ color: modeMeta.color }}
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div
                        className={`text-[11.5px] truncate leading-tight ${NAME_PRIVACY_CLASS} ${
                          isSelected ? 'font-semibold' : 'font-medium'
                        }`}
                      >
                        {sess.title}
                      </div>
                      <div className="text-[9.5px] font-mono text-[var(--text-muted)] leading-tight mt-px flex items-start gap-1">
                        <span className="break-all" title={sess.model}>
                          {MODE_SHORT[sess.mode as WorkspaceMode]} · {sess.model}
                        </span>
                        {branchCount > 0 && (
                          <span
                            className="inline-flex items-center gap-0.5 text-[var(--accent)] shrink-0"
                            title={`${branchCount} child branch${branchCount === 1 ? '' : 'es'}`}
                          >
                            <GitBranch className="w-2.5 h-2.5" />
                            {branchCount}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 flex items-center justify-center group-hover:opacity-0 transition-opacity duration-150">
                      <StatusIndicator status={status} showIdle />
                    </span>
                  </button>
                )}
                {renaming?.key !== key && (
                  <div className="absolute right-1 top-1/2 -translate-y-1/2 z-20 flex items-center gap-0.5 pl-2 pr-0.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]/95 backdrop-blur-[2px] opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity duration-150">
                    {rowActions(key, sess.title, sess.title, () =>
                      onDeleteSession(sess.id)
                    )}
                  </div>
                )}
                </DraggableSidebarSessionRow>
            );
          })}
      {gwRows.map((gs) => {
            const key = `gw:${gs.id}`;
            const label = gs.title || gs.session || gs.id;
            return (
              <div
                key={gs.id}
                className="group relative flex items-center gap-1.5 px-2 py-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/80 hover:text-[var(--text-primary)] transition-colors"
              >
                {renaming?.key === key ? (
                  renameInput
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenGatewaySession(gs)}
                    onDoubleClick={() => onSetRenaming({ key, value: gs.title || '' })}
                    title="Started outside this workspace. Opening it adds it to your chats."
                    className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                  >
                    <Database
                      className="w-3 h-3 shrink-0"
                      style={{ color: 'var(--icon-db)' }}
                    />
                    <div className="flex-1 min-w-0">
                      <div
                        className={`text-[11.5px] font-medium truncate leading-tight ${
                          gs.title ? '' : 'font-mono'
                        }`}
                      >
                        {label}
                      </div>
                      <div className="text-[9.5px] font-mono text-[var(--text-muted)] truncate tabular-nums mt-px leading-tight">
                        {gs.owner === 'local' ? 'External' : 'API key'} ·{' '}
                        {gs.messages ?? gs.message_count ?? gs.messages_count ?? 0} msgs
                        {gs.team ? ` · ${gs.team}` : ''}
                      </div>
                    </div>
                    <span className="shrink-0 flex items-center justify-center group-hover:opacity-0 transition-opacity duration-150">
                      <StatusIndicator
                        status={{
                          kind: 'idle',
                          label:
                            health.status === 'ok'
                              ? 'External gateway session · Ready'
                              : 'Gateway offline',
                        }}
                        showIdle
                      />
                    </span>
                  </button>
                )}
                {renaming?.key !== key && (
                  <div className="absolute right-1 top-1/2 -translate-y-1/2 z-20 flex items-center gap-0.5 pl-2 pr-0.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]/95 backdrop-blur-[2px] opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity duration-150">
                    {rowActions(key, gs.title || '', `gateway session ${label}`, () =>
                      onDeleteGatewaySession(gs.id)
                    )}
                  </div>
                )}
              </div>
            );
          })}
    </>
  );
};
