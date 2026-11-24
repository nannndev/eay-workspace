import React from 'react';
import { motion } from 'motion/react';
import {
  Columns2,
  Copy,
  ExternalLink,
  Eye,
  FileDiff,
  FilePlus,
  FileText,
  FolderPlus,
  Pencil,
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
}) => (
  <form
    onSubmit={(e) => {
      e.preventDefault();
      void onSubmit();
    }}
    className="shrink-0 mb-2 p-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--accent)]/60 space-y-1.5"
  >
    <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)]">
      <span>
        {fsAction.kind === 'new_file'
          ? `New file${fsAction.basePath ? ` in ${fsAction.basePath}/` : ''}`
          : fsAction.kind === 'new_folder'
          ? `New folder${fsAction.basePath ? ` in ${fsAction.basePath}/` : ''}`
          : `Rename ${fsAction.basePath}`}
      </span>
      <button
        type="button"
        onClick={onClose}
        className="hover:text-[var(--text-primary)] cursor-pointer"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
    <div className="flex items-center gap-1">
      <input
        type="text"
        autoFocus
        value={fsAction.value}
        onChange={(e) => onChangeValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
        placeholder={
          fsAction.kind === 'new_file'
            ? 'e.g. src/utils/helper.ts'
            : fsAction.kind === 'new_folder'
            ? 'e.g. src/components'
            : 'New relative path...'
        }
        className="flex-1 min-w-0 px-2 py-1 text-[11px] font-mono rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
      />
      <button
        type="submit"
        disabled={fsBusy || !fsAction.value.trim()}
        className="px-2 py-1 text-[10.5px] font-medium rounded bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 cursor-pointer shrink-0"
      >
        {fsBusy ? '…' : 'OK'}
      </button>
    </div>
  </form>
);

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
  onStartFsAction,
  onDelete,
  onClose,
}) => (
  <motion.div
    ref={menuRef}
    key={`ctx-${contextMenu.path}-${contextMenu.x}-${contextMenu.y}`}
    role="menu"
    aria-label={`Actions for ${contextMenu.path}`}
    initial={{ opacity: 0, scale: 0.94, y: -4 }}
    animate={{ opacity: 1, scale: 1, y: 0 }}
    transition={{ type: 'spring', stiffness: 520, damping: 32, mass: 0.6 }}
    style={{ left: contextMenu.x, top: contextMenu.y, transformOrigin: 'top left' }}
    onContextMenu={(e) => {
      e.preventDefault();
      e.stopPropagation();
    }}
    className="fixed z-50 w-52 py-1 rounded-[var(--radius-md)] bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-strong)] shadow-2xl text-[11.5px] text-[var(--text-primary)] select-none"
  >
    <div
      className="px-2.5 py-1 mb-0.5 border-b border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-muted)] truncate"
      title={contextMenu.path}
    >
      {contextMenu.path}
    </div>
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        onCopyText(contextMenu.path, contextMenu.path);
        onClose();
      }}
      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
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
      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
    >
      <FileText className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
      <span className="truncate">Copy Name</span>
    </button>
    {!contextMenu.isDir && (
      <>
        <div className="my-1 border-t border-[var(--border-subtle)]" />
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            void onOpenFile(contextMenu.path, { preferDiff: false, activateTab: true });
            onClose();
          }}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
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
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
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
          className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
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
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
          >
            <FileDiff className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
            <span className="truncate">Inspect Diff</span>
          </button>
        )}
      </>
    )}
    {canMutateFs && (
      <>
        <div className="my-1 border-t border-[var(--border-subtle)]" />
        {contextMenu.isDir && canCreateFile && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onStartFsAction({ kind: 'new_file', basePath: contextMenu.path, value: '' });
              onClose();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
          >
            <FilePlus className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
            <span className="truncate">New File Here</span>
          </button>
        )}
        {contextMenu.isDir && canCreateFolder && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onStartFsAction({ kind: 'new_folder', basePath: contextMenu.path, value: '' });
              onClose();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
            <span className="truncate">New Folder Here</span>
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
              });
              onClose();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
          >
            <Pencil className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
            <span className="truncate">Rename / Move</span>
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
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Delete</span>
          </button>
        )}
      </>
    )}
  </motion.div>
);
