import React from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  ExternalLink,
  MessageSquarePlus,
  Sparkles,
  X,
} from 'lucide-react';
import { useCortexFileSymbols } from '../../../hooks/projects/useProjectCortex';
import { SimGraphNode, colorForLanguage } from '../../../lib/projects/cortexFilesLayout';

interface CortexFilesGraphInspectorProps {
  selectedFile: string;
  selectedFileNode: SimGraphNode | null;
  setSelectedFile: React.Dispatch<React.SetStateAction<string | null>>;
  fileSymbolsQuery: ReturnType<typeof useCortexFileSymbols>;
  selectedImports: string[];
  selectedImporters: string[];
  onOpenProjectFile?: (path: string, options?: { split?: boolean }) => void;
  askImpactForPath: (path: string, importers: string[]) => void;
  focusFile: (filePath: string) => void;
  copyText: (text: string) => Promise<void>;
  copiedPath: string | null;
  inspectorTab: 'deps' | 'code';
  setInspectorTab: React.Dispatch<React.SetStateAction<'deps' | 'code'>>;
  peekLoading: boolean;
  peekContent: string | null;
  peekLine: number | null;
  setPeekLine: React.Dispatch<React.SetStateAction<number | null>>;
  peekLineRef: React.MutableRefObject<HTMLDivElement | null>;
}

