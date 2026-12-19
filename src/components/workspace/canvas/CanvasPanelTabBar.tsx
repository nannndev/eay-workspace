import React from 'react';
import { Copy, FilePlus2, Globe, SendHorizontal, Trash2, Upload, X } from 'lucide-react';
import { CanvasArtifact } from '../../../types/gateway';
import { isBinaryPreviewFile, renderFileIcon } from '../../../lib/files/fileIcons';
import { ArtifactVersionSnapshot } from '../../../lib/workspace/canvasPanelUtils';
import { useContextMenu } from '../../ui/ContextMenuProvider';

interface CanvasPanelTabBarProps {
  liveUrlMode: boolean;
  setLiveUrlMode: React.Dispatch<React.SetStateAction<boolean>>;
  artifacts: CanvasArtifact[];
  active: CanvasArtifact | null;
  versionsRef: React.MutableRefObject<Map<string, ArtifactVersionSnapshot[]>>;
  openContextMenu: ReturnType<typeof useContextMenu>['openContextMenu'];
  onSendArtifactToPrompt: (artifact: CanvasArtifact) => void;
  onDeleteArtifact: (id: string) => void;
  onSelectArtifact: (id: string) => void;
  handleCreateDefault: () => void;
  uploadInputRef: React.RefObject<HTMLInputElement | null>;
  onClose: () => void;
}

/** Canvas top tab bar: Live URL toggle, artifact tabs, new/upload and close buttons. */
export const CanvasPanelTabBar: React.FC<CanvasPanelTabBarProps> = ({
  liveUrlMode,
  setLiveUrlMode,
  artifacts,
  active,
  versionsRef,
  openContextMenu,
  onSendArtifactToPrompt,
  onDeleteArtifact,
  onSelectArtifact,
  handleCreateDefault,
  uploadInputRef,
  onClose,
}) => (
  <div className="shrink-0 h-9 flex items-center justify-between gap-2 px-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
    <div className="flex items-center gap-1 overflow-x-auto min-w-0">
      <button
        type="button"
        onClick={() => setLiveUrlMode((v) => !v)}
        title="Live Localhost / Web URL Preview"
        className={`h-7 inline-flex items-center gap-1.5 px-2.5 text-[11.5px] rounded-[var(--radius-sm)] transition-colors shrink-0 cursor-pointer whitespace-nowrap ${
          liveUrlMode
            ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium border border-[var(--accent)]/50'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
        }`}
      >
        <Globe className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
        <span>Live URL</span>
      </button>
      {artifacts.map((art) => {
        const isSelected = !liveUrlMode && active?.id === art.id;
        const artSnaps = versionsRef.current.get(art.id);
        const artBaseline = artSnaps?.[0]?.content;
        const artModified =
          !isBinaryPreviewFile(art.title) &&
          artBaseline !== undefined &&
          artBaseline !== art.content;
        return (
          <div
            key={art.id}
            onContextMenu={(ev) => {
              openContextMenu(ev, {
                title: art.title,
                subtitle: `Canvas · ${art.kind}`,
                items: [
                  {
                    id: 'canvas-ask-ai',
                    label: 'Attach to Chat (Ask AI)',
                    icon: <SendHorizontal className="w-3.5 h-3.5 text-[var(--accent)]" />,
                    onSelect: () => onSendArtifactToPrompt(art),
                  },
                  {
                    id: 'canvas-copy',
                    label: 'Copy Content',
                    disabled: Boolean(art.dataUrl && !art.content),
                    icon: <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                    onSelect: () => {
                      void navigator.clipboard?.writeText(art.content).catch(() => {});
                    },
                  },
                  { type: 'separator', id: 'sep-canvas-del' },
                  {
                    id: 'canvas-delete',
                    label: 'Delete Artifact',
                    danger: true,
                    icon: <Trash2 className="w-3.5 h-3.5" />,
                    onSelect: () => onDeleteArtifact(art.id),
                  },
                ],
              });
            }}
            className={`group h-7 flex items-center gap-1.5 px-2.5 text-[11.5px] rounded-[var(--radius-sm)] transition-colors shrink-0 ${
              isSelected
                ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)] shadow-2xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setLiveUrlMode(false);
                onSelectArtifact(art.id);
              }}
              className="flex items-center gap-1.5 max-w-[150px] truncate cursor-pointer"
            >
              {renderFileIcon(art.title, 'w-3.5 h-3.5 shrink-0')}
              <span className="truncate">{art.title}</span>
              {artModified && (
                <span title="Modified in session" className="text-[10px] text-amber-400 shrink-0">
                  ●
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onDeleteArtifact(art.id)}
              aria-label={`Close ${art.title}`}
              className="p-0.5 text-[var(--text-muted)] hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={handleCreateDefault}
        title="New canvas file or note"
        className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0 cursor-pointer"
      >
        <FilePlus2 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => uploadInputRef.current?.click()}
        title="Open local file in Canvas (Image, SVG, CSV, PDF, Code)"
        className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0 cursor-pointer"
      >
        <Upload className="w-3.5 h-3.5" />
      </button>
    </div>

    <button
      type="button"
      onClick={onClose}
      aria-label="Close canvas"
      className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0 cursor-pointer"
    >
      <X className="w-4 h-4" />
    </button>
  </div>
);
