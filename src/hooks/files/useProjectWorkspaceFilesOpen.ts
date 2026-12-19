import { useCallback } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { GatewayConfig, GatewayProject } from '../../types/gateway';
import {
  ProjectChangeRecord,
  fetchProjectBinaryDataUrl,
  getProjectFileDiff,
  getProjectFiles,
} from '../../lib/gateway';
import {
  OpenEditorFile,
  getFileMimeType,
  isBinaryPreviewFile,
} from '../../lib/files/fileIcons';
import {
  FileViewMode,
  MAX_LOCAL_BINARY_BYTES,
  MAX_LOCAL_TEXT_BYTES,
  defaultViewModeForPath,
  readFileAsDataUrl,
} from './workspaceFileHelpers';

interface UseProjectWorkspaceFilesOpenOptions {
  config: GatewayConfig;
  project: GatewayProject | null;
  isLocalMode: boolean;
  openFiles: OpenEditorFile[];
  changeByPath: Map<string, ProjectChangeRecord>;
  onActivateFileTab?: () => void;
  loadGitChanges: () => Promise<void>;
  localFilesMapRef: RefObject<Map<string, File>>;
  baselinesRef: RefObject<Map<string, string>>;
  diskCacheRef: RefObject<Map<string, string>>;
  setOpenFiles: Dispatch<SetStateAction<OpenEditorFile[]>>;
  setActiveWorkspaceTab: Dispatch<SetStateAction<'chat' | string>>;
  setSplitFilePath: Dispatch<SetStateAction<string | null>>;
  setPeekFilePath: Dispatch<SetStateAction<string | null>>;
  setFileViewModes: Dispatch<SetStateAction<Record<string, FileViewMode>>>;
  setDiskSnapshotVersion: Dispatch<SetStateAction<number>>;
}