/** Side panel for the selected file: quick actions, symbols & dependencies, and Source Peek. */
export const CortexFilesGraphInspector: React.FC<CortexFilesGraphInspectorProps> = ({
  selectedFile,
  selectedFileNode,
  setSelectedFile,
  fileSymbolsQuery,
  selectedImports,
  selectedImporters,
  onOpenProjectFile,
  askImpactForPath,
  focusFile,
  copyText,
  copiedPath,
  inspectorTab,
  setInspectorTab,
  peekLoading,
  peekContent,
  peekLine,
  setPeekLine,
  peekLineRef,
}) => {
  return (
    <aside
      aria-label="File dependency details"
      className="w-88 sm:w-96 shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col min-h-0 overflow-hidden z-20 shadow-xl"
    >
      {/* Header */}
      <div className="shrink-0 px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ background: colorForLanguage(selectedFileNode?.data.lang) }}
              />
              <span className="text-[12.5px] font-mono font-semibold text-[var(--text-primary)] break-all">
                {selectedFile}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[var(--text-muted)] font-mono">
              {selectedFileNode?.data.lang && <span>{selectedFileNode.data.lang}</span>}
              <span>
                · {selectedFileNode?.data.symbol_count ?? fileSymbolsQuery.data?.length ?? 0} symbols
              </span>
              <span className="text-amber-400/90">
                · {selectedFileNode?.data.in_degree ?? selectedImporters.length} importers
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedFile(null)}
            aria-label="Close file details"
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Quick Actions Bar */}
        <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
          {onOpenProjectFile && (
            <button
              type="button"
              onClick={() => onOpenProjectFile(selectedFile)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
            >
              <ExternalLink className="w-3 h-3" />
              Open File
            </button>
          )}
          <button
            type="button"
            onClick={() => askImpactForPath(selectedFile, selectedImporters)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            title="Ask Agent about the impact of modifying this file"
          >
            <MessageSquarePlus className="w-3 h-3" />
            Ask Impact
          </button>
          <button
            type="button"
            onClick={() => focusFile(selectedFile)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            title="Re-center file graph around this file"
          >
            <Sparkles className="w-3 h-3" />
            Focus
          </button>
          <button
            type="button"
            onClick={() => void copyText(selectedFile)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label="Copy file path"
          >
            {copiedPath === selectedFile ? (
              <Check className="w-3 h-3 text-[var(--status-ok)]" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
          </button>
        </div>

        {/* Inspector Sub-Tabs: Dependencies vs Source Peek */}
        <div className="flex items-center gap-1 mt-2.5 p-0.5 rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setInspectorTab('deps')}
            className={`flex-1 py-1 rounded-[5px] text-[11px] font-medium transition-colors cursor-pointer ${
              inspectorTab === 'deps'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            Graph & Symbols
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('code')}
            className={`flex-1 py-1 rounded-[5px] text-[11px] font-medium transition-colors cursor-pointer ${
              inspectorTab === 'code'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            Source Peek
          </button>
        </div>
      </div>

      {inspectorTab === 'code' ? (
        <div className="flex-1 overflow-auto bg-[var(--bg-canvas)] font-mono text-[11px] leading-relaxed">
          {peekLoading ? (
            <p className="p-4 text-[var(--text-muted)]">Loading source…</p>
          ) : peekContent == null ? (
            <p className="p-4 text-[var(--text-muted)]">Source preview unavailable.</p>
          ) : (
            <div className="py-2">
              {peekContent.split('\n').map((lineText, idx) => {
                const lineNo = idx + 1;
                const isTarget = peekLine === lineNo;
                return (
                  <div
                    key={lineNo}
                    ref={isTarget ? peekLineRef : undefined}
                    className={`flex px-3 py-0.5 ${
                      isTarget ? 'bg-[var(--accent)]/20 text-[var(--text-primary)]' : ''
                    }`}
                  >
                    <span className="w-9 shrink-0 select-none text-right pr-3 text-[var(--text-muted)]">
                      {lineNo}
                    </span>
                    <span className="whitespace-pre overflow-x-auto text-[var(--text-secondary)]">
                      {lineText || ' '}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-auto p-4 space-y-4 text-[12px]">
          {/* Symbols */}
          <section>
            <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-1.5">
              <Code2 className="w-3.5 h-3.5" />
              Symbols ({fileSymbolsQuery.data?.length ?? 0})
            </h4>
            {fileSymbolsQuery.isLoading ? (
              <p className="text-[11.5px] text-[var(--text-muted)]">Loading symbols…</p>
            ) : (fileSymbolsQuery.data?.length ?? 0) === 0 ? (
              <p className="text-[11.5px] text-[var(--text-muted)]">No top-level symbols.</p>
            ) : (
              <ul className="space-y-1">
                {fileSymbolsQuery.data?.map((hit) => (
                  <li key={`${hit.symbol}-${hit.line}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setPeekLine(hit.line ?? null);
                        setInspectorTab('code');
                      }}
                      title="Click to jump to line in Source Peek"
                      className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-[6px] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)]/60 font-mono text-[11.5px] text-left cursor-pointer"
                    >
                      <span className="text-[var(--text-primary)] truncate">
                        {hit.symbol || hit.excerpt}
                      </span>
                      {hit.line != null && (
                        <span className="text-[10.5px] text-[var(--text-muted)] shrink-0">
                          :{hit.line}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Imports */}
          <section>
            <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-sky-400/90 mb-1.5">
              <ArrowUpRight className="w-3.5 h-3.5" />
              Imports ({selectedImports.length})
            </h4>
            {selectedImports.length === 0 ? (
              <p className="text-[11.5px] text-[var(--text-muted)]">No local imports.</p>
            ) : (
              <ul className="space-y-1">
                {selectedImports.map((imp) => (
                  <li key={imp}>
                    <button
                      type="button"
                      onClick={() => focusFile(imp)}
                      className="w-full text-left px-2 py-1 rounded-[6px] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)]/60 font-mono text-[11.5px] text-[var(--text-primary)] truncate cursor-pointer"
                    >
                      {imp}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Imported by */}
          <section>
            <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-400/90 mb-1.5">
              <ArrowDownLeft className="w-3.5 h-3.5" />
              Imported by ({selectedImporters.length})
            </h4>
            {selectedImporters.length === 0 ? (
              <p className="text-[11.5px] text-[var(--text-muted)]">
                Not imported by any indexed file.
              </p>
            ) : (
              <ul className="space-y-1">
                {selectedImporters.map((importer) => (
                  <li key={importer}>
                    <button
                      type="button"
                      onClick={() => focusFile(importer)}
                      className="w-full text-left px-2 py-1 rounded-[6px] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)]/60 font-mono text-[11.5px] text-[var(--text-primary)] truncate cursor-pointer"
                    >
                      {importer}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </aside>
  );
};
