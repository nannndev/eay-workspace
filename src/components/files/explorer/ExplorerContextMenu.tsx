import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import {
  Columns2,
  Copy,
  ExternalLink,
  Eye,
  FileDiff,
  FilePlus,
  FileText,
  FolderOpen,
  FolderPlus,
  MessageSquarePlus,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { ExplorerContextMenuState, ExplorerFsActionState } from './gitStatusVisuals';

interface ExplorerFsActionFormProps {
  fsAction: ExplorerFsActionState;
  fsBusy: boolean;
  onChangeValue: (val: string) => void;
  onClose: () => void;
  onSubmit: () => Promise<void>;
}

export const ExplorerFsActionForm: React.FC<ExplorerFsActionFormProps> = ({
  fsAction,
  fsBusy,
  onChangeValue,
  onClose,
  onSubmit,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    if (fsAction.kind === 'rename' && fsAction.value) {
      const slashIdx = fsAction.value.lastIndexOf('/');
      const start = slashIdx === -1 ? 0 : slashIdx + 1;
      const dotIdx = fsAction.isDir ? -1 : fsAction.value.lastIndexOf('.');
      const end = dotIdx > start ? dotIdx : fsAction.value.length;
      el.setSelectionRange(start, end);
    }
  }, [fsAction.kind, fsAction.basePath, fsAction.isDir]);

  if (fsAction.kind === 'delete') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
        className="shrink-0 mb-2 p-2 rounded-[var(--radius-sm)] bg-red-500/10 border border-red-500/40 space-y-1.5"
      >
        <div className="flex items-start justify-between gap-2 text-[11px] text-[var(--text-primary)]">
          <span className="leading-snug break-all">
            Delete {fsAction.isDir ? 'folder' : 'file'}{' '}
            <code className="font-mono text-red-400">{fsAction.basePath}</code>
            {fsAction.isDir ? ' and all its contents' : ''}?
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-0.5 text-[10.5px] font-medium rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            autoFocus
            disabled={fsBusy}
            className="px-2.5 py-0.5 text-[10.5px] font-semibold rounded bg-red-500 text-white hover:bg-red-600 disabled:opacity-40 cursor-pointer"
          >
            {fsBusy ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void onSubmit();
      }}
      className="shrink-0 mb-2 p-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--accent)]/60 space-y-1.5"
    >
      <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)]">
        <span className="truncate">
          {fsAction.kind === 'new_file'
            ? `New file${fsAction.basePath ? ` in ${fsAction.basePath}/` : ''}`
            : fsAction.kind === 'new_folder'
            ? `New folder${fsAction.basePath ? ` in ${fsAction.basePath}/` : ''}`
            : `Rename / move ${fsAction.basePath}`}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="hover:text-[var(--text-primary)] cursor-pointer shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
      <div className="flex items-center gap-1">
        <input
          ref={inputRef}
          type="text"
          value={fsAction.value}
          onChange={(e) => onChangeValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
          }}
          placeholder={
            fsAction.kind === 'new_file'
              ? 'e.g. helper.ts'
              : fsAction.kind === 'new_folder'
              ? 'e.g. components'
              : 'New relative path...'
          }
          className="flex-1 min-w-0 px-2 py-1 text-[11px] font-mono rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
        />
        <button
          type="submit"
          disabled={fsBusy || !fsAction.value.trim()}
          className="px-2 py-1 text-[10.5px] font-medium rounded bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 cursor-pointer shrink-0"
        >
          {fsBusy ? '…' : 'Save'}
        </button>
      </div>
    </form>
  );
};

interface ExplorerContextMenuProps {
  contextMenu: ExplorerContextMenuState;
  menuRef: React.RefObject<HTMLDivElement | null>;
  canMutateFs: boolean;
  canCreateFile: boolean;
  canCreateFolder: boolean;
  canRename: boolean;
  canDelete: boolean;
  onCopyText: (text: string, feedbackPath: string) => void;
  onOpenFile: (path: string, options?: { preferDiff?: boolean; activateTab?: boolean }) => Promise<void>;
  onOpenInSplit?: (path: string) => void;
  onQuickPeek: (path: string) => void;
  onToggleDir?: (path: string) => void;
  onSendToChat?: (path: string, isDir: boolean) => void;
  onRefresh?: () => void;
  onStartFsAction: (action: ExplorerFsActionState) => void;
  onDelete: (path: string, isDir: boolean) => void;
  onClose: () => void;
}

