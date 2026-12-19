import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileSearch, Search, X } from 'lucide-react';
import { ProjectWorkspaceFilesController } from '../../../hooks/files/useProjectWorkspaceFiles';
import { renderFileIcon } from '../../../lib/files/fileIcons';

interface QuickOpenFileModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceFiles: ProjectWorkspaceFilesController;
  onSelectFile: (path: string) => void;
}

interface CandidateFile {
  path: string;
  name: string;
  isOpen: boolean;
  dirty?: boolean;
}

export const QuickOpenFileModal: React.FC<QuickOpenFileModalProps> = ({
  isOpen,
  onClose,
  workspaceFiles,
  onSelectFile,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [remoteMatches, setRemoteMatches] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIdx(0);
      setRemoteMatches([]);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  // Also query backend file search when user types >= 2 chars so unloaded nested folders appear.
  useEffect(() => {
    if (!isOpen || !workspaceFiles.searchFiles) return;
    const q = query.trim();
    if (q.length < 2) {
      setRemoteMatches([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await workspaceFiles.searchFiles?.(q, true);
        if (cancelled || !res) return;
        const unique = Array.from(new Set(res.matches.map((m) => m.path))).slice(0, 30);
        setRemoteMatches(unique);
      } catch {
        // Ignore search errors
      }
    }, 160);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, query, workspaceFiles]);

  const candidates = useMemo<CandidateFile[]>(() => {
    const map = new Map<string, CandidateFile>();
    for (const f of workspaceFiles.openFiles) {
      map.set(f.path, {
        path: f.path,
        name: f.path.split('/').pop() || f.path,
        isOpen: true,
        dirty: f.draftContent !== f.diskContent,
      });
    }
    for (const [dirPath, entries] of Object.entries(workspaceFiles.dirs)) {
      for (const e of entries) {
        if (e.dir) continue;
        const fullPath = dirPath ? `${dirPath}/${e.name}` : e.name;
        if (map.has(fullPath)) continue;
        map.set(fullPath, { path: fullPath, name: e.name, isOpen: false });
      }
    }
    for (const p of remoteMatches) {
      if (!map.has(p)) {
        map.set(p, { path: p, name: p.split('/').pop() || p, isOpen: false });
      }
    }

    const q = query.trim().toLowerCase();
    const all = Array.from(map.values());
    if (!q) {
      return all
        .sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || a.path.localeCompare(b.path))
        .slice(0, 40);
    }
    return all
      .filter((c) => c.path.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const aName = a.name.toLowerCase().includes(q) ? 1 : 0;
        const bName = b.name.toLowerCase().includes(q) ? 1 : 0;
        if (aName !== bName) return bName - aName;
        if (a.isOpen !== b.isOpen) return Number(b.isOpen) - Number(a.isOpen);
        return a.path.length - b.path.length;
      })
      .slice(0, 40);
  }, [workspaceFiles.openFiles, workspaceFiles.dirs, remoteMatches, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query, candidates.length]);

  if (!isOpen) return null;

  const pick = (path: string) => {
    onSelectFile(path);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/65 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIdx((i) => Math.min(Math.max(0, candidates.length - 1), i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && candidates[selectedIdx]) {
                e.preventDefault();
                pick(candidates[selectedIdx].path);
              }
            }}
            placeholder={
              workspaceFiles.hasGatewayRoot || workspaceFiles.isLocalMode
                ? `Quick open file in ${workspaceFiles.displayTitle || 'project'}...`
                : 'Open a project folder first to quick-switch files...'
            }
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto py-1.5">
          {candidates.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-[var(--text-muted)] space-y-1.5">
              <FileSearch className="w-5 h-5 mx-auto opacity-60" />
              <div>
                {workspaceFiles.hasGatewayRoot || workspaceFiles.isLocalMode
                  ? 'No matching files found.'
                  : 'No project folder linked to this workspace.'}
              </div>
            </div>
          ) : (
            candidates.map((c, idx) => {
              const active = idx === selectedIdx;
              return (
                <button
                  key={c.path}
                  type="button"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => pick(c.path)}
                  className={`w-full flex items-center justify-between gap-3 px-4 py-2 text-left text-xs transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {renderFileIcon(c.name, 'w-3.5 h-3.5 shrink-0')}
                    <span className="font-mono font-medium text-[var(--text-primary)] truncate">
                      {c.name}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--text-muted)] truncate">
                      {c.path}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {c.dirty && (
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" title="Unsaved changes" />
                    )}
                    {c.isOpen && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] text-[var(--text-muted)]">
                        open
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 flex items-center justify-between text-[10.5px] font-mono text-[var(--text-muted)]">
          <span>↑↓ navigate · Enter open · Esc close</span>
          <span>⌘P / Ctrl+P</span>
        </div>
      </div>
    </div>
  );
};
