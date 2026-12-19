import React, { useState } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  Check,
  CheckCheck,
  Flame,
  Inbox,
  Loader2,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  CortexKnowledgeEntry,
  CortexKnowledgeInput,
  CortexKnowledgeKind,
  CortexProposal,
  CortexSearchHit,
} from '../../../lib/gateway';
import { useProjectCortex } from '../../../hooks/projects/useProjectCortex';
import { useOptionalGateway } from '../../../hooks/gateway/useGatewayConnection';
import { gatewayHasCapability } from '../../../lib/gateway/capabilities';
import { CapabilityUnavailable } from '../../ui/CapabilityUnavailable';
import { useToast } from '../../ui/ToastProvider';

const KINDS: CortexKnowledgeKind[] = ['convention', 'decision', 'pitfall', 'lesson', 'fact'];

const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

interface CortexControlPanelProps {
  projectId: string;
  hasRoot: boolean;
}

type Draft = CortexKnowledgeInput & { id?: string; proposalId?: string };

/**
 * Project Cortex as eay-core serves it: on/off, Core size vs budget, Map stats, the review inbox
 * for agent proposals, approved Knowledge, and opt-in file summaries.
 */
export const CortexControlPanel: React.FC<CortexControlPanelProps> = ({ projectId, hasRoot }) => {
  const { toast } = useToast();
  const health = useOptionalGateway()?.health;
  const cortexCap = gatewayHasCapability(health, 'cortex');
  const c = useProjectCortex(projectId, hasRoot && cortexCap !== false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [showCore, setShowCore] = useState(false);
  const [confirmSummaries, setConfirmSummaries] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchHits, setSearchHits] = useState<CortexSearchHit[] | null>(null);
  const [inspectedDetail, setInspectedDetail] = useState<Record<string, unknown> | null>(null);

  if (cortexCap === false) {
    return (
      <CapabilityUnavailable
        title="Cortex unavailable on this gateway"
        detail="Upgrade eay-core so Project Cortex routes are advertised in /gateway/health capabilities."
        className="px-5 py-6"
      />
    );
  }

  if (!hasRoot) {
    return (
      <div className="px-5 py-4 text-[12px] text-[var(--text-muted)]">
        Project Cortex needs a project folder. Set one in Settings to let agents read a compact index instead of re-reading
        the repository.
      </div>
    );
  }

  const status = c.status.data;
  const enabled = status?.enabled ?? true;
  const proposals = c.proposals.data || [];
  const knowledge = c.knowledge.data || [];
  const budget = status?.settings.core_budget_tokens || 3000;
  const minFiles = status?.settings.min_files ?? 40;
  const coreTokens = c.core.data?.tokens ?? status?.core_tokens ?? 0;
  const budgetPct = Math.min(100, Math.round((coreTokens / budget) * 100));
  const summaries = status?.summaries;
  const hotspots = status?.hotspots || [];
  const belowMinFiles =
    enabled &&
    (status?.active_in_prompt === false ||
      Boolean(status?.map && minFiles > 0 && status.map.files < minFiles));

  const handleSearch = async (rawQuery?: string) => {
    const q = (rawQuery ?? searchInput).trim();
    if (!q) return;
    setSearchBusy(true);
    try {
      const [hits, detail] = await Promise.all([
        c.runSearch(q, 16),
        c.inspectTarget(q).catch(() => null),
      ]);
      setSearchHits(hits);
      setInspectedDetail(detail);
    } catch (e) {
      toast(errMsg(e, 'Cortex search failed'), 'error');
    } finally {
      setSearchBusy(false);
    }
  };

  const handleInspectTarget = async (target: string) => {
    setSearchInput(target);
    setShowInspector(true);
    setSearchBusy(true);
    try {
      const detail = await c.inspectTarget(target);
      setInspectedDetail(detail);
    } catch (e) {
      toast(errMsg(e, 'Failed to inspect target'), 'error');
    } finally {
      setSearchBusy(false);
    }
  };

  const run = async (fn: () => Promise<unknown>, ok: string, fail: string) => {
    try {
      await fn();
      toast(ok, 'success');
    } catch (e) {
      toast(errMsg(e, fail), 'error');
    }
  };

  const saveDraft = async () => {
    if (!draft || !draft.title.trim() || !draft.body.trim()) return;
    const input: CortexKnowledgeInput = {
      kind: draft.kind,
      title: draft.title.trim(),
      body: draft.body.trim(),
      sources: draft.sources,
      pinned: draft.pinned,
    };
    await run(
      () =>
        draft.proposalId
          ? c.approveProposal.mutateAsync({ id: draft.proposalId, edited: input })
          : draft.id
            ? c.updateKnowledge.mutateAsync({ id: draft.id, input })
            : c.createKnowledge.mutateAsync(input),
      draft.proposalId ? 'Approved with your edits.' : 'Knowledge saved.',
      'Failed to save knowledge'
    );
    setDraft(null);
  };

  const editEntry = (k: CortexKnowledgeEntry) =>
    setDraft({ id: k.id, kind: k.kind, title: k.title, body: k.body, sources: k.sources, pinned: k.pinned });
  const editProposal = (p: CortexProposal) =>
    setDraft({ proposalId: p.id, kind: p.kind, title: p.title, body: p.body, sources: p.sources });

  return (
    <section aria-label="Project Cortex control panel" className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      {/* Status strip */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-2.5 text-[12px]">
        <label className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)] cursor-pointer select-none">
          <input
            type="checkbox"
            role="switch"
            aria-label="Project Cortex enabled"
            checked={enabled}
            disabled={!status || c.updateSettings.isPending}
            onChange={(e) =>
              run(
                () => c.updateSettings.mutateAsync({ enabled: e.target.checked }),
                e.target.checked ? 'Cortex on for this project.' : 'Cortex off: agents fall back to reading files.',
                'Failed to update Cortex'
              )
            }
            className="accent-[var(--accent-secondary)]"
          />
          <BrainCircuit className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
          Cortex {enabled ? 'on' : 'off'}
        </label>

        {c.status.isLoading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--text-muted)]" />
        ) : status ? (
          <>
            <button
              type="button"
              onClick={() => setShowCore((v) => !v)}
              className="inline-flex items-center gap-2 font-mono tabular-nums text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Tokens the Core adds to every prompt (cached by the provider when unchanged). Click to preview."
            >
              <span>Core</span>
              <span className="w-16 h-[4px] rounded-full bg-[var(--border-subtle)] overflow-hidden">
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${budgetPct}%`, background: budgetPct > 90 ? 'var(--status-warn)' : 'var(--accent-secondary)' }}
                />
              </span>
              <span>
                {coreTokens.toLocaleString()} / {budget.toLocaleString()} tok
              </span>
            </button>
            <span className="font-mono tabular-nums text-[11px] text-[var(--text-muted)]">
              {status.map ? `${status.map.files} files · ${status.map.symbols} symbols` : 'not indexed yet'} · {status.knowledge}{' '}
              knowledge
              {status.stale_knowledge > 0 && (
                <span className="text-[var(--status-warn)]"> · {status.stale_knowledge} stale</span>
              )}
            </span>
            {belowMinFiles && (
              <button
                type="button"
                onClick={() => setShowInspector(true)}
                title="Project has fewer files than min_files threshold, so Cortex stays out of prompts until lowered."
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-mono bg-[var(--status-warn)]/15 text-[var(--status-warn)] hover:opacity-90 cursor-pointer"
              >
                <span>Idle (&lt; {minFiles} files)</span>
              </button>
            )}
          </>
        ) : c.status.isError ? (
          <span className="text-[var(--status-err)]">{errMsg(c.status.error, 'Cortex unavailable')}</span>
        ) : null}

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowInspector((v) => !v)}
            aria-expanded={showInspector}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] border text-[11.5px] cursor-pointer ${
              showInspector
                ? 'border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Search &amp; Tune
          </button>
          <button
            type="button"
            disabled={c.bootstrap.isPending}
            onClick={() =>
              run(
                async () => {
                  const r = await c.bootstrap.mutateAsync();
                  toast(
                    r.proposed > 0
                      ? `Auto-scanned architecture: ${r.proposed} proposals filed in Review Inbox.`
                      : 'Auto-scan finished (no new proposals needed).',
                    'info'
                  );
                },
                'Architecture scan complete.',
                'Auto-scan failed'
              )
            }
            title="Scan repository manifests, structure, and hotspot modules to propose starter Knowledge"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
          >
            <Wand2 className={`w-3.5 h-3.5 ${c.bootstrap.isPending ? 'animate-pulse' : ''}`} />
            Auto-Scan
          </button>
          <button
            type="button"
            disabled={c.rebuild.isPending}
            onClick={() =>
              run(
                async () => {
                  const r = await c.rebuild.mutateAsync();
                  if (r.migrated_knowledge > 0) toast(`Imported ${r.migrated_knowledge} notes from .eay/memory.md.`, 'info');
                },
                'Cortex rebuilt.',
                'Rebuild failed'
              )
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${c.rebuild.isPending ? 'animate-spin' : ''}`} />
            Rebuild
          </button>
          <button
            type="button"
            onClick={() => setDraft({ kind: 'convention', title: '', body: '' })}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Knowledge
          </button>
        </div>
      </div>

      {showCore && c.core.data && (
        <pre className="mx-5 mb-2.5 max-h-56 overflow-auto rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-[11px] leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap">
          {c.core.data.core}
        </pre>
      )}

      {showInspector && (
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
      )}

      <div className="grid gap-3 px-5 pb-3 lg:grid-cols-2">
        {/* Review inbox */}
        <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          <h3 className="flex items-center gap-2 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
            <Inbox className="w-3.5 h-3.5" />
            Review inbox
            {proposals.length > 0 && (
              <>
                <span
                  aria-label={`${proposals.length} proposals pending`}
                  className="ml-1 rounded-full bg-[var(--accent-secondary)] px-1.5 text-[10px] font-bold text-[var(--accent-fg)]"
                >
                  {proposals.length}
                </span>
                <span className="ml-auto flex items-center gap-1.5 normal-case font-normal">
                  <button
                    type="button"
                    aria-label="Approve all proposals"
                    disabled={c.approveAllProposals.isPending}
                    onClick={() =>
                      run(
                        () => c.approveAllProposals.mutateAsync(),
                        `Approved all ${proposals.length} proposals.`,
                        'Batch approve failed'
                      )
                    }
                    className="px-2 py-0.5 rounded-[5px] text-[10.5px] font-medium text-[var(--status-ok)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    Approve all
                  </button>
                  <button
                    type="button"
                    aria-label="Reject all proposals"
                    disabled={c.rejectAllProposals.isPending}
                    onClick={() =>
                      run(
                        () => c.rejectAllProposals.mutateAsync(),
                        'Cleared review inbox.',
                        'Batch reject failed'
                      )
                    }
                    className="px-2 py-0.5 rounded-[5px] text-[10.5px] font-medium text-[var(--status-err)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    Reject all
                  </button>
                </span>
              </>
            )}
          </h3>
          {proposals.length === 0 ? (
            <p className="px-3 py-3 text-[11.5px] text-[var(--text-muted)]">
              Nothing to review. Agents propose durable facts here; nothing reaches future sessions until you approve it.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] max-h-64 overflow-auto">
              {proposals.map((p) => (
                <li key={p.id} className="px-3 py-2 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-medium text-[var(--text-primary)]">
                        <span className="mr-1.5 font-mono text-[10.5px] text-[var(--text-muted)]">[{p.kind}]</span>
                        {p.title}
                      </p>
                      <p className="text-[11.5px] text-[var(--text-secondary)] whitespace-pre-wrap">{p.body}</p>
                      <p className="text-[10.5px] font-mono text-[var(--text-muted)]">
                        {p.sources.length > 0 && <>{p.sources.join(', ')} · </>}
                        {p.origin_session ? `from ${p.origin_session}` : 'from an agent'}
                        {p.duplicate_of && <> · updates “{p.duplicate_of}”</>}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Approve ${p.title}`}
                        disabled={c.approveProposal.isPending}
                        onClick={() => run(() => c.approveProposal.mutateAsync({ id: p.id }), 'Approved.', 'Approve failed')}
                        className="p-1 rounded-[6px] text-[var(--status-ok)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Edit then approve ${p.title}`}
                        onClick={() => editProposal(p)}
                        className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Reject ${p.title}`}
                        disabled={c.rejectProposal.isPending}
                        onClick={() => run(() => c.rejectProposal.mutateAsync(p.id), 'Rejected.', 'Reject failed')}
                        className="p-1 rounded-[6px] text-[var(--status-err)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Knowledge */}
        <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          <h3 className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
            Knowledge ({knowledge.length})
          </h3>
          {knowledge.length === 0 ? (
            <p className="px-3 py-3 text-[11.5px] text-[var(--text-muted)]">
              No approved knowledge yet. Add conventions, decisions and pitfalls agents should know; Rebuild imports
              .eay/memory.md once.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] max-h-64 overflow-auto">
              {knowledge.map((k) => (
                <li key={k.id} className="flex items-start justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-medium text-[var(--text-primary)]">
                      <span className="mr-1.5 font-mono text-[10.5px] text-[var(--text-muted)]">[{k.kind}]</span>
                      {k.pinned && <Pin aria-label="pinned" className="mr-1 inline w-3 h-3 text-[var(--accent-secondary)]" />}
                      {k.title}
                      {k.stale && (
                        <span
                          className="ml-1.5 inline-flex items-center gap-0.5 text-[10.5px] text-[var(--status-warn)]"
                          title="A source file changed since this was written; agents are told to verify it."
                        >
                          <AlertTriangle className="w-3 h-3" />
                          stale
                        </span>
                      )}
                    </p>
                    <p className="text-[11.5px] text-[var(--text-secondary)] line-clamp-2">{k.body}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {k.stale && (
                      <button
                        type="button"
                        aria-label={`Verify ${k.title}`}
                        title="Confirm this entry is still accurate and refresh its source file hashes"
                        disabled={c.verifyKnowledge.isPending}
                        onClick={() =>
                          run(
                            () => c.verifyKnowledge.mutateAsync(k.id),
                            'Knowledge verified against latest files.',
                            'Verify failed'
                          )
                        }
                        className="p-1 rounded-[6px] text-[var(--status-ok)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Edit ${k.title}`}
                      onClick={() => editEntry(k)}
                      className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${k.title}`}
                      onClick={() => run(() => c.deleteKnowledge.mutateAsync(k.id), 'Deleted.', 'Delete failed')}
                      className="p-1 rounded-[6px] text-[var(--status-err)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Summaries opt-in */}
      {summaries && (
        <div className="flex flex-wrap items-center gap-3 px-5 pb-3 text-[11.5px] text-[var(--text-secondary)]">
          <Sparkles className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
          {status?.settings.summaries_enabled ? (
            <>
              <span className="font-mono tabular-nums">
                Summaries: {summaries.summarized}/{summaries.files} files · {summaries.pending} pending ·{' '}
                {summaries.used_today.toLocaleString()} / {summaries.daily_cap.toLocaleString()} tok today
              </span>
              {summaries.used_today >= summaries.daily_cap && (
                <span className="text-[var(--status-warn)]">Daily cap reached; resumes tomorrow.</span>
              )}
              {summaries.pending > 0 && (
                <button
                  type="button"
                  disabled={c.generateSummaries.isPending}
                  onClick={() =>
                    run(
                      async () => {
                        const r = await c.generateSummaries.mutateAsync(25);
                        toast(`Summarized ${r.summarized} files${r.capped ? ' (daily cap reached)' : ''}.`, 'info');
                      },
                      'Summaries updated.',
                      'Summary generation failed'
                    )
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] border border-[var(--border-subtle)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                >
                  {c.generateSummaries.isPending && <Loader2 className="w-3 h-3 animate-spin" />}
                  Summarize next 25
                </button>
              )}
              <button
                type="button"
                onClick={() => run(() => c.updateSettings.mutateAsync({ summaries_enabled: false }), 'Summaries off.', 'Failed')}
                className="text-[var(--text-muted)] hover:underline cursor-pointer"
              >
                Turn off
              </button>
            </>
          ) : confirmSummaries ? (
            <>
              <span>
                Summarize {summaries.pending} files with an LLM: about{' '}
                <strong className="font-mono tabular-nums">
                  {(summaries.estimated_input_tokens + summaries.estimated_output_tokens).toLocaleString()}
                </strong>{' '}
                tokens once, then only changed files. Daily cap {summaries.daily_cap.toLocaleString()} tokens.
              </span>
              <button
                type="button"
                onClick={() =>
                  run(
                    async () => {
                      await c.updateSettings.mutateAsync({ summaries_enabled: true });
                      setConfirmSummaries(false);
                    },
                    'Summaries enabled.',
                    'Failed to enable summaries'
                  )
                }
                className="px-2 py-0.5 rounded-[6px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
              >
                Enable
              </button>
              <button type="button" onClick={() => setConfirmSummaries(false)} className="text-[var(--text-muted)] cursor-pointer">
                Cancel
              </button>
            </>
          ) : (
            <>
              <span>File summaries are off (optional, uses LLM tokens).</span>
              <button
                type="button"
                onClick={() => setConfirmSummaries(true)}
                className="text-[var(--accent-secondary)] hover:underline cursor-pointer"
              >
                See cost estimate
              </button>
            </>
          )}
        </div>
      )}

      {/* Knowledge editor (new, edit, or edit-then-approve a proposal) */}
      {draft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          onClick={() => setDraft(null)}
        >
          <form
            aria-label="Knowledge editor"
            onSubmit={(e) => {
              e.preventDefault();
              void saveDraft();
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg space-y-3 rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 shadow-2xl"
          >
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              {draft.proposalId ? 'Edit and approve' : draft.id ? 'Edit knowledge' : 'New knowledge'}
            </h3>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Knowledge kind">
              {KINDS.map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={draft.kind === k}
                  onClick={() => setDraft({ ...draft, kind: k })}
                  className={`px-2 py-1 rounded-[7px] text-[11.5px] border cursor-pointer ${
                    draft.kind === k
                      ? 'border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            <input
              autoFocus
              required
              maxLength={120}
              aria-label="Knowledge title"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="Title (e.g. Amounts are integer cents)"
              className="w-full px-3 py-2 text-[13px] rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
            />
            <textarea
              required
              rows={4}
              aria-label="Knowledge body"
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              placeholder="The fact in 1-3 sentences, for an agent that has not read the code."
              className="w-full px-3 py-2 text-[12.5px] rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
            />
            <input
              aria-label="Source files"
              value={(draft.sources || []).join(', ')}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  sources: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              placeholder="Source files, comma separated (marks the entry stale when they change)"
              className="w-full px-3 py-1.5 text-[12px] font-mono rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
            />
            {!draft.proposalId && (
              <label className="inline-flex items-center gap-2 text-[12px] text-[var(--text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(draft.pinned)}
                  onChange={(e) => setDraft({ ...draft, pinned: e.target.checked })}
                  className="accent-[var(--accent-secondary)]"
                />
                Pin (listed first in the Core)
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDraft(null)} className="px-3 py-1.5 text-[12px] text-[var(--text-secondary)]">
                Cancel
              </button>
              <button
                type="submit"
                disabled={!draft.title.trim() || !draft.body.trim()}
                className="px-3.5 py-1.5 rounded-[8px] text-[12px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 cursor-pointer"
              >
                {draft.proposalId ? 'Approve' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
