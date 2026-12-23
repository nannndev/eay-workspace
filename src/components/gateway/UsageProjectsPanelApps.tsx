import React from 'react';
import { GatewayAnalytics } from '../../types/gateway';

interface UsageProjectsPanelAppsProps {
  apps: NonNullable<GatewayAnalytics['apps']>;
  days: number;
  /** Selected app; '' is the requests with no known app, null is every app. */
  app: string | null;
  onChangeApp: (app: string | null) => void;
}

/** Usage per app. Picking a row narrows the charts below to that app. */
export const UsageProjectsPanelApps: React.FC<UsageProjectsPanelAppsProps> = ({
  apps,
  days,
  app,
  onChangeApp,
}) => {
  const sum = (field: 'requests' | 'tokens' | 'cost') => apps.reduce((total, a) => total + a[field], 0);
  const rows = [
    { id: null, label: 'All apps', requests: sum('requests'), tokens: sum('tokens'), cost: sum('cost') },
    ...apps.map((a) => ({ ...a, id: a.app ?? '', label: a.app ?? 'Unknown' })),
  ];

  return (
    <div className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5">
      <div className="text-xs font-semibold text-[var(--text-primary)]">
        Usage by App (Last {days} Days)
      </div>
      <div role="group" aria-label="Filter usage by app" className="space-y-0.5">
        {rows.map((row) => (
          <button
            key={row.id ?? 'all-apps'}
            type="button"
            aria-pressed={app === row.id}
            onClick={() => onChangeApp(row.id)}
            className={`w-full flex items-center justify-between gap-2 px-2 py-1 text-xs font-mono tabular-nums text-left rounded-[var(--radius-sm)] cursor-pointer transition-colors ${
              app === row.id
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/40'
            }`}
          >
            <span className="truncate">{row.label}</span>
            <span className="text-[var(--text-muted)] shrink-0">
              {row.requests.toLocaleString()}r · {row.tokens.toLocaleString()} · ${row.cost.toFixed(3)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};
