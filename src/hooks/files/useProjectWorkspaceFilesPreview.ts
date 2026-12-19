import { useCallback } from 'react';
import type { RefObject } from 'react';
import type { GatewayConfig, GatewayProject } from '../../types/gateway';
import {
  ProjectChangeRecord,
  fetchProjectBinaryDataUrl,
  getProjectFiles,
} from '../../lib/gateway';
import { getFileMimeType, isBinaryPreviewFile } from '../../lib/files/fileIcons';
import { MAX_LOCAL_BINARY_BYTES, readFileAsDataUrl } from './workspaceFileHelpers';
import type {
  FileQuickLookData,
  ProjectFilesLatestState,
} from '../../lib/files/projectWorkspaceFilesTypes';

interface UseProjectWorkspaceFilesPreviewOptions {
  config: GatewayConfig;
  project: GatewayProject | null;
  isLocalMode: boolean;
  changeByPath: Map<string, ProjectChangeRecord>;
  latestStateRef: RefObject<ProjectFilesLatestState>;
  quickLookCacheRef: RefObject<Map<string, FileQuickLookData>>;
  localFilesMapRef: RefObject<Map<string, File>>;
}

/** Quick Look preview reader (open tab → cache → local folder → gateway). */
export function useProjectWorkspaceFilesPreview({
  config,
  project,
  isLocalMode,
  changeByPath,
  latestStateRef,
  quickLookCacheRef,
  localFilesMapRef,
}: UseProjectWorkspaceFilesPreviewOptions) {
  const readFilePreview = useCallback(
    async (path: string): Promise<FileQuickLookData> => {
      const isBinary = isBinaryPreviewFile(path);
      const mimeType = getFileMimeType(path);

      // 1. Prefer an already-open tab so unsaved edits appear live without extra I/O
      const openTab = latestStateRef.current.openFiles.find((f) => f.path === path);
      if (openTab && !openTab.loading && (!openTab.error || openTab.dataUrl)) {
        return {
          path,
          content: openTab.draftContent,
          dataUrl: openTab.dataUrl,
          mimeType: openTab.mimeType || mimeType,
          isBinary: Boolean(openTab.isBinary),
          size: openTab.size,
          truncated: openTab.truncated,
          error: openTab.error,
        };
      }

      // 2. Return cached preview if available
      const cached = quickLookCacheRef.current.get(path);
      if (cached) return cached;

      const storeCache = (entry: FileQuickLookData): FileQuickLookData => {
        if (quickLookCacheRef.current.size >= 40) {
          const oldestKey = quickLookCacheRef.current.keys().next().value;
          if (oldestKey !== undefined) quickLookCacheRef.current.delete(oldestKey);
        }
        quickLookCacheRef.current.set(path, entry);
        return entry;
      };

      const changeRec = changeByPath.get(path);
      const MAX_QUICK_LOOK_BYTES = 32 * 1024;

      // 3. Local browser folder mode
      if (isLocalMode) {
        const localFile = localFilesMapRef.current.get(path);
        if (!localFile) {
          return {
            path,
            content: changeRec?.diff || changeRec?.original || '',
            mimeType,
            isBinary,
            error: changeRec?.diff || changeRec?.original ? undefined : 'File not found in selected folder',
          };
        }
        try {
          if (isBinary) {
            if (localFile.size > MAX_LOCAL_BINARY_BYTES) {
              return storeCache({
                path,
                content: '',
                mimeType: localFile.type || mimeType,
                isBinary: true,
                size: localFile.size,
                error: `File too large for quick preview (${(localFile.size / (1024 * 1024)).toFixed(1)} MB)`,
              });
            }
            const dataUrl = await readFileAsDataUrl(localFile);
            return storeCache({
              path,
              content: '',
              dataUrl,
              mimeType: localFile.type || mimeType,
              isBinary: true,
              size: localFile.size,
            });
          }
          const truncated = localFile.size > MAX_QUICK_LOOK_BYTES;
          const content = truncated
            ? await localFile.slice(0, MAX_QUICK_LOOK_BYTES).text()
            : await localFile.text();
          return storeCache({
            path,
            content,
            mimeType: localFile.type || mimeType,
            isBinary: false,
            size: localFile.size,
            truncated,
          });
        } catch (err) {
          return {
            path,
            content: '',
            mimeType,
            isBinary,
            error: err instanceof Error ? err.message : 'Unable to read file',
          };
        }
      }

      // 4. Gateway project mode
      if (!project?.id) {
        return {
          path,
          content: changeRec?.modified || changeRec?.original || changeRec?.diff || '',
          mimeType,
          isBinary,
          error:
            changeRec?.modified || changeRec?.original || changeRec?.diff
              ? undefined
              : 'No gateway project active',
        };
      }

      if (isBinary) {
        const bin = await fetchProjectBinaryDataUrl(config, project.id, path, mimeType);
        return storeCache({
          path,
          content: '',
          dataUrl: bin.dataUrl,
          mimeType,
          isBinary: true,
          size: bin.size,
          error: bin.dataUrl ? undefined : bin.error,
        });
      }

      try {
        const fileRes = await getProjectFiles(config, project.id, path);
        return storeCache({
          path,
          content: fileRes.content ?? '',
          dataUrl: fileRes.data_url,
          mimeType: fileRes.mime_type || mimeType,
          isBinary: false,
          size: fileRes.size,
          truncated: fileRes.truncated,
        });
      } catch (err) {
        if (changeRec?.diff || changeRec?.original) {
          return {
            path,
            content: changeRec.original || changeRec.diff || '',
            mimeType,
            isBinary: false,
          };
        }
        return {
          path,
          content: '',
          mimeType,
          isBinary: false,
          error: err instanceof Error ? err.message : 'Unable to preview file',
        };
      }
    },
    [config, project?.id, isLocalMode, changeByPath]
  );

  return { readFilePreview };
}
