import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useGateway } from '../../../hooks/gateway/useGatewayConnection';
import { clearUsageLogs } from '../../../lib/gateway';
import { formatLatency } from '../../../lib/gateway/format/gatewayAgentStatsFormat';
import type { GatewayUsageRow } from '../../../types/gateway';
import { ProviderIcon } from '../ProviderIcon';

interface UsagePanelLogProps {
  rows: GatewayUsageRow[];
  onNotice: (msg: string) => void;
}

/** Latest upstream attempts (GET /gateway/usage) and the button that deletes all usage history. */
export const UsagePanelLog: React.FC<UsagePanelLogProps> = ({ rows, onNotice }) => {
  const { config, isConnected, refresh } = useGateway();
  const [confirmClear, setConfirmClear] = useState(false);

  const handleClearUsage = async () => {
    try {
      await clearUsageLogs(config);
      setConfirmClear(false);
      await refresh();
      onNotice('Usage history and analytics cleared.');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Failed to clear usage.');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)] m-0">
            Upstream Request Log ({rows.length})
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 m-0">
            The latest upstream attempts, failovers included. Not limited by the range above.
          </p>
        </div>
        {isConnected && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2.5 py-1 text-xs text-[var(--text-secondary)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleClearUsage}
                  className="px-3 py-1 text-xs font-semibold rounded-[var(--radius-sm)] bg-red-500/20 border border-red-500/50 text-red-300"
                >
                  Delete all usage history
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-red-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear usage</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-6 text-xs text-[var(--text-muted)]">
            No usage attempts recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] bg-[var(--bg-canvas)]/60">
                  <th className="px-3.5 py-2.5 font-medium">Time</th>
                  <th className="px-3.5 py-2.5 font-medium">Provider / Model</th>
                  <th className="px-3.5 py-2.5 font-medium">App / Agent / Team</th>
                  <th className="px-3.5 py-2.5 font-medium">Status</th>
                  <th className="px-3.5 py-2.5 font-medium text-right">Tokens (in/out)</th>
                  <th className="px-3.5 py-2.5 font-medium text-right">Latency</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b last:border-b-0 border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]/40"
                  >
                    <td className="px-3.5 py-2 text-[var(--text-muted)] whitespace-nowrap">
                      {new Date(row.ts * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}
                    </td>
                    <td className="px-3.5 py-2 text-[var(--text-primary)]">
                      <span className="inline-flex items-start gap-1.5" title={`${row.provider}/${row.model}`}>
                        <ProviderIcon value={row.provider || row.model} size={13} />
                        <span className="break-all">
                          {row.provider}/{row.model}
                        </span>
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-[var(--text-secondary)] whitespace-nowrap">
                      {[row.app, row.agent, row.team, row.key_name].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="px-3.5 py-2 whitespace-nowrap">
                      <span
                        className={
                          row.status_code >= 400 || row.status === 'error'
                            ? 'text-red-400'
                            : 'text-emerald-400'
                        }
                        title={row.error || undefined}
                      >
                        {row.status} ({row.status_code})
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-right text-[var(--text-secondary)] whitespace-nowrap">
                      {row.input_tokens.toLocaleString('en-US')} / {row.output_tokens.toLocaleString('en-US')}
                    </td>
                    <td className="px-3.5 py-2 text-right text-[var(--text-muted)] whitespace-nowrap">
                      {formatLatency(row.duration_ms)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
