import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Command, FolderOpen, Palette, PanelLeftOpen, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { NavSection, WorkspaceMode } from '../../types/gateway';
import { AppearancePreferences, ThemeTransitionPattern, WorkspaceTheme } from '../../types/theme';
import { EayLogo } from '../EayLogo';
import { ThemeSwitcherDropdown } from '../ThemeSwitcherDropdown';
import { MODE_LABELS, WORKSPACE_MODES } from './modes';

const SECTION_TITLES: Record<Exclude<NavSection, 'workspace'>, string> = {
  agents: 'Agents & Teams',
  activity: 'Agent Tree & Activity',
  gateway: 'Gateway & Routing',
};

const TOGGLE_BASE =
  'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap shrink-0';
const toggleClass = (on: boolean) =>
  `${TOGGLE_BASE} ${
    on
      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
  }`;

interface AppTopBarProps {
  navSection: NavSection;
  sidebarOpen: boolean;
  onOpenSidebar: () => void;
  isTerminal: boolean;
  projectName?: string;
  sessionTitle: string;
  sessionMode: WorkspaceMode;
  onChangeMode: (mode: WorkspaceMode) => void;
  artifactCount: number;
  showCanvas: boolean;
  onToggleCanvas: () => void;
  showFiles: boolean;
  onToggleFiles: () => void;
  changesCount: number;
  onOpenCommandPalette: () => void;
  onOpenThemeStudio: () => void;
  activeTheme: WorkspaceTheme;
  customThemes: WorkspaceTheme[];
  appearance: AppearancePreferences;
  onSelectTheme: React.ComponentProps<typeof ThemeSwitcherDropdown>['onSelectTheme'];
  onToggleTerminalMode: (origin?: { x: number; y: number }) => void;
  onSelectTransitionPattern: (pattern: ThemeTransitionPattern) => void;
}

export const AppTopBar: React.FC<AppTopBarProps> = (props) => {
  const { navSection } = props;
  return (
    <header className="h-13 px-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-6 shrink-0">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <AnimatePresence initial={false}>
          {!props.sidebarOpen && (
            <motion.div
              key="sidebar-open-btn"
              initial={{ opacity: 0, scale: 0.85, x: -6 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.85, x: -6 }}
              transition={{ duration: 0.16 }}
              className="flex items-center gap-2 shrink-0"
            >
              <button
                type="button"
                onClick={props.onOpenSidebar}
                title="Expand sidebar (Cmd+B)"
                className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
              <EayLogo size={20} terminal={props.isTerminal} />
            </motion.div>
          )}
        </AnimatePresence>
        <div className="flex items-center gap-2 text-sm min-w-0">
          {props.projectName && (
            <>
              <span className="text-[var(--text-muted)] truncate max-w-[140px]">{props.projectName}</span>
              <span className="text-[var(--text-muted)]" aria-hidden="true">/</span>
            </>
          )}
          <span className="font-semibold text-[var(--text-primary)] truncate">
            {navSection === 'workspace' ? props.sessionTitle : SECTION_TITLES[navSection]}
          </span>
        </div>
      </div>

      {/* Mode selector (workspace only) */}
      {navSection === 'workspace' ? (
        <div className="hidden md:flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] shrink-0">
          {WORKSPACE_MODES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => props.onChangeMode(m)}
              className={`relative px-3 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap shrink-0 ${
                props.sessionMode === m
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {props.sessionMode === m && (
                <motion.span
                  layoutId="workspace-mode-indicator"
                  transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                  className="absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]"
                />
              )}
              <span className="relative z-10">{MODE_LABELS[m]}</span>
            </button>
          ))}
        </div>
      ) : (
        <div />
      )}

      {/* Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <ThemeSwitcherDropdown
          activeTheme={props.activeTheme}
          customThemes={props.customThemes}
          appearance={props.appearance}
          onSelectTheme={props.onSelectTheme}
          onToggleTerminalMode={props.onToggleTerminalMode}
          onSelectTransitionPattern={props.onSelectTransitionPattern}
          onOpenAppearanceStudio={props.onOpenThemeStudio}
        />
        <button
          type="button"
          onClick={props.onOpenCommandPalette}
          title="Open Command Palette (Ctrl+K)"
          className="inline-flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap shrink-0"
        >
          <Command className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          <span className="hidden sm:inline">Command</span>
          <kbd className="text-[10px] font-mono text-[var(--text-muted)] px-1 py-0.25 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            Ctrl+K
          </kbd>
        </button>
        <button
          type="button"
          onClick={props.onToggleFiles}
          aria-pressed={props.showFiles}
          className={toggleClass(props.showFiles)}
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Files{props.changesCount > 0 ? ` · ${props.changesCount}` : ''}</span>
        </button>
        {navSection === 'workspace' ? (
          <button type="button" onClick={props.onToggleCanvas} className={toggleClass(props.showCanvas)}>
            {props.showCanvas ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
            <span>Canvas{props.artifactCount > 0 ? ` (${props.artifactCount})` : ''}</span>
          </button>
        ) : (
          <button type="button" onClick={props.onOpenThemeStudio} className={toggleClass(false)}>
            <Palette className="w-3.5 h-3.5" />
            <span>Appearance</span>
          </button>
        )}
      </div>
    </header>
  );
};