/** Opening, loading and reloading editor files (local folder or gateway project). */
export function useProjectWorkspaceFilesOpen({
  config,
  project,
  isLocalMode,
  openFiles,
  changeByPath,
  onActivateFileTab,
  loadGitChanges,
  localFilesMapRef,
  baselinesRef,
  diskCacheRef,
  setOpenFiles,
  setActiveWorkspaceTab,
  setSplitFilePath,
  setPeekFilePath,
  setFileViewModes,
  setDiskSnapshotVersion,
}: UseProjectWorkspaceFilesOpenOptions) {
  const setFileViewMode = useCallback((path: string, mode: FileViewMode) => {
    setFileViewModes((prev) => ({ ...prev, [path]: mode }));
  }, []);

  const openFile = useCallback(
    async (path: string, options?: { preferDiff?: boolean; activateTab?: boolean }) => {
      const preferDiff = Boolean(options?.preferDiff);
      const activateTab = options?.activateTab !== false;
      const isBinary = isBinaryPreviewFile(path);
      const mimeType = getFileMimeType(path);

      if (!activateTab) {
        setPeekFilePath(path);
      } else {
        setPeekFilePath((prev) => (prev === path ? null : prev));
        setSplitFilePath((prev) => (prev === path ? null : prev));
      }
      setFileViewModes((prev) => {
        const nextMode: FileViewMode =
          preferDiff && !isBinary
            ? 'diff'
            : options?.preferDiff === false
              ? prev[path] && prev[path] !== 'diff'
                ? prev[path]
                : defaultViewModeForPath(path, false)
              : prev[path] || defaultViewModeForPath(path, false);
        return {
          ...prev,
          [path]: nextMode,
        };
      });

      if (activateTab) {
        setActiveWorkspaceTab(path);
        onActivateFileTab?.();
      }

      const existing = openFiles.find((f) => f.path === path);
      if (existing && !existing.error) {
        if (!isBinary && !isLocalMode && project?.id && preferDiff && !existing.patch) {
          const diffData = await getProjectFileDiff(config, project.id, path);
          if (diffData) {
            setOpenFiles((prev) =>
              prev.map((f) =>
                f.path === path
                  ? {
                      ...f,
                      patch: diffData.diff ?? f.patch,
                      baselineContent: diffData.original ?? f.baselineContent,
                    }
                  : f
              )
            );
          }
        }
        return;
      }

      const changeRec = changeByPath.get(path);

      setOpenFiles((prev) => {
        if (prev.some((f) => f.path === path)) {
          return prev.map((f) =>
            f.path === path ? { ...f, loading: true, error: undefined, isBinary, mimeType } : f
          );
        }
        return [
          ...prev,
          {
            path,
            baselineContent: changeRec?.original ?? '',
            diskContent: '',
            draftContent: '',
            isBinary,
            mimeType,
            loading: true,
            patch: changeRec?.diff,
            changeSource: changeRec?.source,
            agentName: changeRec?.agent,
          },
        ];
      });

      if (isLocalMode) {
        const localFile = localFilesMapRef.current.get(path);
        if (!localFile) {
          setOpenFiles((prev) =>
            prev.map((f) =>
              f.path === path ? { ...f, loading: false, error: 'File not found in selected folder' } : f
            )
          );
          return;
        }
        try {
          if (isBinary) {
            if (localFile.size > MAX_LOCAL_BINARY_BYTES) {
              setOpenFiles((prev) =>
                prev.map((f) =>
                  f.path === path
                    ? {
                        ...f,
                        loading: false,
                        size: localFile.size,
                        error: `File is too large for inline preview (${(localFile.size / (1024 * 1024)).toFixed(1)} MB, limit 15 MB).`,
                      }
                    : f
                )
              );
              return;
            }
            const dataUrl = await readFileAsDataUrl(localFile);
            setOpenFiles((prev) =>
              prev.map((f) =>
                f.path === path
                  ? {
                      ...f,
                      dataUrl,
                      mimeType: localFile.type || mimeType,
                      isBinary: true,
                      size: localFile.size,
                      loading: false,
                      error: undefined,
                    }
                  : f
              )
            );
            return;
          }

          const truncated = localFile.size > MAX_LOCAL_TEXT_BYTES;
          const content = truncated
            ? await localFile.slice(0, MAX_LOCAL_TEXT_BYTES).text()
            : await localFile.text();
          if (!baselinesRef.current.has(path)) {
            baselinesRef.current.set(path, content);
          }
          diskCacheRef.current.set(path, content);
          setDiskSnapshotVersion((v) => v + 1);

          setOpenFiles((prev) =>
            prev.map((f) =>
              f.path === path
                ? {
                    ...f,
                    baselineContent: baselinesRef.current.get(path) ?? content,
                    diskContent: content,
                    draftContent: content,
                    mimeType: localFile.type || mimeType,
                    isBinary: false,
                    size: localFile.size,
                    truncated,
                    loading: false,
                    error: undefined,
                  }
                : f
            )
          );
        } catch (err) {
          setOpenFiles((prev) =>
            prev.map((f) =>
              f.path === path
                ? { ...f, loading: false, error: err instanceof Error ? err.message : 'Read error' }
                : f
            )
          );
        }
        return;
      }

      if (!project?.id) {
        setOpenFiles((prev) =>
          prev.map((f) =>
            f.path === path
              ? {
                  ...f,
                  baselineContent: changeRec?.original ?? '',
                  diskContent: changeRec?.modified ?? '',
                  draftContent: changeRec?.modified ?? '',
                  patch: changeRec?.diff,
                  loading: false,
                  error:
                    changeRec?.diff || changeRec?.modified
                      ? undefined
                      : 'No gateway project active',
                }
              : f
          )
        );
        return;
      }

      if (isBinary) {
        const bin = await fetchProjectBinaryDataUrl(config, project.id, path, mimeType);
        setOpenFiles((prev) =>
          prev.map((f) =>
            f.path === path
              ? {
                  ...f,
                  dataUrl: bin.dataUrl,
                  size: bin.size,
                  mimeType,
                  isBinary: true,
                  loading: false,
                  error: bin.dataUrl ? undefined : bin.error,
                }
              : f
          )
        );
        return;
      }

      try {
        const [fileRes, diffRes] = await Promise.all([
          getProjectFiles(config, project.id, path),
          preferDiff || changeRec?.source === 'git'
            ? getProjectFileDiff(config, project.id, path)
            : Promise.resolve(null),
        ]);

        const content = fileRes.content ?? '';
        if (!baselinesRef.current.has(path)) {
          baselinesRef.current.set(path, diffRes?.original ?? changeRec?.original ?? content);
        }
        diskCacheRef.current.set(path, content);
        setDiskSnapshotVersion((v) => v + 1);

        const baseline =
          diffRes?.original ??
          changeRec?.original ??
          baselinesRef.current.get(path) ??
          content;

        setOpenFiles((prev) =>
          prev.map((f) =>
            f.path === path
              ? {
                  ...f,
                  baselineContent: baseline,
                  diskContent: content,
                  draftContent: content,
                  dataUrl: fileRes.data_url,
                  mimeType: fileRes.mime_type || mimeType,
                  isBinary: false,
                  size: fileRes.size,
                  truncated: fileRes.truncated,
                  loading: false,
                  error: undefined,
                  patch: diffRes?.diff ?? changeRec?.diff ?? f.patch,
                  changeSource: changeRec?.source ?? f.changeSource,
                  agentName: changeRec?.agent ?? f.agentName,
                }
              : f
          )
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Cannot read file';
        if (changeRec?.diff || changeRec?.original) {
          setOpenFiles((prev) =>
            prev.map((f) =>
              f.path === path
                ? {
                    ...f,
                    baselineContent: changeRec.original ?? '',
                    diskContent: changeRec.modified ?? '',
                    draftContent: changeRec.modified ?? '',
                    loading: false,
                    error: undefined,
                    patch: changeRec.diff,
                  }
                : f
            )
          );
          return;
        }
        setOpenFiles((prev) =>
          prev.map((f) => (f.path === path ? { ...f, loading: false, error: msg } : f))
        );
      }
    },
    [config, project?.id, isLocalMode, openFiles, changeByPath, onActivateFileTab]
  );

  const reloadFile = useCallback(
    async (path: string) => {
      const isBinary = isBinaryPreviewFile(path);
      const mimeType = getFileMimeType(path);

      if (isLocalMode) {
        const localFile = localFilesMapRef.current.get(path);
        if (!localFile) return;
        if (isBinary) {
          const dataUrl = await readFileAsDataUrl(localFile);
          setOpenFiles((prev) =>
            prev.map((f) =>
              f.path === path ? { ...f, dataUrl, size: localFile.size, error: undefined } : f
            )
          );
          return;
        }
        const content = await localFile.text();
        diskCacheRef.current.set(path, content);
        setDiskSnapshotVersion((v) => v + 1);
        setOpenFiles((prev) =>
          prev.map((f) => {
            if (f.path !== path) return f;
            const wasClean = f.draftContent === f.diskContent;
            return {
              ...f,
              diskContent: content,
              draftContent: wasClean ? content : f.draftContent,
              error: undefined,
            };
          })
        );
        return;
      }

      if (!project?.id) return;
      if (isBinary) {
        const bin = await fetchProjectBinaryDataUrl(config, project.id, path, mimeType);
        setOpenFiles((prev) =>
          prev.map((f) =>
            f.path === path
              ? { ...f, dataUrl: bin.dataUrl, size: bin.size, error: bin.dataUrl ? undefined : bin.error }
              : f
          )
        );
        return;
      }

      try {
        const [fileRes, diffRes] = await Promise.all([
          getProjectFiles(config, project.id, path),
          getProjectFileDiff(config, project.id, path),
        ]);
        const content = fileRes.content ?? '';
        if (!baselinesRef.current.has(path)) {
          baselinesRef.current.set(path, diffRes?.original ?? content);
        }
        diskCacheRef.current.set(path, content);
        setDiskSnapshotVersion((v) => v + 1);

        setOpenFiles((prev) =>
          prev.map((f) => {
            if (f.path !== path) return f;
            const wasClean = f.draftContent === f.diskContent;
            return {
              ...f,
              baselineContent: diffRes?.original ?? f.baselineContent,
              diskContent: content,
              draftContent: wasClean ? content : f.draftContent,
              size: fileRes.size,
              truncated: fileRes.truncated,
              loading: false,
              error: undefined,
              patch: diffRes?.diff ?? f.patch,
            };
          })
        );
        void loadGitChanges();
      } catch (err) {
        setOpenFiles((prev) =>
          prev.map((f) =>
            f.path === path
              ? { ...f, error: err instanceof Error ? err.message : 'Reload failed' }
              : f
          )
        );
      }
    },
    [config, project?.id, isLocalMode, loadGitChanges]
  );

  return { setFileViewMode, openFile, reloadFile };
}
