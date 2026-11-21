import React, { useState } from 'react';
import { Check, Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import { GatewayConfig, GatewayProject, GatewayVirtualKey } from '../types/gateway';
import {
  createVirtualKey,
  deleteVirtualKey,
  linkKeyToProject,
  toggleVirtualKey,
} from '../lib/gatewayClient';

interface VirtualKeysPanelProps {
  config: GatewayConfig;
  isConnected: boolean;
  keys: GatewayVirtualKey[];
  projects: GatewayProject[];
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}

export const VirtualKeysPanel: React.FC<VirtualKeysPanelProps> = ({
  config,
  isConnected,
  keys,
  projects,
  onRefresh,
  onNotice,
}) => {
  const [name, setName] = useState('');
  const [allowedProviders, setAllowedProviders] = useState('');
  const [rateLimit, setRateLimit] = useState('');
  const [maxTokens, setMaxTokens] = useState('');
  const [maxCost, setMaxCost] = useState('');
  const [maxConcurrent, setMaxConcurrent] = useState('');
  const [defaultSkills, setDefaultSkills] = useState('');
  const [policyMode, setPolicyMode] = useState<'all' | 'read_only' | 'none'>('all');
  const [policyApproval, setPolicyApproval] = useState<'auto' | 'manual_for_writes' | 'manual'>('auto');
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const payload: Parameters<typeof createVirtualKey>[1] = {
        name: name.trim(),
        tool_policy: { mode: policyMode, approval: policyApproval },
      };
      const provs = allowedProviders
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (provs.length > 0) payload.allowed_providers = provs;
      if (rateLimit.trim()) payload.rate_limit_per_min = Number(rateLimit);
      if (maxTokens.trim()) payload.max_tokens_budget = Number(maxTokens);
      if (maxCost.trim()) payload.max_cost_usd = Number(maxCost);
      if (maxConcurrent.trim()) payload.max_concurrent = Number(maxConcurrent);
      const sk = defaultSkills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (sk.length > 0) payload.default_skills = sk;

      const res = await createVirtualKey(config, payload);
      if (res.key) setRevealedSecret(res.key);
      setName('');
      setAllowedProviders('');
      setRateLimit('');
      setMaxTokens('');
      setMaxCost('');
      setMaxConcurrent('');
      setDefaultSkills('');
      await onRefresh();
      onNotice('Virtual key created. Copy the secret now — it is shown once.');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Failed to create virtual key.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* One-time created secret reveal */}
      {revealedSecret && (
        <div className="p-4 rounded-[var(--radius-base)] border border-emerald-500/50 bg-emerald-500/10 space-y-2">
          <div className="text-xs font-semibold text-emerald-300">
            New Virtual Key Created (shown once — save it securely)
          </div>
          <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-strong)] font-mono text-xs text-[var(--text-primary)]">
            <span className="truncate">{revealedSecret}</span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(revealedSecret);
                setCopiedSecret(true);
                window.setTimeout(() => setCopiedSecret(false), 1600);
              }}
              className="inline-flex items-center gap-1 shrink-0 text-[var(--accent)]"
            >
              {copiedSecret ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Existing keys list */}
        <div className="lg:col-span-7 space-y-3">
          {keys.length === 0 ? (
            <div className="p-8 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center">
              <KeyRound className="w-6 h-6 text-[var(--text-muted)] mx-auto mb-2" />
              <div className="text-sm font-medium text-[var(--text-primary)]">
                No virtual keys created
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Issue scoped <code className="font-mono">gw-sk-…</code> keys with per-app token/USD budgets, concurrency caps, rate limits, and tool policies.
              </p>
            </div>
          ) : (
            keys.map((k) => (
              <div
                key={k.id}
                className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {k.name}
                    </div>
                    <div className="text-xs font-mono text-[var(--text-muted)] mt-0.5 tabular-nums">
                      {k.prefix || k.id} · {k.enabled ? 'Active' : 'Disabled'}
                      {k.total_requests !== undefined ? ` · ${k.total_requests} reqs` : ''}
                      {k.total_tokens !== undefined ? ` · ${k.total_tokens.toLocaleString()} tok` : ''}
                      {k.total_cost_usd !== undefined ? ` · $${k.total_cost_usd.toFixed(4)}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleVirtualKey(config, k.id, !k.enabled);
                        await onRefresh();
                      }}
                      className="px-2.5 py-1 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {k.enabled ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteVirtualKey(config, k.id);
                        await onRefresh();
                      }}
                      className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Limits metadata */}
                <div className="text-[11px] font-mono text-[var(--text-secondary)] flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
                  {k.allowed_providers && k.allowed_providers.length > 0 && (
                    <span>providers: {k.allowed_providers.join(', ')}</span>
                  )}
                  {k.rate_limit_per_min ? <span>rpm: {k.rate_limit_per_min}</span> : null}
                  {k.max_concurrent ? <span>concurrent: {k.max_concurrent}</span> : null}
                  {k.max_tokens_budget ? (
                    <span>cap: {k.max_tokens_budget.toLocaleString()} tok</span>
                  ) : null}
                  {k.max_cost_usd ? <span>budget: ${k.max_cost_usd}</span> : null}
                  {k.tool_policy?.mode ? <span>tools: {k.tool_policy.mode}</span> : null}
                </div>

                {/* Link to Project */}
                <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs">
                  <span className="text-[var(--text-muted)]">Linked Project</span>
                  <select
                    value={k.project || ''}
                    onChange={async (e) => {
                      await linkKeyToProject(config, k.id, e.target.value || null);
                      await onRefresh();
                      onNotice('Updated key project link.');
                    }}
                    className="px-2.5 py-1 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  >
                    <option value="">None (unlinked)</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.id})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Create Virtual Key Form */}
        <form
          onSubmit={handleCreate}
          className="lg:col-span-5 p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3.5"
        >
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            Issue Virtual Key (gw-sk-…)
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Key Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="cursor-work, ci-bot, research-app"
              className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              Allowed Providers (comma-separated, empty = all)
            </label>
            <input
              type="text"
              value={allowedProviders}
              onChange={(e) => setAllowedProviders(e.target.value)}
              placeholder="claude, deepseek, codex"
              className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                Rate Limit / min
              </label>
              <input
                type="number"
                min={1}
                value={rateLimit}
                onChange={(e) => setRateLimit(e.target.value)}
                placeholder="30"
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                Max Concurrent
              </label>
              <input
                type="number"
                min={1}
                value={maxConcurrent}
                onChange={(e) => setMaxConcurrent(e.target.value)}
                placeholder="4"
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                Max Token Budget
              </label>
              <input
                type="number"
                min={1000}
                value={maxTokens}
                onChange={(e) => setMaxTokens(e.target.value)}
                placeholder="500000"
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                Max Cost (USD)
              </label>
              <input
                type="number"
                min={0.1}
                step={0.5}
                value={maxCost}
                onChange={(e) => setMaxCost(e.target.value)}
                placeholder="10.0"
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                Tool Policy Mode
              </label>
              <select
                value={policyMode}
                onChange={(e) => setPolicyMode(e.target.value as 'all' | 'read_only' | 'none')}
                className="w-full px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
              >
                <option value="all">all</option>
                <option value="read_only">read_only</option>
                <option value="none">none</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                Tool Approval
              </label>
              <select
                value={policyApproval}
                onChange={(e) =>
                  setPolicyApproval(e.target.value as 'auto' | 'manual_for_writes' | 'manual')
                }
                className="w-full px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
              >
                <option value="auto">auto</option>
                <option value="manual_for_writes">manual_for_writes</option>
                <option value="manual">manual</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              Default Skills (comma-separated)
            </label>
            <input
              type="text"
              value={defaultSkills}
              onChange={(e) => setDefaultSkills(e.target.value)}
              placeholder="rust, reviewer"
              className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={!isConnected || busy || !name.trim()}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Virtual Key</span>
          </button>
        </form>
      </div>
    </div>
  );
};
