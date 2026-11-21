import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, FileText, Folder, RefreshCw, X } from 'lucide-react';
import { GatewayConfig, GatewayProject } from '../types/gateway';
import { ProjectFileEntry, getProjectFiles } from '../lib/gatewayClient';

interface Props {
  config: GatewayConfig;
  project: GatewayProject;
}

/** Lazy file tree of a project's folder (read through the gateway), plus a read-only file viewer. */
export const ProjectFilesTree: React.FC<Props> = ({ config, project }) => {
  const [dirs, setDirs] = useState<Record<string, ProjectFileEntry[]>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  const [file, setFile] = useState<{ path: string; content: string; truncated?: boolean } | null>(null);

  const load = useCallback(
    async (path: string) => {
      try {
        const res = await getProjectFiles(config, project.id, path);
        setDirs((d) => ({ ...d, [path]: res.entries || [] }));
        setError('');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Cannot read folder');
      }
    },
    [config, project.id]
  );

  useEffect(() => {
    setDirs({});
    setExpanded(new Set());
    setFile(null);
    load('');
  }, [load]);

  const toggle = (path: string) => {
    const next = new Set(expanded);
    if (next.has(path)) next.delete(path);
    else {
      next.add(path);
      if (!dirs[path]) load(path);
    }
    setExpanded(next);
  };

  const open = async (path: string) => {
    try {
      const res = await getProjectFiles(config, project.id, path);
      setFile({ path, content: res.content ?? '', truncated: res.truncated });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot read file');
    }
  };

  const renderDir = (path: string, depth: number): React.ReactNode =>
    (dirs[path] || []).map((e) => {
      const child = path ? `${path}/${e.name}` : e.name;
      const isOpen = expanded.has(child);
      return (
        <React.Fragment key={child}>
          <button
            type="button"
            onClick={() => (e.dir ? toggle(child) : open(child))}
            style={{ paddingLeft: 6 + depth * 12 }}
            className="w-full flex items-center gap-1 pr-2 py-[3px] text-[11px] text-left rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title={child}
          >
            {e.dir ? (
              isOpen ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />
            ) : (
              <span className="w-3 shrink-0" />
            )}
            {e.dir ? <Folder className="w-3 h-3 shrink-0 text-[var(--text-muted)]" /> : <FileText className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />}
            <span className="truncate">{e.name}</span>
          </button>
          {e.dir && isOpen && renderDir(child, depth + 1)}
        </React.Fragment>
      );
    });

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)] truncate" title={project.root}>
          Files · {project.root?.split('/').filter(Boolean).pop()}
        </span>
        <button
          type="button"
          onClick={() => {
            setDirs({});
            load('');
            expanded.forEach((p) => load(p));
          }}
          aria-label="Refresh files"
          className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <RefreshCw className="w-3 h-3" />
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        {error && <p className="px-1.5 text-[11px] text-red-400 m-0">{error}</p>}
        {!error && dirs[''] && dirs[''].length === 0 && <p className="px-1.5 text-[11px] text-[var(--text-muted)] m-0">Empty folder</p>}
        {renderDir('', 0)}
      </div>

      {file && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setFile(null)}>
          <div
            role="dialog"
            aria-label={file.path}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[80vh] flex flex-col rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--border-subtle)]">
              <span className="text-xs font-mono truncate text-[var(--text-primary)]">{file.path}</span>
              <button type="button" onClick={() => setFile(null)} aria-label="Close file" className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="flex-1 overflow-auto m-0 p-4 text-[11px] leading-relaxed font-mono text-[var(--text-primary)] bg-[var(--bg-canvas)] whitespace-pre">
              {file.content}
              {file.truncated && '\n… (truncated at 256 KB)'}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
