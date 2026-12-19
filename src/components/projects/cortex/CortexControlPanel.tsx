import React, { useState } from 'react';
import {
  BrainCircuit,
  Loader2,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  CortexKnowledgeEntry,
  CortexKnowledgeInput,
  CortexProposal,
  CortexSearchHit,
} from '../../../lib/gateway';
import { useProjectCortex } from '../../../hooks/projects/useProjectCortex';
import { useOptionalGateway } from '../../../hooks/gateway/useGatewayConnection';
import { gatewayHasCapability } from '../../../lib/gateway/capabilities';
import { CapabilityUnavailable } from '../../ui/CapabilityUnavailable';
import { useToast } from '../../ui/ToastProvider';
import { CortexControlPanelInspector } from './CortexControlPanelInspector';
import { CortexControlPanelReviewInbox } from './CortexControlPanelReviewInbox';
import { CortexControlPanelKnowledgeList } from './CortexControlPanelKnowledgeList';
import { CortexControlPanelKnowledgeEditor } from './CortexControlPanelKnowledgeEditor';
import type { Draft } from './CortexControlPanelKnowledgeEditor';


const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

interface CortexControlPanelProps {
  projectId: string;
  hasRoot: boolean;
}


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
        <CortexControlPanelInspector
          c={c}
          run={run}
          budget={budget}
          minFiles={minFiles}
          hotspots={hotspots}
          searchInput={searchInput}
          setSearchInput={setSearchInput}
          searchBusy={searchBusy}
          searchHits={searchHits}
          inspectedDetail={inspectedDetail}
          handleSearch={handleSearch}
          handleInspectTarget={handleInspectTarget}
        />
      )}

      <div className="grid gap-3 px-5 pb-3 lg:grid-cols-2">
        {/* Review inbox */}
        <CortexControlPanelReviewInbox c={c} run={run} proposals={proposals} editProposal={editProposal} />

        {/* Knowledge */}
        <CortexControlPanelKnowledgeList c={c} run={run} knowledge={knowledge} editEntry={editEntry} />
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
        <CortexControlPanelKnowledgeEditor draft={draft} setDraft={setDraft} saveDraft={saveDraft} />
      )}
    </section>
  );
};
