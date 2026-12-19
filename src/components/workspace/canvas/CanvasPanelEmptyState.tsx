import React from 'react';
import { Code2, FilePlus2, FileText, Globe, Upload } from 'lucide-react';
import { WorkspaceMode } from '../../../types/gateway';

interface CanvasPanelEmptyStateProps {
  mode: WorkspaceMode;
  handleCreateDefault: () => void;
  setLiveUrlMode: React.Dispatch<React.SetStateAction<boolean>>;
  uploadInputRef: React.RefObject<HTMLInputElement | null>;
}

/** Canvas placeholder shown when there is no artifact. */
export const CanvasPanelEmptyState: React.FC<CanvasPanelEmptyStateProps> = ({
  mode,
  handleCreateDefault,
  setLiveUrlMode,
  uploadInputRef,
}) => (
  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
    <div className="w-10 h-10 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-center mb-3">
      {mode === 'research' || mode === 'writing' ? (
        <FileText className="w-5 h-5 text-[var(--text-secondary)]" />
      ) : (
        <Code2 className="w-5 h-5 text-[var(--text-secondary)]" />
      )}
    </div>
    <h3 className="text-sm font-semibold text-[var(--text-primary)] m-0">
      {mode === 'research'
        ? 'Research Scratchpad'
        : mode === 'writing'
          ? 'Editorial Scratchpad'
          : 'AI Artifacts & Live Preview'}
    </h3>
    <p className="mt-1.5 text-xs text-[var(--text-muted)] max-w-xs leading-relaxed">
      Edit code side-by-side with live preview, track version snapshots, catch runtime errors, or preview URLs directly beside chat.
    </p>
    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
      <button
        type="button"
        onClick={handleCreateDefault}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
      >
        <FilePlus2 className="w-3.5 h-3.5" />
        <span>
          {mode === 'research'
            ? 'New Research Brief'
            : mode === 'writing'
              ? 'New Markdown Draft'
              : 'New HTML Prototype'}
        </span>
      </button>
      <button
        type="button"
        onClick={() => setLiveUrlMode(true)}
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap cursor-pointer"
      >
        <Globe className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
        <span>Live URL</span>
      </button>
      <button
        type="button"
        onClick={() => uploadInputRef.current?.click()}
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap cursor-pointer"
      >
        <Upload className="w-3.5 h-3.5" />
        <span>Open File</span>
      </button>
    </div>
  </div>
);
