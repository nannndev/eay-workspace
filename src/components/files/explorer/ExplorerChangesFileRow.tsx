import React from 'react';
import { Check, Copy, Minus, Plus, Undo2 } from 'lucide-react';
import { ProjectWorkspaceFilesController } from '../../../hooks/files/useProjectWorkspaceFiles';
import { ProjectChangeRecord } from '../../../lib/gateway';
import { renderFileIcon } from '../../../lib/files/fileIcons';
import { formatGitStatusTooltip, getGitStatusVisual } from './gitStatusVisuals';

interface ExplorerChangesFileRowProps {
  chg: ProjectChangeRecord;
  controller: ProjectWorkspaceFilesController;
  contextMenuPath: string | null;
  copiedPath: string | null;
  onCopyText: (text: string, feedbackPath: string) => void;
  onOpenContextMenu: (
    ev: React.MouseEvent,
    item: { path: string; name: string; isDir: boolean; hasChange: boolean }
  ) => void;
  renderHighlightedName: (name: string) => React.ReactNode;
}

/** One changed file in the single-repo flat list of the Changes tab. */
export const ExplorerChangesFileRow: React.FC<ExplorerChangesFileRowProps> = ({
  chg,
  controller,
  contextMenuPath,
  copiedPath,
  onCopyText,
  onOpenContextMenu,
  renderHighlightedName,
}) => {
  const {
    hasGatewayRoot,
    isLocalMode,
    gitMeta,
    gitBusy,
    runGitAction,
    activeWorkspaceTab,
    openFile,
  } = controller;

  const fileName = chg.path.split('/').pop() || chg.path;
  const dirPath = chg.path.includes('/')
    ? chg.path.slice(0, chg.path.lastIndexOf('/'))
    : '';
  const isSelected = activeWorkspaceTab === chg.path;
  const isContextTarget = contextMenuPath === chg.path;
  const isCopied = copiedPath === chg.path;
  const statusVisual = getGitStatusVisual(chg.status);
  return (
    <div
      onContextMenu={(ev) =>
        onOpenContextMenu(ev, {
          path: chg.path,
          name: fileName,
          isDir: false,
          hasChange: true,
        })
      }
      className={`group relative w-full flex items-center gap-1 pr-1.5 rounded-[var(--radius-sm)] transition-colors ${
        isSelected
          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
          : isContextTarget
          ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
      }`}
    >
      <button
        type="button"
        onClick={() => void openFile(chg.path, { preferDiff: true, activateTab: true })}
        title={`Inspect diff for ${chg.path}`}
        className="flex-1 min-w-0 flex items-center justify-between gap-2 pl-2 py-1.5 text-left"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {renderFileIcon(chg.path, 'w-3.5 h-3.5 shrink-0')}
            <span
              className={`text-[11.5px] font-medium truncate ${statusVisual.fileTextClass}`}
            >
              {renderHighlightedName(fileName)}
            </span>
          </div>
          <div className="pl-5 text-[10px] font-mono text-[var(--text-muted)] truncate">
            {dirPath || '.'}
            {chg.agent ? ` · ${chg.agent}` : chg.source === 'local' ? ' · draft' : ''}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px] tabular-nums">
          {typeof chg.added === 'number' && chg.added > 0 && (
            <span style={{ color: 'var(--diff-add-text)' }}>+{chg.added}</span>
          )}
          {typeof chg.removed === 'number' && chg.removed > 0 && (
            <span style={{ color: 'var(--diff-del-text)' }}>-{chg.removed}</span>
          )}
          <span
            data-git-status={chg.status}
            aria-label={`Git status: ${statusVisual.label}`}
            title={formatGitStatusTooltip(chg, statusVisual)}
            className={`font-semibold w-3 text-center ${statusVisual.badgeClass}`}
          >
            {statusVisual.code}
          </span>
        </div>
      </button>
      <div
        className={`absolute right-1 top-1/2 -translate-y-1/2 z-10 flex items-center gap-0.5 pl-2 pr-0.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)]/95 backdrop-blur-[2px] transition-opacity ${
          isCopied
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto'
        }`}
      >
        {hasGatewayRoot && !isLocalMode && gitMeta.isGit && chg.source === 'git' && (
          <>
            <button
              type="button"
              disabled={gitBusy}
              onClick={(ev) => {
                ev.stopPropagation();
                void runGitAction({
                  action: chg.staged ? 'unstage' : 'stage',
                  paths: [chg.path],
                });
              }}
              title={chg.staged ? `Unstage ${fileName}` : `Stage ${fileName}`}
              aria-label={chg.staged ? `Unstage ${fileName}` : `Stage ${fileName}`}
              className="p-0.5 rounded text-[var(--text-muted)] hover:text-emerald-400 hover:bg-[var(--bg-canvas)]/70 transition-colors cursor-pointer"
            >
              {chg.staged ? (
                <Minus className="w-3 h-3" />
              ) : (
                <Plus className="w-3 h-3" />
              )}
            </button>
            <button
              type="button"
              disabled={gitBusy}
              onClick={(ev) => {
                ev.stopPropagation();
                void runGitAction({ action: 'discard', paths: [chg.path] });
              }}
              title={`Discard changes in ${fileName}`}
              aria-label={`Discard changes in ${fileName}`}
              className="p-0.5 rounded text-[var(--text-muted)] hover:text-red-400 hover:bg-[var(--bg-canvas)]/70 transition-colors cursor-pointer"
            >
              <Undo2 className="w-3 h-3" />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={(ev) => {
            ev.stopPropagation();
            onCopyText(chg.path, chg.path);
          }}
          title={isCopied ? 'Copied relative path!' : `Copy relative path (${chg.path})`}
          aria-label={`Copy relative path for ${fileName}`}
          className={`p-0.5 rounded hover:bg-[var(--bg-canvas)]/70 transition-colors shrink-0 ${
            isCopied
              ? 'text-emerald-500'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          {isCopied ? (
            <Check className="w-3 h-3 text-emerald-500" />
          ) : (
            <Copy className="w-3 h-3" />
          )}
        </button>
      </div>
    </div>
  );
};
