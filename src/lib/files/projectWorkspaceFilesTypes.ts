import type { ProjectFileEntry } from '../gateway';
import type { OpenEditorFile } from './fileIcons';
import type { FileViewMode } from '../../hooks/files/workspaceFileHelpers';

export interface FileQuickLookData {
  path: string;
  content: string;
  dataUrl?: string;
  mimeType?: string;
  isBinary: boolean;
  size?: number;
  truncated?: boolean;
  error?: string;
}

/** One cached project's explorer/editor state in useProjectWorkspaceFiles' per-project snapshot map. */
export interface ProjectFilesSnapshot {
  dirs: Record<string, ProjectFileEntry[]>;
  expanded: Set<string>;
  openFiles: OpenEditorFile[];
  activeWorkspaceTab: 'chat' | string;
  splitFilePath: string | null;
  peekFilePath: string | null;
  fileViewModes: Record<string, FileViewMode>;
  baselines: Map<string, string>;
  diskCache: Map<string, string>;
}

/** Shape of `latestStateRef.current` in useProjectWorkspaceFiles. */
export interface ProjectFilesLatestState {
  dirs: Record<string, ProjectFileEntry[]>;
  expanded: Set<string>;
  openFiles: OpenEditorFile[];
  activeWorkspaceTab: 'chat' | string;
  splitFilePath: string | null;
  peekFilePath: string | null;
  fileViewModes: Record<string, FileViewMode>;
}
