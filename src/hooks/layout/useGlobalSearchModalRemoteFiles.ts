import React, { useEffect, useMemo } from 'react';
import { GatewayConfig, GatewayProject } from '../../types/gateway';
import { ProjectWorkspaceFilesController } from '../files/useProjectWorkspaceFiles';
import { getProjectFileIndex, getProjectFiles, searchProjectFiles } from '../../lib/gateway';
import {
  GlobalSearchScope,
  RemoteProjectFileHit,
  parseGlobalSearchInput,
} from '../../lib/workspace/search/globalSearch';

export interface GlobalSearchModalRemoteFilesInput {
  isOpen: boolean;
  config: GatewayConfig;
  projects: GatewayProject[];
  activeProjectId: string | null;
  workspaceFiles: ProjectWorkspaceFilesController;
  query: string;
  scope: GlobalSearchScope;
  indexedFileHits: RemoteProjectFileHit[];
  setIndexedFileHits: React.Dispatch<React.SetStateAction<RemoteProjectFileHit[]>>;
  contentFileHits: RemoteProjectFileHit[];
  setContentFileHits: React.Dispatch<React.SetStateAction<RemoteProjectFileHit[]>>;
  setIndexingProjects: React.Dispatch<React.SetStateAction<boolean>>;
  setSearchingRemote: React.Dispatch<React.SetStateAction<boolean>>;
}

/**
 * Background project file indexing + debounced cross-project content search for GlobalSearchModal.
 * State lives in the modal (its open-reset effect clears it); this hook owns the effects.
 */
export function useGlobalSearchModalRemoteFiles({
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
}: GlobalSearchModalRemoteFilesInput) {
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

  return { effectiveScope, effectiveQuery, remoteFileHits };
}
