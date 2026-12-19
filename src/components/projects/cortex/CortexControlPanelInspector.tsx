import React from 'react';
import { Flame, Loader2, Search } from 'lucide-react';
import type { CortexHotspot, CortexSearchHit } from '../../../lib/gateway';
import type { useProjectCortex } from '../../../hooks/projects/useProjectCortex';

type ProjectCortex = ReturnType<typeof useProjectCortex>;

interface CortexControlPanelInspectorProps {
  c: ProjectCortex;
  run: (fn: () => Promise<unknown>, ok: string, fail: string) => Promise<void>;
  budget: number;
  minFiles: number;
  hotspots: CortexHotspot[];
  searchInput: string;
  setSearchInput: (value: string) => void;
  searchBusy: boolean;
  searchHits: CortexSearchHit[] | null;
  inspectedDetail: Record<string, unknown> | null;
  handleSearch: (rawQuery?: string) => Promise<void>;
  handleInspectTarget: (target: string) => Promise<void>;
}

export const CortexControlPanelInspector: React.FC<CortexControlPanelInspectorProps> = ({
  c,
  run,
  budget,
  minFiles,
  hotspots,
  searchInput,
  setSearchInput,
  searchBusy,
  searchHits,
  inspectedDetail,
  handleSearch,
  handleInspectTarget,
}) => (
    <div className="mx-5 mb-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-3 text-[12px]">
      {/* Budget & min_files controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-mono text-[var(--text-muted)] mr-1">Core budget:</span>
          {[1200, 2400, 4000, 8000].map((tok) => (
            <button
              key={tok}
              type="button"
              onClick={() =>
                run(
                  () => c.updateSettings.mutateAsync({ core_budget_tokens: tok }),
                  `Core budget set to ${tok.toLocaleString()} tokens.`,
                  'Failed to update budget'
                )
              }
              className={`px-2 py-0.5 rounded-[6px] font-mono text-[11px] border cursor-pointer ${
                budget === tok
                  ? 'border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tok.toLocaleString()} tok
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-mono text-[var(--text-muted)] mr-1">Inject threshold:</span>
          {[
            { label: 'Always (0 files)', value: 0 },
            { label: 'Auto (≥ 40 files)', value: 40 },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() =>
                run(
                  () => c.updateSettings.mutateAsync({ min_files: opt.value }),
                  opt.value === 0 ? 'Cortex now injects on every project size.' : 'Cortex auto-activates at 40+ files.',
                  'Failed to update threshold'
                )
              }
              className={`px-2 py-0.5 rounded-[6px] font-mono text-[11px] border cursor-pointer ${
                minFiles === opt.value
                  ? 'border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Hotspots quick pills */}
      {hotspots.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-muted)] mr-1">
            <Flame className="w-3 h-3 text-[var(--accent-secondary)]" />
            Hotspots:
          </span>
          {hotspots.map((h) => (
            <button
              key={h.path}
              type="button"
              onClick={() => void handleInspectTarget(h.path)}
              className="px-2 py-0.5 rounded-[6px] font-mono text-[11px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {h.path} ({h.importers})
            </button>
          ))}
        </div>
      )}

      {/* Live Cortex search & target inspector */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSearch();
        }}
        className="flex items-center gap-2"
      >
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            aria-label="Search Cortex symbols, files, or knowledge"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Query symbol (camelCase/snake_case), suffix path (e.g. token.rs), or knowledge…"
            className="w-full pl-8 pr-3 py-1.5 rounded-[7px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[12px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
          />
        </div>
        <button
          type="submit"
          disabled={searchBusy || !searchInput.trim()}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[7px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 cursor-pointer"
        >
          {searchBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
          Query
        </button>
      </form>

      {(inspectedDetail || searchHits) && (
        <div className="grid gap-2.5 lg:grid-cols-2">
          {searchHits && (
            <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 max-h-48 overflow-auto space-y-1">
              <div className="text-[10.5px] font-mono uppercase text-[var(--text-muted)]">
                Search hits ({searchHits.length})
              </div>
              {searchHits.length === 0 ? (
                <p className="text-[11.5px] text-[var(--text-muted)]">No Cortex matches.</p>
              ) : (
                searchHits.map((h, idx) => (
                  <button
                    key={`${h.kind}-${h.path}-${h.line || idx}`}
                    type="button"
                    onClick={() => void handleInspectTarget(h.symbol || h.path)}
                    className="w-full text-left px-2 py-1 rounded-[5px] hover:bg-[var(--bg-hover)] font-mono text-[11px] flex items-baseline gap-1.5 cursor-pointer"
                  >
                    <span className="text-[var(--accent-secondary)] shrink-0">[{h.kind}]</span>
                    <span className="text-[var(--text-primary)] truncate">
                      {h.path}
                      {h.line ? `:${h.line}` : ''}
                    </span>
                    <span className="text-[var(--text-muted)] truncate">— {h.excerpt}</span>
                  </button>
                ))
              )}
            </div>
          )}
          {inspectedDetail && (
            <pre className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 max-h-48 overflow-auto text-[11px] font-mono text-[var(--text-secondary)] whitespace-pre-wrap m-0">
              {JSON.stringify(inspectedDetail, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
);
