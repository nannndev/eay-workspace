import { useCallback, useEffect, useState } from 'react';
import { GatewayConfig, GatewayProject } from '../../types/gateway';
import {
  ProjectChangeRecord,
  ProjectGitActionType,
  ProjectGitBranch,
  ProjectGitCommit,
  generateAiCommitMessage,
  getProjectGitStatus,
  runProjectGitAction,
} from '../../lib/gateway';

export interface ProjectGitMeta {
  isGit: boolean;
  branch: string | null;
  ahead: number;
  behind: number;
}

const INITIAL_GIT_META: ProjectGitMeta = {
  isGit: false,
  branch: null,
  ahead: 0,
  behind: 0,
};

interface UseProjectGitOpsOptions {
  config: GatewayConfig;
  project: GatewayProject | null;
  isLocalMode: boolean;
  onReloadRootDir: () => void;
}

export function useProjectGitOps({
  config,
  project,
  isLocalMode,
  onReloadRootDir,
}: UseProjectGitOpsOptions) {
  const [gitChanges, setGitChanges] = useState<ProjectChangeRecord[]>([]);
  const [gitMeta, setGitMeta] = useState<ProjectGitMeta>(INITIAL_GIT_META);
  const [gitBusy, setGitBusy] = useState(false);
  const [gitNotice, setGitNotice] = useState('');
  const [refreshingChanges, setRefreshingChanges] = useState(false);

  const resetGitState = useCallback(() => {
    setGitChanges([]);
    setGitMeta(INITIAL_GIT_META);
    setGitNotice('');
  }, []);

  const loadGitChanges = useCallback(async () => {
    if (!project?.id || !project?.root) return;
    setRefreshingChanges(true);
    try {
      const res = await getProjectGitStatus(config, project.id);
      if (res) {
        setGitChanges(res.changes);
        setGitMeta({
          isGit: res.isGit,
          branch: res.branch,
          ahead: res.ahead,
          behind: res.behind,
        });
      }
    } finally {
      setRefreshingChanges(false);
    }
  }, [config, project?.id, project?.root]);

  // Keep git status fresh while a gateway project is open and tab is visible
  useEffect(() => {
    if (!project?.id || !project?.root || isLocalMode) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadGitChanges();
      }
    }, 12_000);
    return () => window.clearInterval(id);
  }, [project?.id, project?.root, isLocalMode, loadGitChanges]);

  const runGitAction = useCallback(
    async (payload: {
      action: ProjectGitActionType;
      paths?: string[];
      message?: string;
      stage_all?: boolean;
      branch?: string;
      commit?: string;
      limit?: number;
    }): Promise<boolean> => {
      if (!project?.id || !project?.root) return false;
      setGitBusy(true);
      setGitNotice('');
      try {
        const res = await runProjectGitAction(config, project.id, payload);
        await loadGitChanges();
        if (
          payload.action === 'discard' ||
          payload.action === 'pull' ||
          payload.action === 'checkout' ||
          payload.action === 'create_branch' ||
          payload.action === 'stash' ||
          payload.action === 'stash_pop'
        ) {
          onReloadRootDir();
        }
        const summary = res.output ? res.output.split('\n')[0] : `${payload.action} succeeded`;
        setGitNotice(summary);
        return true;
      } catch (err) {
        setGitNotice(err instanceof Error ? err.message : `git ${payload.action} failed`);
        return false;
      } finally {
        setGitBusy(false);
      }
    },
    [config, project?.id, project?.root, loadGitChanges, onReloadRootDir]
  );

  const loadGitBranches = useCallback(async (): Promise<ProjectGitBranch[]> => {
    if (!project?.id || !project?.root) return [];
    try {
      const res = await runProjectGitAction(config, project.id, { action: 'branches' });
      return res.branches || [];
    } catch {
      return [];
    }
  }, [config, project?.id, project?.root]);

  const loadGitLog = useCallback(
    async (limit = 20): Promise<ProjectGitCommit[]> => {
      if (!project?.id || !project?.root) return [];
      try {
        const res = await runProjectGitAction(config, project.id, { action: 'log', limit });
        return res.commits || [];
      } catch {
        return [];
      }
    },
    [config, project?.id, project?.root]
  );

  const showGitCommit = useCallback(
    async (hash: string): Promise<string> => {
      if (!project?.id || !project?.root) return '';
      const res = await runProjectGitAction(config, project.id, {
        action: 'show_commit',
        commit: hash,
      });
      return res.output || '';
    },
    [config, project?.id, project?.root]
  );

  const generateCommitMessage = useCallback(async (): Promise<string | null> => {
    if (!project?.id || !project?.root) return null;
    setGitBusy(true);
    setGitNotice('');
    try {
      const diffRes = await runProjectGitAction(config, project.id, { action: 'diff_summary' });
      const diffText = (diffRes.output || '').trim();
      if (!diffText) {
        setGitNotice('No diff available to generate commit message');
        return null;
      }
      return await generateAiCommitMessage(config, diffText);
    } catch (err) {
      setGitNotice(err instanceof Error ? err.message : 'Failed to generate commit message');
      return null;
    } finally {
      setGitBusy(false);
    }
  }, [config, project?.id, project?.root]);

  const clearGitNotice = useCallback(() => setGitNotice(''), []);

  return {
    gitChanges,
    gitMeta,
    gitBusy,
    gitNotice,
    refreshingChanges,
    clearGitNotice,
    resetGitState,
    loadGitChanges,
    runGitAction,
    loadGitBranches,
    loadGitLog,
    showGitCommit,
    generateCommitMessage,
  };
}
