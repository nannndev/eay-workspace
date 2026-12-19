import React, { useMemo } from 'react';
import {
  Check,
  Columns2,
  CornerDownLeft,
  ExternalLink,
  FileCode2,
  Cloud,
  GitBranch,
  MessageSquare,
} from 'lucide-react';
import { GatewayConfig, GatewayProject } from '../../../types/gateway';
import { getFileExtensionAccent, renderFileIcon } from '../../../lib/files/fileIcons';
import {
  GlobalSearchResultItem,
  splitHighlightSegments,
} from '../../../lib/workspace/search/globalSearch';
import { NAME_PRIVACY_CLASS } from '../../../lib/ui/privacy';
import { ProjectIcon } from '../../projects/ProjectIcon';

const HighlightedText: React.FC<{ text: string; query: string }> = ({ text, query }) => {
  const segments = useMemo(() => splitHighlightSegments(text, query), [text, query]);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.match ? (
          <mark
            key={idx}
            className="bg-[var(--accent-soft)] text-[var(--accent)] rounded-[2px] px-0.5 font-semibold"
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        )
      )}
    </>
  );
};

export interface GlobalSearchModalResultItemProps {
  item: GlobalSearchResultItem;
  itemIndex: number;
  isSelected: boolean;
  projects: GatewayProject[];
  projectById: Map<string, GatewayProject>;
  config: GatewayConfig;
  effectiveQuery: string;
  itemRefs: React.MutableRefObject<Map<number, HTMLDivElement>>;
  ignoreMouseUntilMoveRef: React.MutableRefObject<boolean>;
  setSelectedIndex: React.Dispatch<React.SetStateAction<number>>;
  activateItem: (item: GlobalSearchResultItem, secondary?: boolean) => void;
}

/** One result row of GlobalSearchModal; `itemIndex` is the row's position in the flat keyboard list. */
export const GlobalSearchModalResultItem: React.FC<GlobalSearchModalResultItemProps> = ({
  item,
  itemIndex,
  isSelected,
  projects,
  projectById,
  config,
  effectiveQuery,
  itemRefs,
  ignoreMouseUntilMoveRef,
  setSelectedIndex,
  activateItem,
}) => {
  const fileAccent =
    item.kind === 'file' && item.filePath
      ? getFileExtensionAccent(item.filePath)
      : null;
  const showProjectChip =
    item.kind === 'file' &&
    item.projectName &&
    (!item.isCurrentProject || projects.length > 1);

  return (
    <div
      ref={(el) => {
        if (el) {
          itemRefs.current.set(itemIndex, el);
        } else {
          itemRefs.current.delete(itemIndex);
        }
      }}
      role="option"
      aria-selected={isSelected}
      onMouseEnter={() => {
        if (!ignoreMouseUntilMoveRef.current) {
          setSelectedIndex(itemIndex);
        }
      }}
      onClick={() => activateItem(item, false)}
      className={`group w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-[var(--radius-sm)] text-left transition-colors cursor-pointer border-l-2 ${
        fileAccent
          ? isSelected
            ? fileAccent.activeBorderClass
            : fileAccent.borderClass
          : isSelected
          ? 'border-l-[var(--accent)]'
          : 'border-l-transparent'
      } ${
        isSelected
          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        {/* Kind Icon */}
        <span
          className={`mt-0.5 shrink-0 w-6 h-6 rounded-[var(--radius-sm)] flex items-center justify-center ${
            item.kind === 'file' && fileAccent
              ? fileAccent.iconTintClass
              : isSelected
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
          }`}
        >
          {item.kind === 'file' ? (
            item.filePath ? (
              renderFileIcon(item.filePath, 'w-3.5 h-3.5 shrink-0')
            ) : (
              <FileCode2 className="w-3.5 h-3.5" />
            )
          ) : item.kind === 'project' ? (
            <ProjectIcon
              project={item.projectId ? projectById.get(item.projectId) : null}
              config={config}
              isOpen={item.isActive}
              className="w-3.5 h-3.5 shrink-0"
            />
          ) : item.gatewaySession ? (
            <Cloud className="w-3.5 h-3.5" />
          ) : item.badge?.startsWith('branch') ? (
            <GitBranch className="w-3.5 h-3.5" />
          ) : (
            <MessageSquare className="w-3.5 h-3.5" />
          )}
        </span>

        {/* Title, Path/Subtitle, Optional Snippet */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`text-xs font-medium text-[var(--text-primary)] truncate ${
                item.kind === 'file' ? 'font-mono' : NAME_PRIVACY_CLASS
              }`}
            >
              <HighlightedText text={item.title} query={effectiveQuery} />
            </span>

            {item.isDirty && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
                title="Unsaved changes"
              />
            )}

            {item.isOpenFile && (
              <span className="text-[10px] font-mono px-1.5 py-0.25 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] shrink-0">
                open
              </span>
            )}

            {item.isActive && (
              <Check
                className="w-3 h-3 text-[var(--accent)] shrink-0"
                aria-label="Active"
              />
            )}
          </div>

          {item.subtitle && (
            <div
              className={`text-[11px] text-[var(--text-muted)] truncate mt-0.5 ${
                item.kind === 'file' ? 'font-mono' : NAME_PRIVACY_CLASS
              }`}
            >
              <HighlightedText text={item.subtitle} query={effectiveQuery} />
              {item.matchLine ? (
                <span className="text-[var(--accent)]">:{item.matchLine}</span>
              ) : null}
            </div>
          )}

          {item.snippet && (
            <div className="mt-1 text-[10.5px] font-mono text-[var(--text-secondary)] bg-[var(--bg-canvas)]/80 border border-[var(--border-subtle)] rounded-[var(--radius-sm)] px-2 py-0.5 truncate">
              <HighlightedText text={item.snippet} query={effectiveQuery} />
            </div>
          )}
        </div>
      </div>

      {/* Right Metadata & Secondary Action */}
      <div className="flex items-center gap-2 shrink-0">
        {showProjectChip && (
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded-[var(--radius-sm)] border max-w-[120px] truncate ${
              item.isCurrentProject
                ? 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                : 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]'
            }`}
            title={
              item.isCurrentProject
                ? `Current project: ${item.projectName}`
                : `Switch to project ${item.projectName} and open file`
            }
          >
            {item.projectName}
          </span>
        )}

        {item.kind !== 'file' && item.badge && (
          <span className="text-[10.5px] font-mono text-[var(--text-muted)] tabular-nums hidden sm:inline">
            {item.badge}
          </span>
        )}

        {item.kind === 'file' && isSelected && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              activateItem(item, true);
            }}
            title="Open in Split View beside Chat (Shift+Enter)"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
          >
            <Columns2 className="w-3 h-3" />
            <span className="hidden sm:inline">Split</span>
          </button>
        )}

        {item.kind === 'project' && isSelected && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              activateItem(item, true);
            }}
            title="Open Project Details & Settings (Shift+Enter)"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
          >
            <ExternalLink className="w-3 h-3" />
            <span className="hidden sm:inline">Details</span>
          </button>
        )}

        {isSelected && (
          <CornerDownLeft className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
        )}
      </div>
    </div>
  );
};
