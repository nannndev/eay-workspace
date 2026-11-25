import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  Folder,
  FolderOpen,
} from 'lucide-react';
import { ProjectFileEntry } from '../../lib/gateway';
import { renderFileIcon } from '../../lib/files/fileIcons';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';

export interface FileBreadcrumbBarProps {
  filePath: string;
  projectName?: string;
  dirs?: Record<string, ProjectFileEntry[]>;
  isDirty?: boolean;
  onSelectFile?: (path: string, preferDiff?: boolean) => void;
  onEnsureDirLoaded?: (dirPath: string) => void;
}

interface DropdownState {
  /** Directory path currently displayed inside the dropdown ('' = project root) */
  dirPath: string;
  /** Which breadcrumb token opened this dropdown ('__root__', segment path, or '__file__') */
  triggerKey: string;
  left: number;
  top: number;
}

/**
 * IDE-style breadcrumb navigation bar rendered at the top of the file view area.
 * Displays the project root and every directory segment leading to the opened file,
 * with interactive sibling/folder dropdown menus and one-click relative path copy.
 */
export const FileBreadcrumbBar: React.FC<FileBreadcrumbBarProps> = ({
  filePath,
  projectName,
  dirs,
  isDirty = false,
  onSelectFile,
  onEnsureDirLoaded,
}) => {
  const [dropdown, setDropdown] = useState<DropdownState | null>(null);
  const [copied, setCopied] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  const normalizedPath = useMemo(
    () => filePath.replace(/\\/g, '/').replace(/^\/+/, ''),
    [filePath]
  );

  const segments = useMemo(
    () => normalizedPath.split('/').filter(Boolean),
    [normalizedPath]
  );

  const directorySegments = useMemo(() => {
    const items: Array<{ name: string; path: string }> = [];
    for (let i = 0; i < Math.max(0, segments.length - 1); i++) {
      items.push({
        name: segments[i],
        path: segments.slice(0, i + 1).join('/'),
      });
    }
    return items;
  }, [segments]);

  const fileName = segments[segments.length - 1] || normalizedPath;
  const parentDirPath =
    directorySegments.length > 0
      ? directorySegments[directorySegments.length - 1].path
      : '';

  // Close dropdown whenever active file changes
  useEffect(() => {
    setDropdown(null);
  }, [filePath]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!dropdown) return;

    const handleMouseDown = (ev: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(ev.target as Node)) {
        setDropdown(null);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setDropdown(null);
      }
    };
    const handleResize = () => setDropdown(null);

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [dropdown]);

  const handleCopyPath = () => {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      void navigator.clipboard.writeText(normalizedPath).catch(() => {});
    }
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 1600);
  };

  const canBrowseDirs = Boolean(dirs && onSelectFile);

  const handleOpenDropdown = (
    ev: React.MouseEvent<HTMLButtonElement>,
    triggerKey: string,
    targetDirPath: string
  ) => {
    if (!canBrowseDirs) return;
    ev.stopPropagation();

    if (dropdown?.triggerKey === triggerKey) {
      setDropdown(null);
      return;
    }

    onEnsureDirLoaded?.(targetDirPath);

    const rect = ev.currentTarget.getBoundingClientRect();
    const menuWidth = 240;
    const menuMaxHeight = 280;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8));
    const top = Math.max(
      8,
      Math.min(rect.bottom + 4, window.innerHeight - menuMaxHeight - 8)
    );

    setDropdown({
      dirPath: targetDirPath,
      triggerKey,
      left,
      top,
    });
  };

  const dropdownEntries = useMemo(() => {
    if (!dropdown || !dirs) return [];
    const list = dirs[dropdown.dirPath] || [];
    return [...list].sort((a, b) => {
      if (a.dir !== b.dir) return a.dir ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [dropdown, dirs]);

  const navigateDropdownUp = () => {
    if (!dropdown || !dropdown.dirPath) return;
    const idx = dropdown.dirPath.lastIndexOf('/');
    const parent = idx === -1 ? '' : dropdown.dirPath.slice(0, idx);
    onEnsureDirLoaded?.(parent);
    setDropdown((prev) => (prev ? { ...prev, dirPath: parent } : null));
  };

  return (
    <nav
      aria-label="File path breadcrumb"
      className="shrink-0 h-8 px-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2 text-[11.5px] font-mono select-none"
    >
      <ol className="flex items-center gap-0.5 min-w-0 flex-1 overflow-x-auto">
        {projectName && (
          <li className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={(ev) => handleOpenDropdown(ev, '__root__', '')}
              disabled={!canBrowseDirs}
              aria-haspopup={canBrowseDirs ? 'menu' : undefined}
              aria-expanded={canBrowseDirs ? dropdown?.triggerKey === '__root__' : undefined}
              title={`Project root: ${projectName}`}
              className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-[var(--radius-sm)] transition-colors ${
                dropdown?.triggerKey === '__root__'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : canBrowseDirs
                  ? 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer'
                  : 'text-[var(--text-muted)] cursor-default'
              }`}
            >
              {dropdown?.triggerKey === '__root__' ? (
                <FolderOpen
                  className="w-3 h-3 shrink-0"
                  style={{ color: 'var(--icon-folder-open)' }}
                />
              ) : (
                <Folder
                  className="w-3 h-3 shrink-0"
                  style={{ color: 'var(--icon-folder)' }}
                />
              )}
              <span className={`truncate max-w-[140px] ${NAME_PRIVACY_CLASS}`}>{projectName}</span>
            </button>
          </li>
        )}

        {directorySegments.map((seg, idx) => {
          const isOpen = dropdown?.triggerKey === seg.path;
          const showChevron = Boolean(projectName) || idx > 0;
          return (
            <li key={seg.path} className="flex items-center gap-0.5 shrink-0">
              {showChevron && (
                <ChevronRight
                  className="w-3 h-3 shrink-0 text-[var(--text-muted)] opacity-55"
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                onClick={(ev) => handleOpenDropdown(ev, seg.path, seg.path)}
                disabled={!canBrowseDirs}
                aria-haspopup={canBrowseDirs ? 'menu' : undefined}
                aria-expanded={canBrowseDirs ? isOpen : undefined}
                title={seg.path}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] transition-colors ${
                  isOpen
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : canBrowseDirs
                    ? 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer'
                    : 'text-[var(--text-secondary)] cursor-default'
                }`}
              >
                <span className="truncate max-w-[140px]">{seg.name}</span>
              </button>
            </li>
          );
        })}

        <li className="flex items-center gap-0.5 min-w-0">
          {(Boolean(projectName) || directorySegments.length > 0) && (
            <ChevronRight
              className="w-3 h-3 shrink-0 text-[var(--text-muted)] opacity-55"
              aria-hidden="true"
            />
          )}
          <button
            type="button"
            aria-current="page"
            onClick={(ev) => handleOpenDropdown(ev, '__file__', parentDirPath)}
            disabled={!canBrowseDirs}
            aria-haspopup={canBrowseDirs ? 'menu' : undefined}
            aria-expanded={canBrowseDirs ? dropdown?.triggerKey === '__file__' : undefined}
            title={normalizedPath}
            className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-[var(--radius-sm)] min-w-0 transition-colors ${
              dropdown?.triggerKey === '__file__'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : canBrowseDirs
                ? 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer'
                : 'text-[var(--text-primary)] cursor-default'
            }`}
          >
            {renderFileIcon(normalizedPath, 'w-3.5 h-3.5 shrink-0')}
            <span className="font-medium truncate">{fileName}</span>
            {isDirty && (
              <span
                title="Unsaved changes"
                className="ml-0.5 text-[10px] text-amber-500 font-sans shrink-0"
              >
                ● Unsaved
              </span>
            )}
          </button>
        </li>
      </ol>

      <button
        type="button"
        onClick={handleCopyPath}
        title={copied ? 'Copied relative path!' : `Copy relative path (${normalizedPath})`}
        aria-label="Copy relative file path"
        className={`shrink-0 h-6 px-1.5 rounded-[var(--radius-sm)] inline-flex items-center gap-1 text-[10.5px] font-sans transition-colors ${
          copied
            ? 'text-emerald-500 bg-emerald-500/10'
            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
        }`}
      >
        {copied ? (
          <>
            <Check className="w-3 h-3 text-emerald-500" />
            <span>Copied</span>
          </>
        ) : (
          <Copy className="w-3 h-3" />
        )}
      </button>

      {dropdown && canBrowseDirs && (
        <div
          ref={dropdownRef}
          role="menu"
          aria-label={`Browse ${dropdown.dirPath || projectName || 'project root'}`}
          style={{ left: dropdown.left, top: dropdown.top }}
          className="fixed z-50 w-60 max-h-72 flex flex-col rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-lg text-[11.5px] text-[var(--text-primary)] overflow-hidden"
        >
          <div className="shrink-0 flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60">
            <span
              className="text-[10px] font-mono text-[var(--text-muted)] truncate"
              title={dropdown.dirPath || projectName || '/'}
            >
              {dropdown.dirPath || projectName || '/'}
            </span>
            {dropdown.dirPath && (
              <button
                type="button"
                onClick={navigateDropdownUp}
                title="Parent directory"
                aria-label="Parent directory"
                className="shrink-0 inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[10px] font-sans text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <ArrowUp className="w-2.5 h-2.5" />
                <span>Up</span>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto py-1">
            {dropdownEntries.length === 0 ? (
              <div className="px-2.5 py-2 text-[11px] font-sans text-[var(--text-muted)]">
                No entries loaded
              </div>
            ) : (
              dropdownEntries.map((entry) => {
                const entryPath = dropdown.dirPath
                  ? `${dropdown.dirPath}/${entry.name}`
                  : entry.name;
                const isCurrentFile = !entry.dir && entryPath === normalizedPath;
                return (
                  <button
                    key={entryPath}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      if (entry.dir) {
                        onEnsureDirLoaded?.(entryPath);
                        setDropdown((prev) =>
                          prev ? { ...prev, dirPath: entryPath } : null
                        );
                      } else {
                        onSelectFile?.(entryPath, false);
                        setDropdown(null);
                      }
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left transition-colors ${
                      isCurrentFile
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0 flex-1">
                      {entry.dir ? (
                        <Folder
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: 'var(--icon-folder)' }}
                        />
                      ) : (
                        renderFileIcon(entryPath, 'w-3.5 h-3.5 shrink-0')
                      )}
                      <span className="truncate font-sans">{entry.name}</span>
                    </span>
                    {entry.dir ? (
                      <ChevronRight className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
                    ) : isCurrentFile ? (
                      <Check className="w-3 h-3 shrink-0 text-[var(--accent)]" />
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </nav>
  );
};
