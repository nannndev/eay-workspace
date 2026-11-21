import { WorkspaceMode } from '../../types/gateway';

export const WORKSPACE_MODES: WorkspaceMode[] = ['vibe', 'research', 'writing', 'general'];

export const MODE_LABELS: Record<WorkspaceMode, string> = {
  vibe: 'Vibe Code',
  research: 'Research',
  writing: 'Writing',
  general: 'General',
};

export const MODE_SHORT: Record<WorkspaceMode, string> = {
  vibe: 'Code',
  research: 'Research',
  writing: 'Docs',
  general: 'Chat',
};
