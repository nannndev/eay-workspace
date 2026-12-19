import { useCallback, useEffect } from 'react';
import type { RefObject } from 'react';
import type { CanvasArtifact, GatewayProject, NavSection, WorkspaceSession } from '../../types/gateway';
import type { ProjectWorkspaceFilesController } from '../files/useProjectWorkspaceFiles';
import type {
  AppPendingGlobalFile,
  AppPendingPrompt,
  AppSetNavSection,
  AppSetState,
  AppWorkspaceSessions,
} from '../../lib/layout/appTypes';

interface UseAppFileActionsOptions {
  navSection: NavSection;
  activeSession: WorkspaceSession;
  activeProject: GatewayProject | null;
  updateActiveSession: AppWorkspaceSessions['updateActiveSession'];
  setActiveProjectId: AppSetState<string | null>;
  setProjectChangesCount: AppSetState<number>;
  pendingGlobalFile: AppPendingGlobalFile;
  setPendingGlobalFile: AppSetState<AppPendingGlobalFile>;
  setPendingPrompt: AppSetState<AppPendingPrompt>;
  setNavSection: AppSetNavSection;
  setShowCanvas: AppSetState<boolean>;
  workspaceFiles: ProjectWorkspaceFilesController;
  skipNextSessionProjectSyncRef: RefObject<boolean>;
}

/** Project selection plus opening project files in the editor, canvas, or chat from anywhere in the App shell. */
export function useAppFileActions({
  navSection,
  activeSession,
  activeProject,
  updateActiveSession,
  setActiveProjectId,
  setProjectChangesCount,
  pendingGlobalFile,
  setPendingGlobalFile,
  setPendingPrompt,
  setNavSection,
  setShowCanvas,
  workspaceFiles,
  skipNextSessionProjectSyncRef,
}: UseAppFileActionsOptions) {
  const selectProject = useCallback(
    (projectId: string | null) => {
      setActiveProjectId(projectId);
      setProjectChangesCount(0);
      if (navSection === 'workspace' && activeSession && activeSession.messages.length === 0) {
        updateActiveSession((prev) => ({ ...prev, projectId }));
      }
    },
    [navSection, activeSession, updateActiveSession]
  );

  // Fulfill cross-project file open requests after activeProject switches over.
  useEffect(() => {
    if (!pendingGlobalFile) return;
    const targetProjectId = pendingGlobalFile.projectId;
    const ready =
      targetProjectId === null || activeProject?.id === targetProjectId;
    if (!ready) return;

    const { path, split } = pendingGlobalFile;
    setPendingGlobalFile(null);
    setNavSection('workspace');
    if (split && workspaceFiles.openFileInSplit) {
      void workspaceFiles.openFileInSplit(path);
    } else {
      void workspaceFiles.openFile(path, { activateTab: true });
    }
  }, [pendingGlobalFile, activeProject?.id, setNavSection, workspaceFiles]);

  const handleGlobalSelectFile = useCallback(
    (projectId: string | null, path: string, options?: { split?: boolean }) => {
      const targetSplit = Boolean(options?.split);
      if (projectId && projectId !== activeProject?.id) {
        if (navSection !== 'workspace') {
          skipNextSessionProjectSyncRef.current = true;
        }
        setActiveProjectId(projectId);
        setProjectChangesCount(0);
        setNavSection('workspace');
        setPendingGlobalFile({ projectId, path, split: targetSplit });
        return;
      }
      setNavSection('workspace');
      if (targetSplit && workspaceFiles.openFileInSplit) {
        void workspaceFiles.openFileInSplit(path);
      } else {
        void workspaceFiles.openFile(path, { activateTab: true });
      }
    },
    [activeProject?.id, navSection, setNavSection, workspaceFiles]
  );

  const openFileInCanvas = useCallback(
    (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => {
      const id = `art_${Math.random().toString(36).slice(2, 9)}`;
      updateActiveSession((prev) => {
        const existing = prev.artifacts.find(
          (a) => a.title === artifact.title && a.content === artifact.content
        );
        if (existing) {
          return { ...prev, activeArtifactId: existing.id };
        }
        const existingByTitle = prev.artifacts.find(
          (a) => a.title.toLowerCase() === artifact.title.toLowerCase()
        );
        if (existingByTitle) {
          const now = Date.now();
          return {
            ...prev,
            artifacts: prev.artifacts.map((a) =>
              a.id === existingByTitle.id ? { ...a, ...artifact, updatedAt: now } : a
            ),
            activeArtifactId: existingByTitle.id,
            updatedAt: now,
          };
        }
        return {
          ...prev,
          artifacts: [...prev.artifacts, { ...artifact, id, updatedAt: Date.now() }],
          activeArtifactId: id,
          updatedAt: Date.now(),
        };
      });
      setNavSection('workspace');
      setShowCanvas(true);
    },
    [updateActiveSession, setNavSection]
  );

  const sendFileToChat = useCallback(
    (payload: { prompt: string; title?: string }) => {
      workspaceFiles.selectWorkspaceTab('chat');
      setNavSection('workspace');
      setPendingPrompt({ id: Date.now(), prompt: payload.prompt });
    },
    [setNavSection, workspaceFiles]
  );
  const consumePendingPrompt = useCallback(() => setPendingPrompt(null), []);

  return {
    selectProject,
    handleGlobalSelectFile,
    openFileInCanvas,
    sendFileToChat,
    consumePendingPrompt,
  };
}
