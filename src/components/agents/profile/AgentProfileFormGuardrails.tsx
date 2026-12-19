import React from 'react';
import { ToolPolicy } from '../../../types/gateway';
import { CustomSelect } from '../../ui/CustomSelect';

interface AgentProfileFormGuardrailsProps {
  policyMode: NonNullable<ToolPolicy['mode']>;
  setPolicyMode: React.Dispatch<React.SetStateAction<NonNullable<ToolPolicy['mode']>>>;
  policyApproval: NonNullable<ToolPolicy['approval']>;
  setPolicyApproval: React.Dispatch<React.SetStateAction<NonNullable<ToolPolicy['approval']>>>;
  maxSubagents: number;
  setMaxSubagents: React.Dispatch<React.SetStateAction<number>>;
  agentTemp: number;
  setAgentTemp: React.Dispatch<React.SetStateAction<number>>;
  agentMaxTokens: string;
  setAgentMaxTokens: React.Dispatch<React.SetStateAction<string>>;
}

/** Tool mode, approval gate, max subagents, temperature and max tokens controls of the agent form. */
export const AgentProfileFormGuardrails: React.FC<AgentProfileFormGuardrailsProps> = ({
  policyMode,
  setPolicyMode,
  policyApproval,
  setPolicyApproval,
  maxSubagents,
  setMaxSubagents,
  agentTemp,
  setAgentTemp,
  agentMaxTokens,
  setAgentMaxTokens,
}) => (
  <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 space-y-3">
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div>
        <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Tool Mode</label>
        <CustomSelect
          mono
          value={policyMode}
          onChange={(val) => setPolicyMode(val as NonNullable<ToolPolicy['mode']>)}
          options={[
            {
              value: 'all',
              label: 'all (Read & Write)',
              sublabel: 'All permitted workspace & MCP tools',
            },
            {
              value: 'read_only',
              label: 'read_only (Safe)',
              sublabel: 'Only tools marked readOnlyHint',
            },
            {
              value: 'none',
              label: 'none (Chat only)',
              sublabel: 'Disable all gateway MCP & file tools',
            },
          ]}
        />
      </div>
      <div>
        <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
          Approval Gate
        </label>
        <CustomSelect
          mono
          value={policyApproval}
          onChange={(val) => setPolicyApproval(val as NonNullable<ToolPolicy['approval']>)}
          options={[
            {
              value: 'auto',
              label: 'auto (Immediate)',
              sublabel: 'Run tools without waiting for approval',
            },
            {
              value: 'manual_for_writes',
              label: 'manual_for_writes',
              sublabel: 'Ask human approval before file/state writes',
            },
            {
              value: 'manual',
              label: 'manual (Strict)',
              sublabel: 'Ask human approval before every tool call',
            },
          ]}
        />
      </div>
    </div>

    {/* Max Subagents Selector */}
    <div>
      <div className="flex items-center justify-between text-[11px] mb-1.5">
        <span className="text-[var(--text-secondary)]">
          Max Subagents (<code className="font-mono">eay_delegate</code>)
        </span>
        <span className="text-[10px] font-mono text-[var(--text-muted)]">
          {maxSubagents === 0
            ? 'Delegation disabled'
            : `Can spawn up to ${maxSubagents} child worker${maxSubagents > 1 ? 's' : ''}`}
        </span>
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {[
          { val: 0, label: 'Off (0)' },
          { val: 1, label: '1' },
          { val: 2, label: '2' },
          { val: 3, label: '3' },
          { val: 5, label: '5' },
          { val: 8, label: '8 (Max)' },
        ].map((opt) => (
          <button
            key={opt.val}
            type="button"
            onClick={() => setMaxSubagents(opt.val)}
            className={`py-1.5 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
              maxSubagents === opt.val
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>

    {/* Temperature & Max Tokens */}
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[var(--border-subtle)]/70">
      <div>
        <div className="flex items-center justify-between text-[11px] mb-1">
          <label htmlFor="agent-temp-input" className="text-[var(--text-secondary)]">
            Temperature
          </label>
          <span className="font-mono text-[var(--text-primary)] tabular-nums">
            {agentTemp.toFixed(1)}
          </span>
        </div>
        <input
          id="agent-temp-input"
          type="range"
          min={0}
          max={1.5}
          step={0.1}
          value={agentTemp}
          onChange={(e) => setAgentTemp(Number(e.target.value))}
          className="w-full accent-[var(--accent)] cursor-pointer h-1.5 rounded-lg bg-[var(--bg-surface)]"
        />
        <div className="flex items-center justify-between gap-1 mt-1.5">
          {[
            { val: 0.1, label: '0.1 Precise' },
            { val: 0.3, label: '0.3 Balanced' },
            { val: 0.7, label: '0.7 Creative' },
          ].map((p) => (
            <button
              key={p.val}
              type="button"
              onClick={() => setAgentTemp(p.val)}
              className={`px-1.5 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                Math.abs(agentTemp - p.val) < 0.05
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between text-[11px] mb-1">
          <label htmlFor="agent-max-tokens-input" className="text-[var(--text-secondary)]">
            Max Output Tokens
          </label>
          <span className="font-mono text-[10px] text-[var(--text-muted)]">
            {agentMaxTokens ? `${agentMaxTokens} tok` : 'Provider default'}
          </span>
        </div>
        <div className="flex flex-wrap gap-1 mb-1.5">
          {[
            { val: '', label: 'Auto' },
            { val: '2048', label: '2K' },
            { val: '4096', label: '4K' },
            { val: '8192', label: '8K' },
            { val: '16384', label: '16K' },
          ].map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setAgentMaxTokens(p.val)}
              className={`px-2 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                agentMaxTokens === p.val
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <input
          id="agent-max-tokens-input"
          type="number"
          min={128}
          step={256}
          value={agentMaxTokens}
          onChange={(e) => setAgentMaxTokens(e.target.value)}
          placeholder="Auto (or custom token limit)"
          className="w-full px-2.5 py-1 text-[11px] font-mono tabular-nums rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
        />
      </div>
    </div>
  </div>
);
