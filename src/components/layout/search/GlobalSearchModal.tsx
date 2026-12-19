import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Cloud,
  Columns2,
  CornerDownLeft,
  ExternalLink,
  FileCode2,
  GitBranch,
  Loader2,
  MessageSquare,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  GatewayConfig,
  GatewayProject,
  GatewaySessionSummary,
  WorkspaceSession,
} from '../../../types/gateway';
import { AppearancePreferences } from '../../../types/theme';
import { ProjectWorkspaceFilesController } from '../../../hooks/files/useProjectWorkspaceFiles';
import { getProjectFileIndex, getProjectFiles, searchProjectFiles } from '../../../lib/gateway';
import { getFileExtensionAccent, renderFileIcon } from '../../../lib/files/fileIcons';
import { isMacPlatform } from '../../../lib/workspace/keyboardShortcuts';
import {
  GLOBAL_SEARCH_SCOPES,
  GlobalSearchResultItem,
  GlobalSearchScope,
  RemoteProjectFileHit,
  buildGlobalSearchCatalog,
  filterAndGroupGlobalSearch,
  loadRecentGlobalSearchIds,
  parseGlobalSearchInput,
  saveRecentGlobalSearchId,
  splitHighlightSegments,
} from '../../../lib/workspace/search/globalSearch';
import { NAME_PRIVACY_CLASS } from '../../../lib/ui/privacy';
import { ProjectIcon } from '../../projects/ProjectIcon';

export interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: GatewayConfig;
  projects: GatewayProject[];
  activeProjectId: string | null;
  sessions: WorkspaceSession[];
  activeSessionId: string;
  gatewaySessions: GatewaySessionSummary[];
  workspaceFiles: ProjectWorkspaceFilesController;
  appearance: AppearancePreferences;
  onSelectFile: (projectId: string | null, path: string, options?: { split?: boolean }) => void;
  onSelectProject: (projectId: string) => void;
  onOpenProjectDetails: (projectId: string) => void;
  onSelectSession: (projectId: string | null, sessionId: string) => void;
  onOpenGatewaySession: (summary: GatewaySessionSummary) => void;
}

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

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  config,
  projects,
  activeProjectId,
  sessions,
  activeSessionId,
  gatewaySessions,
  workspaceFiles,
  appearance,
  onSelectFile,
  onSelectProject,
  onOpenProjectDetails,
  onSelectSession,
  onOpenGatewaySession,
}) => {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<GlobalSearchScope>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentGlobalSearchIds());
  const [indexedFileHits, setIndexedFileHits] = useState<RemoteProjectFileHit[]>([]);
  const [contentFileHits, setContentFileHits] = useState<RemoteProjectFileHit[]>([]);
  const [indexingProjects, setIndexingProjects] = useState(false);
  const [searchingRemote, setSearchingRemote] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const ignoreMouseUntilMoveRef = useRef(false);
  const isMac = useMemo(() => isMacPlatform(), []);

  // Reset search state on open and focus input
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setScope('all');
      setSelectedIndex(0);
      setContentFileHits([]);
      setRecentIds(loadRecentGlobalSearchIds());
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [isOpen]);

  const projectById = useMemo(() => {
    const map = new Map<string, GatewayProject>();
    for (const p of projects) map.set(p.id, p);
    return map;
  }, [projects]);

  // Prioritize active project first when indexing workspace projects with roots
  const searchableProjects = useMemo(() => {
    const withRoot = projects.filter((p) => Boolean(p.root?.trim()));
    return [...withRoot]
      .sort((a, b) => Number(b.id === activeProjectId) - Number(a.id === activeProjectId))
      .slice(0, 6);
  }, [projects, activeProjectId]);

  // Background file-index load across gateway projects on open so nested & cross-project files match instantly
  useEffect(() => {
    if (!isOpen || searchableProjects.length === 0) {
      setIndexedFileHits([]);
      setIndexingProjects(false);
      return;
    }

    let cancelled = false;
    setIndexingProjects(true);

    void Promise.all(
      searchableProjects.map(async (project): Promise<RemoteProjectFileHit[]> => {
        try {
          const paths = await getProjectFileIndex(config, project.id);
          if (paths.length > 0) {
            return paths.slice(0, 250).map((path) => ({
              projectId: project.id,
              projectName: project.name,
              path,
            }));
          }
          // Fallback to root directory listing when gateway does not expose /files/index
          const rootListing = await getProjectFiles(config, project.id, '');
          const entries = Array.isArray(rootListing?.entries) ? rootListing.entries : [];
          return entries
            .filter((entry) => !entry.dir)
            .slice(0, 80)
            .map((entry) => ({
              projectId: project.id,
              projectName: project.name,
              path: entry.name,
            }));
        } catch {
          return [];
        }
      })
    ).then((batches) => {
      if (cancelled) return;
      setIndexedFileHits(batches.flat());
      setIndexingProjects(false);
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen, config, searchableProjects]);

  const { effectiveScope, effectiveQuery } = useMemo(
    () => parseGlobalSearchInput(query, scope),
    [query, scope]
  );

  // Debounced live file content/path search across active & other gateway projects
  useEffect(() => {
    if (!isOpen) return;
    if (effectiveScope !== 'all' && effectiveScope !== 'files') {
      setContentFileHits([]);
      setSearchingRemote(false);
      return;
    }
    if (effectiveQuery.length < 2) {
      setContentFileHits([]);
      setSearchingRemote(false);
      return;
    }

    let cancelled = false;
    setSearchingRemote(true);

    const timer = window.setTimeout(async () => {
      try {
        const tasks: Array<Promise<RemoteProjectFileHit[]>> = [];

        // Active project or local folder search
        if (workspaceFiles.searchFiles) {
          const activeProj = projects.find((p) => p.id === activeProjectId);
          const projId = workspaceFiles.isLocalMode ? null : activeProjectId;
          const projName = workspaceFiles.isLocalMode
            ? workspaceFiles.displayTitle || 'Local Folder'
            : activeProj?.name || workspaceFiles.displayTitle || 'Workspace';

          tasks.push(
            workspaceFiles
              .searchFiles(effectiveQuery, true)
              .then((res) => {
                if (!res?.matches?.length) return [];
                const seen = new Set<string>();
                const out: RemoteProjectFileHit[] = [];
                for (const m of res.matches) {
                  if (seen.has(m.path)) continue;
                  seen.add(m.path);
                  out.push({
                    projectId: projId,
                    projectName: projName,
                    path: m.path,
                    snippet: m.text?.trim().slice(0, 110),
                    line: m.line,
                  });
                  if (out.length >= 20) break;
                }
                return out;
              })
              .catch(() => [])
          );
        }

        // Cross-project search on other gateway projects
        const otherProjects = searchableProjects.filter((p) => p.id !== activeProjectId).slice(0, 4);
        for (const proj of otherProjects) {
          tasks.push(
            searchProjectFiles(config, proj.id, {
              q: effectiveQuery,
              caseInsensitive: true,
              limit: 15,
            })
              .then((res) => {
                if (!res?.matches?.length) return [];
                const seen = new Set<string>();
                const out: RemoteProjectFileHit[] = [];
                for (const m of res.matches) {
                  if (seen.has(m.path)) continue;
                  seen.add(m.path);
                  out.push({
                    projectId: proj.id,
                    projectName: proj.name,
                    path: m.path,
                    snippet: m.text?.trim().slice(0, 110),
                    line: m.line,
                  });
                  if (out.length >= 10) break;
                }
                return out;
              })
              .catch(() => [])
          );
        }

        const results = await Promise.all(tasks);
        if (cancelled) return;
        setContentFileHits(results.flat());
      } finally {
        if (!cancelled) setSearchingRemote(false);
      }
    }, 160);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    isOpen,
    effectiveScope,
    effectiveQuery,
    config,
    projects,
    activeProjectId,
    searchableProjects,
    workspaceFiles,
  ]);

  const remoteFileHits = useMemo(() => {
    if (contentFileHits.length === 0) return indexedFileHits;
    if (indexedFileHits.length === 0) return contentFileHits;
    // Place content hits first so snippets attach to indexed paths cleanly
    return [...contentFileHits, ...indexedFileHits];
  }, [contentFileHits, indexedFileHits]);

  const catalog = useMemo(
    () =>
      buildGlobalSearchCatalog({
        projects,
        activeProjectId,
        sessions,
        activeSessionId,
        gatewaySessions,
        openFiles: workspaceFiles.openFiles,
        activeProjectDirs: workspaceFiles.dirs,
        activeFilesTitle: workspaceFiles.displayTitle,
        isLocalFilesMode: workspaceFiles.isLocalMode,
        remoteFileHits,
        query: effectiveQuery,
      }),
    [
      projects,
      activeProjectId,
      sessions,
      activeSessionId,
      gatewaySessions,
      workspaceFiles.openFiles,
      workspaceFiles.dirs,
      workspaceFiles.displayTitle,
      workspaceFiles.isLocalMode,
      remoteFileHits,
      effectiveQuery,
    ]
  );

  const { grouped, flatList, counts } = useMemo(
    () =>
      filterAndGroupGlobalSearch(catalog, {
        scope: effectiveScope,
        query: effectiveQuery,
        recentIds,
      }),
    [catalog, effectiveScope, effectiveQuery, recentIds]
  );

  // Keep selection valid as results change
  useEffect(() => {
    setSelectedIndex((prev) => {
      if (flatList.length === 0) return 0;
      return Math.min(prev, flatList.length - 1);
    });
  }, [flatList.length]);

  // Keep highlighted row scrolled into view
  useEffect(() => {
    if (!isOpen) return;
    const node = itemRefs.current.get(selectedIndex);
    node?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedIndex, isOpen]);

  const activateItem = (item: GlobalSearchResultItem, secondary = false) => {
    setRecentIds(saveRecentGlobalSearchId(item.id));
    onClose();

    if (item.kind === 'file' && item.filePath) {
      onSelectFile(item.projectId ?? null, item.filePath, { split: secondary });
      return;
    }

    if (item.kind === 'project' && item.projectId) {
      if (secondary) {
        onOpenProjectDetails(item.projectId);
      } else {
        onSelectProject(item.projectId);
      }
      return;
    }

    if (item.kind === 'session') {
      if (item.gatewaySession) {
        onOpenGatewaySession(item.gatewaySession);
      } else if (item.sessionId) {
        onSelectSession(item.projectId ?? null, item.sessionId);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      ignoreMouseUntilMoveRef.current = true;
      setSelectedIndex((prev) => (flatList.length === 0 ? 0 : (prev + 1) % flatList.length));
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      ignoreMouseUntilMoveRef.current = true;
      setSelectedIndex((prev) =>
        flatList.length === 0 ? 0 : (prev - 1 + flatList.length) % flatList.length
      );
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const idx = GLOBAL_SEARCH_SCOPES.findIndex((s) => s.id === scope);
      const next = e.shiftKey
        ? GLOBAL_SEARCH_SCOPES[(idx - 1 + GLOBAL_SEARCH_SCOPES.length) % GLOBAL_SEARCH_SCOPES.length]
        : GLOBAL_SEARCH_SCOPES[(idx + 1) % GLOBAL_SEARCH_SCOPES.length];
      setScope(next.id);
      setSelectedIndex(0);
      return;
    }

    if (e.key === 'Backspace' && query === '' && scope !== 'all') {
      e.preventDefault();
      setScope('all');
      setSelectedIndex(0);
      return;
    }

    if (e.key === 'Enter' && flatList[selectedIndex]) {
      e.preventDefault();
      activateItem(flatList[selectedIndex], e.shiftKey);
    }
  };

  const modalTransition =
    appearance.motionPreset === 'reduced'
      ? { duration: 0.01 }
      : appearance.motionPreset === 'snappy'
      ? { type: 'spring' as const, stiffness: 520, damping: 38, mass: 0.75 }
      : { type: 'spring' as const, stiffness: 400, damping: 32, mass: 0.85 };

  const shortcutHint = isMac ? '⌘⇧P' : 'Ctrl+Shift+P';
  const isBusy = indexingProjects || searchingRemote;

  let runningIndex = 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="global-search-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: appearance.motionPreset === 'reduced' ? 0.01 : 0.14 }}
          onClick={onClose}
          onMouseMove={() => {
            ignoreMouseUntilMoveRef.current = false;
          }}
          className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-black/65 backdrop-blur-[3px]"
        >
          <motion.div
            key="global-search-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Global Workspace Search"
            initial={{ opacity: 0, scale: 0.97, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={modalTransition}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            className="w-full max-w-[680px] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header Input */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
              {isBusy ? (
                <Loader2 className="w-4 h-4 text-[var(--accent)] shrink-0 animate-spin" />
              ) : appearance.interfaceMode === 'terminal' ? (
                <span className="font-mono text-sm font-semibold text-[var(--accent)] shrink-0 select-none">
                  /
                </span>
              ) : (
                <Search className="w-4 h-4 text-[var(--accent)] shrink-0" />
              )}
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                placeholder="Search any file, project, or session across workspace... (~ # /)"
                className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSelectedIndex(0);
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-1.5 py-0.5 rounded-[var(--radius-sm)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              )}
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)]">
                {shortcutHint}
              </kbd>
            </div>

            {/* Scope Filter Bar */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Search scope">
                {GLOBAL_SEARCH_SCOPES.map((s) => {
                  const active = effectiveScope === s.id;
                  const count = counts[s.id];
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setScope(s.id);
                        setSelectedIndex(0);
                        inputRef.current?.focus();
                      }}
                      className={`relative px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="global-search-scope-active"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-strong)]"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        {s.prefix && (
                          <span className="font-mono text-[10px] text-[var(--accent)]">
                            {s.prefix}
                          </span>
                        )}
                        <span>{s.label}</span>
                        <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                          {count}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums shrink-0 pr-1">
                {flatList.length} shown
              </span>
            </div>

            {/* Results List */}
            <div className="max-h-[56vh] overflow-y-auto p-2 space-y-3">
              {grouped.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-2">
                  <Sparkles className="w-5 h-5 mx-auto text-[var(--text-muted)] opacity-70" />
                  <div className="text-sm font-medium text-[var(--text-primary)]">
                    No matching files, projects, or sessions
                  </div>
                  <div className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
                    Try a filename, folder path, project name, session title, or a phrase from chat or code.
                  </div>
                </div>
              ) : (
                grouped.map((group) => (
                  <div key={group.label} className="space-y-0.5">
                    <div className="px-2.5 py-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <span>{group.label}</span>
                      <span className="font-mono font-normal opacity-75">{group.items.length}</span>
                    </div>

                    {group.items.map((item) => {
                      const itemIndex = runningIndex++;
                      const isSelected = itemIndex === selectedIndex;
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
                          key={`${group.label}-${item.id}`}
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
                    })}
                  </div>
                ))
              )}
            </div>

            {/* Footer Keyboard Hints */}
            <div className="px-4 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between gap-4 text-[11px] text-[var(--text-muted)]">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="inline-flex items-center gap-1">
                  <kbd className="px-1 py-0.5 font-mono text-[10px] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)]">
                    ↑↓
                  </kbd>
                  <span>Navigate</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="px-1 py-0.5 font-mono text-[10px] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)]">
                    ↵
                  </kbd>
                  <span>Open</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="px-1 py-0.5 font-mono text-[10px] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)]">
                    ⇧↵
                  </kbd>
                  <span>Split / Details</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="px-1 py-0.5 font-mono text-[10px] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)]">
                    Tab
                  </kbd>
                  <span>Scope</span>
                </span>
              </div>
              <span className="font-mono text-[10px] hidden sm:inline">
                ~ files · # projects · / sessions
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
