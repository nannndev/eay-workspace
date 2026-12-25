import React from 'react';
import { GatewayAnalytics } from '../../../types/gateway';
import { UsageBreakdownHeader, UsageBreakdownNumbers, usageCardClass } from './UsagePanelBreakdown';

interface UsagePanelAppsProps {
  apps: NonNullable<GatewayAnalytics['apps']>;
  /** Selected app; '' is the requests with no known app, null is every app. */
  app: string | null;
  onChangeApp: (app: string | null) => void;
}

/** Usage per app. Picking a row narrows the whole page to that app. */
export const UsagePanelApps: React.FC<UsagePanelAppsProps> = ({
  apps,
  app,
  onChangeApp,
}) => {
  const sum = (field: 'requests' | 'tokens' | 'cost') => apps.reduce((total, a) => total + a[field], 0);
  const rows = [
    { id: null, label: 'All apps', requests: sum('requests'), tokens: sum('tokens'), cost: sum('cost') },
    ...apps.map((a) => ({ ...a, id: a.app ?? '', label: a.app ?? 'Unknown' })),
  ];

  return (
    <div className={usageCardClass}>
      <UsageBreakdownHeader title="By app" />
      <div role="group" aria-label="Filter usage by app" className="max-h-64 overflow-y-auto space-y-0.5">
        {rows.map((row) => (
          <button
            key={row.id ?? 'all-apps'}
            type="button"
            aria-pressed={app === row.id}
            onClick={() => onChangeApp(row.id)}
            className={`w-full flex items-center gap-2 px-2 py-1 text-xs font-mono tabular-nums text-left rounded-[var(--radius-sm)] cursor-pointer transition-colors ${
              app === row.id
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/40'
            }`}
          >
            <span className="flex-1 min-w-0 truncate">{row.label}</span>
            <UsageBreakdownNumbers row={row} />
          </button>
        ))}
      </div>
    </div>
  );
};
