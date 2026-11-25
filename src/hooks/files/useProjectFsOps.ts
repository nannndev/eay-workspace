import React, { useCallback } from 'react';
import { GatewayConfig, GatewayProject } from '../../types/gateway';
import {
  ProjectSearchMatch,
  createProjectDir,
  deleteProjectEntry,
  renameProjectEntry,
  searchProjectFiles,
  writeProjectFile,
} from '../../lib/gateway';
import { OpenEditorFile } from '../../lib/files/fileIcons';

interface UseProjectFsOpsOptions {
  config: GatewayConfig;
  project: GatewayProject | null;
  loadDir: (path: string) => Promise<void>;
  loadGitChanges: () => Promise<void>;
  setOpenFiles: React.Dispatch<React.SetStateAction<OpenEditorFile[]>>;
  setActiveWorkspaceTab: React.Dispatch<React.SetStateAction<'chat' | string>>;
  setError: React.Dispatch<React.SetStateAction<string>>;
  onRenameExpanded?: (fromPath: string, toPath: string) => void;
  onDeleteExpanded?: (deletedPath: string) => void;
}

export function useProjectFsOps({
  config,
  project,
  loadDir,
  loadGitChanges,
  setOpenFiles,
  setActiveWorkspaceTab,
  setError,
  onRenameExpanded,
  onDeleteExpanded,
}: UseProjectFsOpsOptions) {
  const reloadParentOf = useCallback(
    async (relPath: string) => {
      const norm = relPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      const idx = norm.lastIndexOf('/');
      const parent = idx === -1 ? '' : norm.slice(0, idx);
      await loadDir(parent);
      if (parent !== '') void loadDir('');
    },
    [loadDir]
  );

  const createFile = useCallback(
    async (relPath: string): Promise<boolean> => {
      if (!project?.id || !project?.root) return false;
      const clean = relPath.trim().replace(/^\/+/, '');
      if (!clean) return false;
      try {
        await writeProjectFile(config, project.id, clean, '');
        await reloadParentOf(clean);
        void loadGitChanges();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to create file');
        return false;
      }
    },
    [config, project?.id, project?.root, reloadParentOf, loadGitChanges, setError]
  );

  const createFolder = useCallback(
    async (relPath: string): Promise<boolean> => {
      if (!project?.id || !project?.root) return false;
      const clean = relPath.trim().replace(/^\/+/, '');
      if (!clean) return false;
      try {
        await createProjectDir(config, project.id, clean);
        await reloadParentOf(clean);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to create folder');
        return false;
      }
    },
    [config, project?.id, project?.root, reloadParentOf, setError]
  );

  const renameEntry = useCallback(
    async (fromPath: string, toPath: string): Promise<boolean> => {
      if (!project?.id || !project?.root) return false;
      const from = fromPath.trim().replace(/^\/+/, '');
      const to = toPath.trim().replace(/^\/+/, '');
      if (!from || !to || from === to) return false;
      try {
        await renameProjectEntry(config, project.id, from, to);
        const remapPath = (p: string) => {
          if (p === from) return to;
          if (p.startsWith(`${from}/`)) return `${to}${p.slice(from.length)}`;
          return p;
        };
        setOpenFiles((prev) =>
          prev.map((f) => {
            const nextPath = remapPath(f.path);
            return nextPath === f.path ? f : { ...f, path: nextPath };
          })
        );
        setActiveWorkspaceTab((prev) => (prev === 'chat' ? prev : remapPath(prev)));
        onRenameExpanded?.(from, to);
        await reloadParentOf(from);
        await reloadParentOf(to);
        void loadGitChanges();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to rename');
        return false;
      }
    },
    [
      config,
      project?.id,
      project?.root,
      reloadParentOf,
      loadGitChanges,
      setOpenFiles,
      setActiveWorkspaceTab,
      setError,
      onRenameExpanded,
    ]
  );

  const deleteEntry = useCallback(
    async (relPath: string, isDir: boolean): Promise<boolean> => {
      if (!project?.id || !project?.root) return false;
      const clean = relPath.trim().replace(/^\/+/, '');
      if (!clean) return false;
      try {
        await deleteProjectEntry(config, project.id, clean, isDir);
        setOpenFiles((prev) =>
          prev.filter((f) => f.path !== clean && !f.path.startsWith(`${clean}/`))
        );
        setActiveWorkspaceTab((prev) =>
          prev === clean || prev.startsWith(`${clean}/`) ? 'chat' : prev
        );
        if (isDir) {
          onDeleteExpanded?.(clean);
        }
        await reloadParentOf(clean);
        void loadGitChanges();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to delete');
        return false;
      }
    },
    [
      config,
      project?.id,
      project?.root,
      reloadParentOf,
      loadGitChanges,
      setOpenFiles,
      setActiveWorkspaceTab,
      setError,
      onDeleteExpanded,
    ]
  );

  const searchFiles = useCallback(
    async (
      query: string,
      caseInsensitive = true
    ): Promise<{ matches: ProjectSearchMatch[]; truncated: boolean }> => {
      if (!project?.id || !project?.root || !query.trim()) {
        return { matches: [], truncated: false };
      }
      const res = await searchProjectFiles(config, project.id, {
        q: query.trim(),
        caseInsensitive,
        limit: 150,
      });
      return { matches: res.matches || [], truncated: Boolean(res.truncated) };
    },
    [config, project?.id, project?.root]
  );

  return {
    createFile,
    createFolder,
    renameEntry,
    deleteEntry,
    searchFiles,
  };
}
