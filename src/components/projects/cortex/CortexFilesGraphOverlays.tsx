import React from 'react';
import { SimGraphNode, colorForLanguage } from '../../../lib/projects/cortexFilesLayout';

interface CortexFilesGraphOverlaysProps {
  level: 'folder' | 'file';
  languagesPresent: Array<[string, number]>;
  activeLang: string | null;
  setActiveLang: React.Dispatch<React.SetStateAction<string | null>>;
  hoveredNode: SimGraphNode | null;
  hoveredStats: { out: number; inc: number };
}

/** Floating overlays on the graph canvas: language filter legend and the hover card. */
export const CortexFilesGraphOverlays: React.FC<CortexFilesGraphOverlaysProps> = ({
  level,
  languagesPresent,
  activeLang,
  setActiveLang,
  hoveredNode,
  hoveredStats,
}) => {
  return (
    <>
      {/* Interactive Bottom Language Filter & Flow Key */}
      {languagesPresent.length > 0 && (
        <div className="absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 backdrop-blur-sm shadow-lg text-[10.5px]">
          {languagesPresent.map(([lang, count]) => {
            const isActive = activeLang === lang;
            return (
              <button
                key={lang}
                type="button"
                onClick={() => setActiveLang((curr) => (curr === lang ? null : lang))}
                aria-pressed={isActive}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold ring-1 ring-[var(--border-strong)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/60'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: colorForLanguage(lang) }}
                />
                <span>{lang}</span>
                <span className="font-mono text-[9.5px] text-[var(--text-muted)]">{count}</span>
              </button>
            );
          })}
          {activeLang && (
            <button
              type="button"
              onClick={() => setActiveLang(null)}
              className="px-1.5 py-0.5 text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Clear
            </button>
          )}
          <span className="hidden xl:inline-flex items-center gap-2 ml-1 pl-2 border-l border-[var(--border-subtle)] text-[10px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-0.5 bg-sky-400 inline-block" /> imports
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-0.5 bg-amber-400 inline-block" /> imported by
            </span>
          </span>
        </div>
      )}

      {/* Floating Glass Hover Card */}
      {hoveredNode && (
        <div className="pointer-events-none absolute bottom-3 right-3 z-20 max-w-xs rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 backdrop-blur-md shadow-2xl px-3.5 py-2.5 text-[11.5px]">
          <div className="flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ background: hoveredNode.color }}
            />
            <span className="font-mono font-semibold text-[var(--text-primary)] break-all">
              {hoveredNode.id}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[10.5px] font-mono text-[var(--text-secondary)]">
            {hoveredNode.data.lang && <span>{hoveredNode.data.lang}</span>}
            {hoveredNode.data.file_count != null && <span>{hoveredNode.data.file_count} files</span>}
            <span>{hoveredNode.data.symbol_count} symbols</span>
            <span className="text-sky-400">→ {hoveredStats.out} out</span>
            <span className="text-amber-400">← {hoveredNode.data.in_degree} in</span>
          </div>
          <p className="mt-1 text-[10px] text-[var(--text-muted)]">
            {level === 'folder'
              ? 'Click to expand files · Drag to pin · Right-click for actions'
              : 'Click to inspect · Double-click to center · Right-click for actions'}
          </p>
        </div>
      )}
    </>
  );
};
