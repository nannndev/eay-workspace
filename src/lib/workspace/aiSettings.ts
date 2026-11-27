import { useCallback, useEffect, useState } from 'react';

export interface WorkspaceAiSettings {
  /** Model ID used for AI Conventional Commit generation (default: 'auto'). */
  commitModel: string;
  /** Model ID used for AI Ticket / Task Draft generation (default: 'auto'). */
  taskGeneratorModel: string;
  /** Default planning skill used in AI Ticket Generator (default: 'to-tickets'). */
  defaultTaskPlanningSkill: string;
  /** Default status for newly created tasks (default: 'ready'). */
  defaultTaskStatus: 'backlog' | 'ready';
}

export const DEFAULT_WORKSPACE_AI_SETTINGS: WorkspaceAiSettings = {
  commitModel: 'auto',
  taskGeneratorModel: 'auto',
  defaultTaskPlanningSkill: 'to-tickets',
  defaultTaskStatus: 'ready',
};

const STORAGE_KEY = 'eay_workspace_ai_settings_v1';
const CHANGE_EVENT = 'eay:workspace-ai-settings-changed';

export function loadWorkspaceAiSettings(): WorkspaceAiSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_WORKSPACE_AI_SETTINGS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_WORKSPACE_AI_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<WorkspaceAiSettings>;
    return {
      commitModel:
        typeof parsed.commitModel === 'string' && parsed.commitModel.trim()
          ? parsed.commitModel.trim()
          : DEFAULT_WORKSPACE_AI_SETTINGS.commitModel,
      taskGeneratorModel:
        typeof parsed.taskGeneratorModel === 'string' && parsed.taskGeneratorModel.trim()
          ? parsed.taskGeneratorModel.trim()
          : DEFAULT_WORKSPACE_AI_SETTINGS.taskGeneratorModel,
      defaultTaskPlanningSkill:
        typeof parsed.defaultTaskPlanningSkill === 'string' &&
        parsed.defaultTaskPlanningSkill.trim()
          ? parsed.defaultTaskPlanningSkill.trim()
          : DEFAULT_WORKSPACE_AI_SETTINGS.defaultTaskPlanningSkill,
      defaultTaskStatus:
        parsed.defaultTaskStatus === 'backlog' || parsed.defaultTaskStatus === 'ready'
          ? parsed.defaultTaskStatus
          : DEFAULT_WORKSPACE_AI_SETTINGS.defaultTaskStatus,
    };
  } catch {
    return { ...DEFAULT_WORKSPACE_AI_SETTINGS };
  }
}

export function saveWorkspaceAiSettings(patch: Partial<WorkspaceAiSettings>): WorkspaceAiSettings {
  const next: WorkspaceAiSettings = {
    ...loadWorkspaceAiSettings(),
    ...patch,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: next }));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export function resetWorkspaceAiSettings(): WorkspaceAiSettings {
  return saveWorkspaceAiSettings({ ...DEFAULT_WORKSPACE_AI_SETTINGS });
}

export function useWorkspaceAiSettings() {
  const [settings, setSettings] = useState<WorkspaceAiSettings>(() => loadWorkspaceAiSettings());

  useEffect(() => {
    const onChanged = () => setSettings(loadWorkspaceAiSettings());
    window.addEventListener(CHANGE_EVENT, onChanged);
    window.addEventListener('storage', onChanged);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onChanged);
      window.removeEventListener('storage', onChanged);
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<WorkspaceAiSettings>) => {
    const next = saveWorkspaceAiSettings(patch);
    setSettings(next);
    return next;
  }, []);

  const resetSettings = useCallback(() => {
    const next = resetWorkspaceAiSettings();
    setSettings(next);
    return next;
  }, []);

  return { settings, updateSettings, resetSettings };
}