export const ExplorerContextMenu: React.FC<ExplorerContextMenuProps> = ({
  contextMenu,
  menuRef,
  canMutateFs,
  canCreateFile,
  canCreateFolder,
  canRename,
  canDelete,
  onCopyText,
  onOpenFile,
  onOpenInSplit,
  onQuickPeek,
  onToggleDir,
  onSendToChat,
  onRefresh,
  onStartFsAction,
  onDelete,
  onClose,
}) => {
  const [pos, setPos] = useState({ left: contextMenu.x, top: contextMenu.y });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 10;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = contextMenu.x;
    if (left + rect.width + pad > vw) {
      left = Math.max(pad, contextMenu.x - rect.width);
    }
    let top = contextMenu.y;
    if (top + rect.height + pad > vh) {
      top = Math.max(pad, contextMenu.y - rect.height);
    }
    setPos({ left, top });
  }, [contextMenu.x, contextMenu.y, contextMenu.path, menuRef]);

  const isRootMenu = contextMenu.path === '';
  const parentDir = contextMenu.path.includes('/')
    ? contextMenu.path.slice(0, contextMenu.path.lastIndexOf('/'))
    : '';

  const node = (
    <motion.div
      ref={menuRef}
      key={`ctx-${contextMenu.path || 'root'}-${contextMenu.x}-${contextMenu.y}`}
      role="menu"
      aria-label={`Actions for ${contextMenu.path || 'Explorer'}`}
      initial={{ opacity: 0, scale: 0.95, y: -3 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
      style={{ left: pos.left, top: pos.top, transformOrigin: 'top left' }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className="custom-context-menu fixed z-[110] w-56 py-1 rounded-[var(--radius-base)] bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-strong)] shadow-2xl text-[11.5px] text-[var(--text-primary)] select-none"
    >
      <div
        className="px-2.5 py-1.5 mb-0.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 text-[10px] font-mono text-[var(--text-muted)] truncate"
        title={contextMenu.path || contextMenu.name}
      >
        {contextMenu.path || contextMenu.name || 'Project Root'}
      </div>

      {isRootMenu ? (
        <>
          {canMutateFs && canCreateFile && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onStartFsAction({ kind: 'new_file', basePath: '', value: '' });
                onClose();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <FilePlus className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
              <span className="truncate">New File</span>
            </button>
          )}
          {canMutateFs && canCreateFolder && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onStartFsAction({ kind: 'new_folder', basePath: '', value: '' });
                onClose();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
              <span className="truncate">New Folder</span>
            </button>
          )}
          {onRefresh && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onRefresh();
                onClose();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
              <span className="truncate">Refresh Explorer</span>
            </button>
          )}
        </>
      ) : (
        <>
          {contextMenu.isDir && onToggleDir && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onToggleDir(contextMenu.path);
                onClose();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
              <span className="truncate">Expand / Collapse Folder</span>
            </button>
          )}

          {!contextMenu.isDir && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  void onOpenFile(contextMenu.path, { preferDiff: false, activateTab: true });
                  onClose();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                <span className="truncate">Open in Workspace Tab</span>
              </button>
              {onOpenInSplit && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onOpenInSplit(contextMenu.path);
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <Columns2 className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
                  <span className="truncate">Open Beside Chat</span>
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onQuickPeek(contextMenu.path);
                  onClose();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--icon-eye)' }} />
                <span className="truncate">Quick Peek</span>
              </button>
              {contextMenu.hasChange && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    void onOpenFile(contextMenu.path, { preferDiff: true, activateTab: true });
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <FileDiff className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span className="truncate">Inspect Diff</span>
                </button>
              )}
              <div className="my-1 border-t border-[var(--border-subtle)]" />
            </>
          )}

          {onSendToChat && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onSendToChat(contextMenu.path, contextMenu.isDir);
                onClose();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 shrink-0 text-[var(--accent-secondary)]" />
              <span className="truncate">Mention in Chat (@{contextMenu.name})</span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCopyText(contextMenu.path, contextMenu.path);
              onClose();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
            <span className="truncate">Copy Relative Path</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCopyText(contextMenu.name, contextMenu.path);
              onClose();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
            <span className="truncate">Copy Name</span>
          </button>

          {canMutateFs && (
            <>
              <div className="my-1 border-t border-[var(--border-subtle)]" />
              {canCreateFile && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onStartFsAction({
                      kind: 'new_file',
                      basePath: contextMenu.isDir ? contextMenu.path : parentDir,
                      value: '',
                    });
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <FilePlus className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span className="truncate">
                    {contextMenu.isDir ? 'New File Here' : 'New File in Folder'}
                  </span>
                </button>
              )}
              {canCreateFolder && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onStartFsAction({
                      kind: 'new_folder',
                      basePath: contextMenu.isDir ? contextMenu.path : parentDir,
                      value: '',
                    });
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span className="truncate">
                    {contextMenu.isDir ? 'New Folder Here' : 'New Subfolder Here'}
                  </span>
                </button>
              )}
              {canRename && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onStartFsAction({
                      kind: 'rename',
                      basePath: contextMenu.path,
                      value: contextMenu.path,
                      isDir: contextMenu.isDir,
                    });
                    onClose();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span className="truncate">
                    {contextMenu.isDir ? 'Rename / Move Folder' : 'Rename / Move File'}
                  </span>
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const target = contextMenu.path;
                    const isDir = contextMenu.isDir;
                    onClose();
                    onDelete(target, isDir);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left text-red-400 hover:bg-red-500/12 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {contextMenu.isDir ? 'Delete Folder…' : 'Delete File…'}
                  </span>
                </button>
              )}
            </>
          )}
        </>
      )}
    </motion.div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(node, document.body);
  }
  return node;
};
