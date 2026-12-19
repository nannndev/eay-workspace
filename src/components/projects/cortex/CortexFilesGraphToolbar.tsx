import React from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Filter,
  Flame,
  Folder,
  Layers,
  Maximize2,
  Network,
  Orbit,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CortexCodeGraphEdge, CortexSearchHit } from '../../../lib/gateway';
import { useCortexFilesGraph } from '../../../hooks/projects/useProjectCortex';
import { FilesGraphLayoutMode, SimGraphNode } from '../../../lib/projects/cortexFilesLayout';

interface CortexFilesGraphToolbarProps {
  level: 'folder' | 'file';
  backToFolders: () => void;
  focusSegments: Array<{ label: string; fullPath: string }>;
  expandFolder: (folderPath: string) => void;
  graphQuery: ReturnType<typeof useCortexFilesGraph>;
  simNodes: SimGraphNode[];
  visibleEdges: CortexCodeGraphEdge[];
  layoutMode: FilesGraphLayoutMode;
  setLayoutMode: React.Dispatch<React.SetStateAction<FilesGraphLayoutMode>>;
  hideOrphans: boolean;
  setHideOrphans: React.Dispatch<React.SetStateAction<boolean>>;
  hotspotsOpen: boolean;
  setHotspotsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  hotspots: SimGraphNode[];
  panToNode: (path: string) => void;
  setSelectedFile: React.Dispatch<React.SetStateAction<string | null>>;
  setHoveredPath: React.Dispatch<React.SetStateAction<string | null>>;
  handleSearchSubmit: (e: React.FormEvent) => void;
  searchText: string;
  setSearchText: React.Dispatch<React.SetStateAction<string>>;
  searchResults: CortexSearchHit[];
  setSearchResults: React.Dispatch<React.SetStateAction<CortexSearchHit[]>>;
  searchOpen: boolean;
  setSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
  selectedFile: string | null;
  focusFile: (filePath: string) => void;
  zoomBy: (factor: number) => void;
  fitToView: (animate?: boolean) => void;
}

