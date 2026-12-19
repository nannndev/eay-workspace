import React from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  Bot,
  ChevronDown,
  ChevronRight,
  GitBranch,
  KanbanSquare,
  MessageSquare,
  Plug,
  Server,
  Sparkles,
} from 'lucide-react';
import { NavSection } from '../../../types/gateway';

export const NAV_ITEMS = [
  { id: 'workspace', label: 'Workspace', code: 'WRK', icon: MessageSquare, iconColor: 'var(--icon-workspace)' },
  { id: 'tasks', label: 'Tasks', code: 'TSK', icon: KanbanSquare, iconColor: 'var(--accent-secondary)' },
  { id: 'agents', label: 'Agents & Teams', code: 'AGT', icon: Bot, iconColor: 'var(--icon-agents)' },
  { id: 'activity', label: 'Agent Tree', code: 'TRE', icon: Activity, iconColor: 'var(--icon-tree)' },
  { id: 'skills', label: 'Skills', code: 'SKL', icon: Sparkles, iconColor: 'var(--accent)' },
  { id: 'mcp', label: 'MCP', code: 'MCP', icon: Plug, iconColor: 'var(--icon-gateway)' },
  { id: 'github', label: 'GitHub', code: 'GIT', icon: GitBranch, iconColor: 'var(--accent)' },
  { id: 'gateway', label: 'Gateway & Routing', code: 'GWY', icon: Server, iconColor: 'var(--icon-gateway)' },
] as const;

interface AppSidebarNavProps {
  navSection: NavSection;
  onNavigate: (section: NavSection) => void;
  isAscii?: boolean;
  approvalsCount: number;
  navCollapsed: boolean;
  setNavCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
}

/** Collapsible primary navigation (compact icon grid or expanded list). */
export const AppSidebarNav: React.FC<AppSidebarNavProps> = (props) => {
  const { navSection, navCollapsed, setNavCollapsed } = props;
  return (
    <nav
      aria-label="Primary navigation"
      className="px-2.5 py-2 border-b border-[var(--border-subtle)] shrink-0"
    >
      <button
        type="button"
        onClick={() => setNavCollapsed((v) => !v)}
        aria-expanded={!navCollapsed}
        aria-label={navCollapsed ? 'Expand navigation' : 'Collapse navigation'}
        title={navCollapsed ? 'Expand navigation menu' : 'Collapse navigation to compact icon bar'}
        className="w-full flex items-center justify-between gap-2 px-1 py-1 mb-1 rounded-[var(--radius-sm)] text-left text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/60 transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          {navCollapsed ? (
            <ChevronRight className="w-3 h-3 shrink-0" />
          ) : (
            <ChevronDown className="w-3 h-3 shrink-0" />
          )}
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em]">
            {props.isAscii ? '+-- NAVIGATION --+' : 'Navigation'}
          </span>
          {navCollapsed && (
            <span className="text-[11px] font-medium normal-case tracking-normal text-[var(--text-secondary)] truncate">
              · {NAV_ITEMS.find((i) => i.id === navSection)?.label || 'Workspace'}
            </span>
          )}
        </span>
        {navCollapsed && props.approvalsCount > 0 && (
          <span className="text-[10px] font-mono tabular-nums text-[var(--status-warn)] shrink-0">
            {props.approvalsCount}
          </span>
        )}
      </button>

      {navCollapsed ? (
        <div
          className="grid grid-cols-8 gap-0.5 pt-0.5"
          data-nav-mode="compact"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = navSection === item.id;
            const hasApprovals = item.id === 'activity' && props.approvalsCount > 0;
            const label = hasApprovals
              ? `${item.label} (${props.approvalsCount})`
              : item.label;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => props.onNavigate(item.id)}
                title={label}
                aria-label={label}
                aria-current={isActive ? 'page' : undefined}
                className={`relative h-7 flex items-center justify-center rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                  isActive
                    ? props.isAscii
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border border-[var(--accent)]'
                      : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
                    : 'border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {props.isAscii ? (
                  <span
                    aria-hidden="true"
                    className="font-mono text-[9.5px] font-bold leading-none"
                  >
                    {item.code.slice(0, 2)}
                  </span>
                ) : (
                  <Icon
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: item.iconColor }}
                  />
                )}
                {hasApprovals && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-500"
                  />
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-0.5" data-nav-mode="expanded">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = navSection === item.id;
            const label =
              item.id === 'activity' && props.approvalsCount > 0
                ? `${item.label} (${props.approvalsCount})`
                : item.label;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => props.onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative w-full flex items-center gap-2.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? props.isAscii
                      ? 'text-[var(--accent-fg)] font-semibold'
                      : 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="sidebar-nav-active"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className={
                      props.isAscii
                        ? 'absolute inset-0 bg-[var(--accent)] border border-[var(--accent)]'
                        : 'absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]'
                    }
                  />
                )}
                {props.isAscii ? (
                  <span
                    aria-hidden="true"
                    className="relative z-10 font-mono text-[11px] tracking-wider shrink-0 inline-flex items-center gap-1.5"
                    style={{
                      color: isActive ? 'var(--accent-fg)' : 'var(--text-muted)',
                    }}
                  >
                    <span className="w-2 inline-block">{isActive ? '>' : ''}</span>
                    <span>{item.code}</span>
                  </span>
                ) : (
                  <Icon
                    className="relative z-10 w-4 h-4 shrink-0 transition-transform duration-150"
                    style={{ color: item.iconColor }}
                  />
                )}
                <span className="relative z-10 truncate">{label}</span>
              </button>
            );
          })}
        </div>
      )}
    </nav>
  );
};
