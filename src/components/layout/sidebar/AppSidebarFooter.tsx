import React from 'react';
import { APP_VERSION, type DesktopUpdaterState } from '../../../hooks/useDesktopUpdater';
import { GatewayHealth, NavSection } from '../../../types/gateway';

interface AppSidebarFooterProps {
  health: GatewayHealth;
  onNavigate: (section: NavSection) => void;
  quotaSlot?: React.ReactNode;
  updater?: DesktopUpdaterState;
  setAboutOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

/** Minimal footer bar: Gateway status + compact Provider Quotas + Version/About. */
export const AppSidebarFooter: React.FC<AppSidebarFooterProps> = (props) => {
  const { health, setAboutOpen } = props;
  return (
    <div className="px-2.5 py-1.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-1.5">
      <div className="flex items-center gap-1 min-w-0 overflow-hidden">
        <button
          type="button"
          onClick={() => props.onNavigate('gateway')}
          title={
            health.status === 'ok'
              ? `Gateway Online (v${health.version || '0.5'}) — Open Gateway & Routing`
              : 'Gateway Offline — Open Gateway & Routing'
          }
          className="inline-flex items-center gap-1.5 px-1.5 py-1 rounded-[var(--radius-sm)] text-[11px] font-mono tabular-nums hover:bg-[var(--bg-hover)] transition-colors cursor-pointer min-w-0"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              health.status === 'ok'
                ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.6)]'
                : 'bg-amber-500'
            }`}
          />
          <span
            className={`truncate ${
              health.status === 'ok'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {health.status === 'ok' ? `v${health.version || '0.5'}` : 'Offline'}
          </span>
        </button>

        {props.quotaSlot}
      </div>

      <button
        type="button"
        onClick={() => setAboutOpen(true)}
        title={
          props.updater?.status === 'available'
            ? `Update v${props.updater.availableVersion} available — About & Community`
            : `EAY Workspace v${props.updater?.currentVersion || APP_VERSION} — About, GitHub & Discord`
        }
        className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-[var(--radius-sm)] text-[11px] font-mono tabular-nums hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0 ${
          props.updater?.status === 'available'
            ? 'text-[var(--accent)] font-semibold'
            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
        }`}
      >
        {props.updater?.status === 'available' ? (
          <span>↑ v{props.updater.availableVersion}</span>
        ) : (
          <span>v{props.updater?.currentVersion || APP_VERSION}</span>
        )}
      </button>
    </div>
  );
};