/** Top toolbar: breadcrumbs, stats, layout switcher, connected filter, hotspots, file search and zoom. */
export const CortexFilesGraphToolbar: React.FC<CortexFilesGraphToolbarProps> = ({
  level,
  backToFolders,
  focusSegments,
  expandFolder,
  graphQuery,
  simNodes,
  visibleEdges,
  layoutMode,
  setLayoutMode,
  hideOrphans,
  setHideOrphans,
  hotspotsOpen,
  setHotspotsOpen,
  hotspots,
  panToNode,
  setSelectedFile,
  setHoveredPath,
  handleSearchSubmit,
  searchText,
  setSearchText,
  searchResults,
  setSearchResults,
  searchOpen,
  setSearchOpen,
  selectedFile,
  focusFile,
  zoomBy,
  fitToView,
}) => {
  return (
    <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-xs z-20">
      {/* Left: Breadcrumbs + Stats */}
      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
        {level === 'file' ? (
          <button
            type="button"
            onClick={backToFolders}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11.5px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Folders
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[6px] bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] text-[11.5px] font-medium text-[var(--text-primary)]">
            <Folder className="w-3.5 h-3.5 text-[var(--accent)]" />
            All Folders
          </span>
        )}

        {focusSegments.map((seg, i) => {
          const isLast = i === focusSegments.length - 1;
          return (
            <React.Fragment key={seg.fullPath}>
              <ChevronRight className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
              <button
                type="button"
                onClick={() => expandFolder(seg.fullPath)}
                className={`px-1.5 py-0.5 rounded text-[11.5px] font-mono truncate max-w-[160px] transition-colors cursor-pointer ${
                  isLast
                    ? 'text-[var(--text-primary)] font-semibold bg-[var(--bg-elevated)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
                title={seg.fullPath}
              >
                {seg.label}
              </button>
            </React.Fragment>
          );
        })}

        {graphQuery.data && (
          <span className="ml-1 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
            {simNodes.length}
            {graphQuery.data.truncated ? `/${graphQuery.data.total_nodes}` : ''}{' '}
            {level === 'folder' ? 'folders' : 'files'} · {visibleEdges.length} edges
          </span>
        )}
      </div>

      {/* Right: Layout Switcher · Connected Toggle · Hotspots · Search · Zoom */}
      <div className="flex items-center gap-2 flex-wrap">
        {/* Layout switcher: Force / Layered / Radial */}
        <div
          role="group"
          aria-label="Graph layout mode"
          className="inline-flex items-center p-0.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
        >
          {(
            [
              { id: 'force', label: 'Force', icon: Network },
              { id: 'layered', label: 'Layered', icon: Layers },
              { id: 'radial', label: 'Hubs', icon: Orbit },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setLayoutMode(id)}
              aria-pressed={layoutMode === id}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium transition-colors cursor-pointer ${
                layoutMode === id
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        {/* Hide isolated / orphan nodes */}
        <button
          type="button"
          onClick={() => setHideOrphans((v) => !v)}
          aria-pressed={hideOrphans}
          title="Hide standalone folders/files with zero import edges"
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-[7px] text-[11px] font-medium border transition-colors cursor-pointer ${
            hideOrphans
              ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
          }`}
        >
          <Filter className="w-3 h-3" />
          <span className="hidden md:inline">Connected</span>
        </button>

        {/* Hotspots leaderboard popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setHotspotsOpen((v) => !v)}
            aria-expanded={hotspotsOpen}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-[7px] text-[11px] font-medium border transition-colors cursor-pointer ${
              hotspotsOpen
                ? 'border-amber-500/60 bg-amber-500/12 text-amber-300'
                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Flame className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden md:inline">Hotspots</span>
          </button>

          {hotspotsOpen && hotspots.length > 0 && (
            <div
              role="dialog"
              aria-label="Most imported hotspots"
              className="absolute right-0 mt-1.5 w-72 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-2xl p-2 z-40"
            >
              <div className="flex items-center justify-between px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <span>Top Imported Hubs</span>
                <button
                  type="button"
                  onClick={() => setHotspotsOpen(false)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              <div className="mt-1 space-y-0.5 max-h-64 overflow-auto">
                {hotspots.map((h, i) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      setHotspotsOpen(false);
                      panToNode(h.id);
                      if (level === 'file') setSelectedFile(h.id);
                      else setHoveredPath(h.id);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[7px] hover:bg-[var(--bg-hover)] text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[10px] font-mono text-[var(--text-muted)] w-3">{i + 1}</span>
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ background: h.color }}
                      />
                      <span className="text-[11.5px] font-mono text-[var(--text-primary)] truncate">
                        {h.label}
                      </span>
                    </div>
                    <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono text-[10.5px]">
                      ← {h.data.in_degree}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Search box */}
        <form onSubmit={handleSearchSubmit} className="relative w-52">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={searchText}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setSearchText(e.target.value);
              setSearchOpen(true);
            }}
            placeholder="Focus a file…"
            aria-label="Focus a file"
            className="w-full pl-8 pr-7 py-1 text-[12px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => {
                setSearchText('');
                setSearchResults([]);
              }}
              aria-label="Clear file search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          {searchOpen && searchResults.length > 0 && (
            <div
              role="listbox"
              aria-label="File search results"
              className="absolute z-40 left-0 right-0 mt-1 max-h-56 overflow-auto rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-xl py-1"
            >
              {searchResults.map((hit) => (
                <button
                  key={hit.path}
                  type="button"
                  role="option"
                  aria-selected={selectedFile === hit.path}
                  onClick={() => focusFile(hit.path)}
                  className="w-full text-left px-2.5 py-1.5 text-[11.5px] font-mono text-[var(--text-primary)] hover:bg-[var(--bg-hover)] truncate block cursor-pointer"
                >
                  {hit.path}
                </button>
              ))}
            </div>
          )}
        </form>

        {/* Camera zoom controls */}
        <div className="inline-flex items-center rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          <button
            type="button"
            onClick={() => zoomBy(1.25)}
            aria-label="Zoom in"
            title="Zoom in"
            className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => zoomBy(0.8)}
            aria-label="Zoom out"
            title="Zoom out"
            className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => fitToView(true)}
            aria-label="Reset zoom"
            title="Fit graph to view"
            className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
