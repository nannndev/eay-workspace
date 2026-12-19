import React, { useEffect, useMemo } from 'react';
import { GatewayConfig, GatewaySkill, WorkspaceSession } from '../../types/gateway';
import { ProjectWorkspaceFilesController } from '../files/useProjectWorkspaceFiles';
import { useProjectTasks } from '../tasks/useProjectTasks';
import { useCortexStatus } from '../projects/useProjectCortex';
import { TASK_STATUS_META } from '../../types/tasks';
import { getProjectFileIndex } from '../../lib/gateway';
import { PromptTemplate } from '../../lib/workspace/promptLibrary';
import type { MentionItem } from '../../components/workspace/composer/ComposerPowerupsPopover';

interface UseComposerMentionsArgs {
  input: string;
  session: WorkspaceSession;
  gatewayConfig?: GatewayConfig;
  workspaceFiles?: ProjectWorkspaceFilesController;
  skills: GatewaySkill[];
  dismissedTrigger: string | null;
  indexedFiles: string[];
  setIndexedFiles: React.Dispatch<React.SetStateAction<string[]>>;
  indexedProjectRef: React.MutableRefObject<string | null>;
  promptLibraryOpen: boolean;
  promptTemplates: PromptTemplate[];
}

/** Derives the Composer's `@` mention and `/` prompt suggestions, project tasks and Cortex availability. */
export function useComposerMentions({
  input,
  session,
  gatewayConfig,
  workspaceFiles,
  skills,
  dismissedTrigger,
  indexedFiles,
  setIndexedFiles,
  indexedProjectRef,
  promptLibraryOpen,
  promptTemplates,
}: UseComposerMentionsArgs) {
  // Detect `@query` mention at end of input or `/query` slash prompt at start of input
  const mentionMatch = useMemo(() => {
    const m = input.match(/(?:^|\s)@([^\s@]*)$/);
    return m ? { full: m[0], query: m[1].toLowerCase() } : null;
  }, [input]);

  // Lazy-fetch full recursive project file index when user types `@` so nested files are searchable
  useEffect(() => {
    const pid = session.projectId || null;
    if (indexedProjectRef.current !== pid) {
      indexedProjectRef.current = pid;
      setIndexedFiles([]);
    }
    if (!mentionMatch || !pid || !gatewayConfig || !workspaceFiles?.hasGatewayRoot) return;
    const q = mentionMatch.query;
    // Fetch base index once, or re-query server when user types a specific filter
    if (!q && indexedFiles.length > 0) return;
    let cancelled = false;
    const timer = window.setTimeout(
      () => {
        void getProjectFileIndex(gatewayConfig, pid, q || undefined).then((files) => {
          if (!cancelled) {
            setIndexedFiles(files);
          }
        });
      },
      q ? 100 : 0
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    mentionMatch,
    session.projectId,
    gatewayConfig,
    workspaceFiles?.hasGatewayRoot,
    indexedFiles.length,
  ]);

  const slashMatch = useMemo(() => {
    const m = input.match(/^\/([^\s]*)$/);
    return m ? { full: m[0], query: m[1].toLowerCase() } : null;
  }, [input]);

  const enabledSkills = useMemo(() => skills.filter((s) => s.enabled), [skills]);
  const { tasks: projectTasks } = useProjectTasks(session.projectId);
  // The session chip only makes sense when the project has a folder and Cortex is on for it.
  const { data: cortexStatus } = useCortexStatus(session.projectId, Boolean(workspaceFiles?.hasGatewayRoot));
  const cortexAvailable = Boolean(cortexStatus?.enabled);

  const mentionItems = useMemo<MentionItem[]>(() => {
    if (!mentionMatch || dismissedTrigger === input) return [];
    const q = mentionMatch.query;
    const out: MentionItem[] = [];

    // 0. Project Tasks (@EAY-1, @task, or title match)
    if (projectTasks.length > 0) {
      const taskMatches = projectTasks
        .filter((t) => {
          if (!q || q === 'task' || q === 'tasks') return t.status !== 'cancelled';
          return (
            t.key.toLowerCase().includes(q) ||
            t.title.toLowerCase().includes(q) ||
            t.status.toLowerCase().includes(q) ||
            t.labels.some((l) => l.toLowerCase().includes(q))
          );
        })
        .sort((a, b) => {
          const aKey = a.key.toLowerCase().startsWith(q) ? 1 : 0;
          const bKey = b.key.toLowerCase().startsWith(q) ? 1 : 0;
          return bKey - aKey || a.seq_num - b.seq_num;
        });
      for (const t of taskMatches.slice(0, q ? 8 : 5)) {
        out.push({
          id: `task_${t.id}`,
          kind: 'task',
          label: `@${t.key}`,
          sublabel: `${TASK_STATUS_META[t.status]?.label || t.status} · ${t.title.slice(0, 48)}`,
          taskId: t.id,
          taskKey: t.key,
        });
      }
    }

    // 1. Enabled Gateway Skills (@skill-name)
    const skillMatches = enabledSkills
      .filter(
        (sk) =>
          !q ||
          sk.name.toLowerCase().includes(q) ||
          (sk.description || '').toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(q) ? 1 : 0;
        const bStarts = b.name.toLowerCase().startsWith(q) ? 1 : 0;
        return bStarts - aStarts || a.name.localeCompare(b.name);
      });
    for (const sk of skillMatches.slice(0, q ? 10 : 6)) {
      out.push({
        id: `skill_${sk.name}`,
        kind: 'skill',
        label: `@${sk.name}`,
        sublabel: sk.description ? sk.description.slice(0, 72) : 'Gateway skill',
        skillName: sk.name,
      });
    }

    if (
      workspaceFiles &&
      workspaceFiles.mergedChanges.length > 0 &&
      ('git-diff'.includes(q) || 'changes'.includes(q) || q === '')
    ) {
      out.push({
        id: 'mention_git_diff',
        kind: 'git-diff',
        label: '@git-diff',
        sublabel: `${workspaceFiles.mergedChanges.length} changed file(s)`,
      });
    }
    const seen = new Set<string>();
    const fuzzyMatch = (rel: string): number => {
      if (!q) return 1;
      const lower = rel.toLowerCase();
      const fileName = lower.split('/').pop() || lower;
      if (fileName.includes(q)) return 4;
      if (lower.includes(q)) return 3;
      const normPath = lower.replace(/[.\-_]/g, ' ');
      const normQ = q.replace(/[.\-_]/g, ' ');
      if (normPath.includes(normQ)) return 2;
      const tokens = normQ.split(/\s+/).filter(Boolean);
      if (tokens.length > 0 && tokens.every((t) => normPath.includes(t))) return 2;
      // Ordered subsequence fuzzy match
      const compact = q.replace(/[.\-_\s/]/g, '');
      if (!compact) return 0;
      let qi = 0;
      for (let i = 0; i < lower.length && qi < compact.length; i++) {
        if (lower[i] === compact[qi]) qi++;
      }
      return qi === compact.length ? 1 : 0;
    };

    if (workspaceFiles) {
      for (const f of workspaceFiles.openFiles) {
        if (!f.isBinary && fuzzyMatch(f.path) > 0) {
          seen.add(f.path);
          out.push({
            id: `open_${f.path}`,
            kind: 'file',
            label: f.path,
            sublabel: 'open',
            path: f.path,
          });
        }
      }
    }
    // Prefer full recursive gateway index when available (includes all nested folders)
    const candidates: Array<{ rel: string; score: number }> = [];
    if (indexedFiles.length > 0) {
      for (const rel of indexedFiles) {
        if (seen.has(rel)) continue;
        const score = fuzzyMatch(rel);
        if (score > 0) {
          seen.add(rel);
          candidates.push({ rel, score });
        }
      }
    } else if (workspaceFiles) {
      for (const [dir, entries] of Object.entries(workspaceFiles.dirs)) {
        for (const entry of entries) {
          if (entry.dir) continue;
          const rel = dir ? `${dir}/${entry.name}` : entry.name;
          if (seen.has(rel)) continue;
          const score = fuzzyMatch(rel);
          if (score > 0) {
            seen.add(rel);
            candidates.push({ rel, score });
          }
        }
      }
    }
    if (q) {
      candidates.sort((a, b) => b.score - a.score || a.rel.length - b.rel.length);
    }
    for (const c of candidates.slice(0, 25)) {
      out.push({ id: `idx_${c.rel}`, kind: 'file', label: c.rel, path: c.rel });
    }
    return out.slice(0, 20);
  }, [mentionMatch, dismissedTrigger, input, workspaceFiles, indexedFiles, enabledSkills]);

  const skillPromptTemplates = useMemo<PromptTemplate[]>(
    () =>
      enabledSkills.map((sk) => ({
        id: `skill_tpl_${sk.name}`,
        command: `/${sk.name}`,
        title: `Skill · ${sk.name}`,
        description: sk.description || `Run with Gateway Skill ${sk.name}`,
        body: `@${sk.name}`,
        builtin: true,
      })),
    [enabledSkills]
  );

  const filteredPrompts = useMemo(() => {
    const allTemplates = [...promptTemplates, ...skillPromptTemplates];
    if (promptLibraryOpen) return allTemplates;
    if (!slashMatch || dismissedTrigger === input) return [];
    const q = slashMatch.query;
    return allTemplates.filter(
      (t) =>
        t.command.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [promptLibraryOpen, slashMatch, dismissedTrigger, input, promptTemplates, skillPromptTemplates]);

  return {
    slashMatch,
    enabledSkills,
    projectTasks,
    cortexAvailable,
    mentionItems,
    filteredPrompts,
  };
}
