import React from 'react';
import { ChevronDown, X } from 'lucide-react';
import { GatewayMcpServer } from '../../../types/gateway';
import { BUILTIN_PROJECT_TOOLS, SAFETY_DENY_PRESETS } from '../agentConstants';

interface AgentToolPolicyEditorProps {
  open: boolean;
  onToggleOpen: () => void;
  allowList: string[];
  denyList: string[];
  customAllowInput: string;
  customDenyInput: string;
  onChangeAllowList: React.Dispatch<React.SetStateAction<string[]>>;
  onChangeDenyList: React.Dispatch<React.SetStateAction<string[]>>;
  onChangeCustomAllowInput: (val: string) => void;
  onChangeCustomDenyInput: (val: string) => void;
  mcpServers: GatewayMcpServer[];
  discoveredMcpTools: Record<string, Array<{ name: string; description?: string }>>;
}

function togglePatternInList(
  pattern: string,
  setter: React.Dispatch<React.SetStateAction<string[]>>
) {
  const trimmed = pattern.trim();
  if (!trimmed) return;
  setter((prev) =>
    prev.includes(trimmed) ? prev.filter((p) => p !== trimmed) : [...prev, trimmed]
  );
}

function commitCommaPatterns(
  raw: string,
  setter: React.Dispatch<React.SetStateAction<string[]>>,
  clearInput: () => void
) {
  const items = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (items.length === 0) return;
  setter((prev) => Array.from(new Set([...prev, ...items])));
  clearInput();
}

export const AgentToolPolicyEditor: React.FC<AgentToolPolicyEditorProps> = ({
  open,
  onToggleOpen,
  allowList,
  denyList,
  customAllowInput,
  customDenyInput,
  onChangeAllowList,
  onChangeDenyList,
  onChangeCustomAllowInput,
  onChangeCustomDenyInput,
  mcpServers,
  discoveredMcpTools,
}) => {
  return (
    <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/40 p-3 space-y-2.5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onToggleOpen}
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
          />
          <span>Tool Allow / Deny Rules</span>
        </button>
        <div className="flex items-center gap-1.5 text-[10px] font-mono">
          {allowList.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
              allow: {allowList.length}
            </span>
          )}
          {denyList.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300">
              deny: {denyList.length}
            </span>
          )}
          {allowList.length === 0 && denyList.length === 0 && (
            <span className="text-[var(--text-muted)]">No custom filters</span>
          )}
        </div>
      </div>

      {open && (
        <div className="space-y-3 pt-1 border-t border-[var(--border-subtle)]/60">
          {/* Allow Section */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="text-emerald-400 font-semibold">
                ALLOWLIST (empty = allow all permitted by Tool Mode)
              </span>
              {allowList.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeAllowList([])}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1">
              {BUILTIN_PROJECT_TOOLS.map((t) => {
                const active = allowList.includes(t.pattern);
                return (
                  <button
                    key={`allow-${t.pattern}`}
                    type="button"
                    title={t.desc}
                    onClick={() => togglePatternInList(t.pattern, onChangeAllowList)}
                    className={`px-2 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {t.pattern}
                  </button>
                );
              })}
              {mcpServers.map((srv) => {
                const pat = `${srv.name}/*`;
                const active = allowList.includes(pat);
                return (
                  <button
                    key={`allow-mcp-${srv.name}`}
                    type="button"
                    onClick={() => togglePatternInList(pat, onChangeAllowList)}
                    className={`px-2 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {pat}
                  </button>
                );
              })}
            </div>

            {Object.entries(discoveredMcpTools).map(([srvName, srvTools]) =>
              srvTools.length > 0 ? (
                <div key={`disc-allow-${srvName}`} className="flex flex-wrap gap-1 pt-0.5">
                  {srvTools.map((tool) => {
                    const pat = `${srvName}/${tool.name}`;
                    const active = allowList.includes(pat);
                    return (
                      <button
                        key={`allow-tool-${pat}`}
                        type="button"
                        title={tool.description || pat}
                        onClick={() => togglePatternInList(pat, onChangeAllowList)}
                        className={`px-1.5 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {pat}
                      </button>
                    );
                  })}
                </div>
              ) : null
            )}

            {allowList.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {allowList.map((pat) => (
                  <span
                    key={`active-allow-${pat}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-200"
                  >
                    <span>{pat}</span>
                    <button
                      type="button"
                      onClick={() => onChangeAllowList((prev) => prev.filter((x) => x !== pat))}
                      className="hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={customAllowInput}
                onChange={(e) => onChangeCustomAllowInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && customAllowInput.trim()) {
                    e.preventDefault();
                    commitCommaPatterns(customAllowInput, onChangeAllowList, () =>
                      onChangeCustomAllowInput('')
                    );
                  }
                }}
                placeholder="Add custom allow pattern (e.g. github/*, read_*) + Enter"
                className="flex-1 px-2.5 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
              {customAllowInput.trim() && (
                <button
                  type="button"
                  onClick={() =>
                    commitCommaPatterns(customAllowInput, onChangeAllowList, () =>
                      onChangeCustomAllowInput('')
                    )
                  }
                  className="px-2 py-1 text-[10px] font-mono rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer"
                >
                  Add
                </button>
              )}
            </div>
          </div>

          {/* Deny Section */}
          <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]/50">
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="text-rose-400 font-semibold">
                DENYLIST (always blocked, overrides allowlist)
              </span>
              {denyList.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeDenyList([])}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1">
              {SAFETY_DENY_PRESETS.map((d) => {
                const active = denyList.includes(d.pattern);
                return (
                  <button
                    key={`deny-${d.pattern}`}
                    type="button"
                    onClick={() => togglePatternInList(d.pattern, onChangeDenyList)}
                    className={`px-2 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                      active
                        ? 'border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-200'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {active ? '✕ ' : '+ '}
                    {d.label}
                  </button>
                );
              })}
            </div>

            {denyList.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {denyList.map((pat) => (
                  <span
                    key={`active-deny-${pat}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-200"
                  >
                    <span>{pat}</span>
                    <button
                      type="button"
                      onClick={() => onChangeDenyList((prev) => prev.filter((x) => x !== pat))}
                      className="hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={customDenyInput}
                onChange={(e) => onChangeCustomDenyInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && customDenyInput.trim()) {
                    e.preventDefault();
                    commitCommaPatterns(customDenyInput, onChangeDenyList, () =>
                      onChangeCustomDenyInput('')
                    );
                  }
                }}
                placeholder="Add custom deny pattern (e.g. *delete*, *drop*) + Enter"
                className="flex-1 px-2.5 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
              {customDenyInput.trim() && (
                <button
                  type="button"
                  onClick={() =>
                    commitCommaPatterns(customDenyInput, onChangeDenyList, () =>
                      onChangeCustomDenyInput('')
                    )
                  }
                  className="px-2 py-1 text-[10px] font-mono rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer"
                >
                  Add
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
