import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, Search, Sparkles, X } from 'lucide-react';
import {
  GatewayConfig,
  GatewayProject,
  GatewaySessionSummary,
  WorkspaceSession,
} from '../../../types/gateway';
import { AppearancePreferences } from '../../../types/theme';
import { ProjectWorkspaceFilesController } from '../../../hooks/files/useProjectWorkspaceFiles';
import { useGlobalSearchModalRemoteFiles } from '../../../hooks/layout/useGlobalSearchModalRemoteFiles';
import { isMacPlatform } from '../../../lib/workspace/keyboardShortcuts';
import {
  GLOBAL_SEARCH_SCOPES,
  GlobalSearchResultItem,
  GlobalSearchScope,
  RemoteProjectFileHit,
  buildGlobalSearchCatalog,
  filterAndGroupGlobalSearch,
  loadRecentGlobalSearchIds,
  saveRecentGlobalSearchId,
} from '../../../lib/workspace/search/globalSearch';
import { GlobalSearchModalResultItem } from './GlobalSearchModalResultItem';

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

  const { effectiveScope, effectiveQuery, remoteFileHits } = useGlobalSearchModalRemoteFiles({
    isOpen,
    config,
    projects,
    activeProjectId,
    workspaceFiles,
    query,
    scope,
    indexedFileHits,
    setIndexedFileHits,
    contentFileHits,
    setContentFileHits,
    setIndexingProjects,
    setSearchingRemote,
  });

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

                      return (
                        <GlobalSearchModalResultItem
                          key={`${group.label}-${item.id}`}
                          item={item}
                          itemIndex={itemIndex}
                          isSelected={isSelected}
                          projects={projects}
                          projectById={projectById}
                          config={config}
                          effectiveQuery={effectiveQuery}
                          itemRefs={itemRefs}
                          ignoreMouseUntilMoveRef={ignoreMouseUntilMoveRef}
                          setSelectedIndex={setSelectedIndex}
                          activateItem={activateItem}
                        />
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
