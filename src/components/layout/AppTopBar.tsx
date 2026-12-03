import React from 'react';
import {
  ArrowUpRight,
  Command,
  Copy,
  FolderOpen,
  Keyboard,
  LayoutDashboard,
  LayoutPanelTop,
  Palette,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Search,
  Terminal,
} from 'lucide-react';
import { NavSection } from '../../types/gateway';
import { AppearancePreferences, ThemeTransitionPattern, WorkspaceTheme } from '../../types/theme';
import { isMacPlatform } from '../../lib/workspace/keyboardShortcuts';
import { ThemeSwitcherDropdown } from '../theme/ThemeSwitcherDropdown';
import { useContextMenu } from '../ui/ContextMenuProvider';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';
import { COPILOT_NAME, EyaCharacter } from '../assistant/EyaCharacter';

const SECTION_TITLES: Record<Exclude<NavSection, 'workspace'>, string> = {
  tasks: 'Project Tasks',
  projects: 'Project Details',
  agents: 'Agents & Teams',
  activity: 'Agent Tree & Activity',
  skills: 'Skills',
  mcp: 'MCP Servers',
  github: 'GitHub',
  gateway: 'Gateway & Routing',
};

const TOGGLE_BASE =
  'inline-flex items-center justify-center gap-1.5 h-7 px-2.5 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap shrink-0 cursor-pointer';
const toggleClass = (on: boolean) =>
  `${TOGGLE_BASE} ${
    on
      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
  }`;
const iconToggleClass = (on: boolean, hasBadge = false) =>
  `inline-flex items-center justify-center h-7 ${
    hasBadge ? 'px-2 gap-1' : 'w-7'
  } text-xs font-medium rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
    on
      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
  }`;

interface AppTopBarProps {
  navSection: NavSection;
  sidebarOpen: boolean;
  onOpenSidebar: () => void;
  isTerminal: boolean;
  isAscii?: boolean;
  projectName?: string;
  onOpenProjectPage?: () => void;
  sessionTitle: string;
  artifactCount: number;
  showCanvas: boolean;
  onToggleCanvas: () => void;
  showFiles: boolean;
  onToggleFiles: () => void;
  changesCount: number;
  onOpenGlobalSearch?: () => void;
  onOpenCommandPalette: () => void;
  onOpenShortcutsModal?: () => void;
  onOpenThemeStudio: () => void;
  activeTheme: WorkspaceTheme;
  customThemes: WorkspaceTheme[];
  appearance: AppearancePreferences;
  onSelectTheme: React.ComponentProps<typeof ThemeSwitcherDropdown>['onSelectTheme'];
  onToggleTerminalMode: (origin?: { x: number; y: number }) => void;
  onToggleAsciiMode?: (origin?: { x: number; y: number }) => void;
  onSelectTransitionPattern: (pattern: ThemeTransitionPattern) => void;
  onToggleAssistant?: () => void;
  assistantOpen?: boolean;
  assistantPendingCount?: number;
}

export const AppTopBar: React.FC<AppTopBarProps> = (props) => {
  const { navSection } = props;
  const { openContextMenu } = useContextMenu();
  const isMac = isMacPlatform();

  const handleHeaderContextMenu = (e: React.MouseEvent<HTMLElement>) => {
    const titleLabel = navSection === 'workspace' ? props.sessionTitle : SECTION_TITLES[navSection];
    openContextMenu(e, {
      title: 'Top Bar',
      subtitle: props.projectName ? `${props.projectName} / ${titleLabel}` : titleLabel,
      headerIcon: <LayoutPanelTop className="w-3.5 h-3.5 text-[var(--accent)]" />,
      items: [
        ...(props.projectName && props.onOpenProjectPage
          ? [
              {
                id: 'topbar-open-project-details',
                label: `Open ${props.projectName} Details`,
                icon: <LayoutDashboard className="w-3.5 h-3.5 text-[var(--accent)]" />,
                onSelect: props.onOpenProjectPage,
              },
            ]
          : []),
        ...(props.onOpenGlobalSearch
          ? [
              {
                id: 'topbar-global-search',
                label: 'Global Workspace Search',
                shortcut: isMac ? '⌘⇧P' : 'Ctrl+Shift+P',
                icon: <Search className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                onSelect: props.onOpenGlobalSearch,
              },
            ]
          : []),
        {
          id: 'topbar-command',
          label: 'Open Command Palette',
          shortcut: isMac ? '⌘K' : 'Ctrl+K',
          icon: <Command className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
          onSelect: props.onOpenCommandPalette,
        },
        ...(props.onOpenShortcutsModal
          ? [
              {
                id: 'topbar-shortcuts',
                label: 'Keyboard Shortcuts',
                shortcut: 'Ctrl+/',
                icon: <Keyboard className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                onSelect: props.onOpenShortcutsModal,
              },
            ]
          : []),
        {
          id: 'topbar-copy-title',
          label: 'Copy Current Title',
          icon: <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
          onSelect: () => {
            const full = props.projectName ? `${props.projectName} / ${titleLabel}` : titleLabel;
            void navigator.clipboard?.writeText(full).catch(() => {});
          },
        },
        { type: 'separator', id: 'sep-topbar-panels' },
        ...(!props.sidebarOpen
          ? [
              {
                id: 'topbar-open-sidebar',
                label: 'Expand Sidebar',
                shortcut: 'Ctrl+B',
                icon: <PanelLeftOpen className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                onSelect: props.onOpenSidebar,
              },
            ]
          : []),
        {
          id: 'topbar-toggle-files',
          label: props.showFiles ? 'Hide Files Explorer' : 'Show Files Explorer',
          icon: <FolderOpen className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
          onSelect: props.onToggleFiles,
        },
        ...(navSection === 'workspace'
          ? [
              {
                id: 'topbar-toggle-canvas',
                label: props.showCanvas ? 'Hide Split Canvas' : 'Show Split Canvas',
                shortcut: 'Ctrl+.',
                icon: props.showCanvas ? (
                  <PanelRightClose className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                ) : (
                  <PanelRightOpen className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                ),
                onSelect: props.onToggleCanvas,
              },
            ]
          : []),
        { type: 'separator', id: 'sep-topbar-theme' },
        {
          id: 'topbar-theme-studio',
          label: 'Theme & Appearance Studio',
          shortcut: 'Ctrl+Shift+K',
          icon: <Palette className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
          onSelect: props.onOpenThemeStudio,
        },
        {
          id: 'topbar-terminal-mode',
          label: props.isTerminal ? 'Switch to Standard UI' : 'Switch to Terminal UI',
          shortcut: 'Ctrl+Shift+T',
          icon: <Terminal className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
          onSelect: () => props.onToggleTerminalMode({ x: e.clientX, y: e.clientY }),
        },
      ],
    });
  };

  return (
    <header
      onContextMenu={handleHeaderContextMenu}
      className="relative z-40 h-13 px-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-6 shrink-0"
    >
      {/* Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 text-sm min-w-0">
          {props.isAscii && (
            <button
              type="button"
              onClick={(e) => props.onToggleAsciiMode?.({ x: e.clientX, y: e.clientY })}
              title="Fully ASCII Mode active (click to exit to Studio Mode)"
              className="px-1.5 py-0.5 text-[10.5px] font-mono font-bold border border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)] shrink-0 cursor-pointer"
            >
              [ASCII]
            </button>
          )}
          {props.projectName && (
            <>
              {props.onOpenProjectPage ? (
                <button
                  type="button"
                  onClick={props.onOpenProjectPage}
                  title={`Open ${props.projectName} details (Overview, Coretext, Files & Usage)`}
                  className={`group inline-flex items-center gap-1.5 h-7 px-2 -ml-1 rounded-[var(--radius-sm)] border text-xs font-medium transition-colors whitespace-nowrap min-w-0 max-w-[196px] cursor-pointer ${
                    navSection === 'projects'
                      ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <FolderOpen className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span className={`truncate ${NAME_PRIVACY_CLASS}`}>
                    {props.isAscii ? `~/${props.projectName}` : props.projectName}
                  </span>
                  <ArrowUpRight className="w-3 h-3 text-[var(--text-muted)] group-hover:text-[var(--accent)] shrink-0 transition-colors" />
                </button>
              ) : (
                <span className={`text-[var(--text-muted)] truncate max-w-[160px] ${NAME_PRIVACY_CLASS}`}>
                  {props.isAscii ? `~/${props.projectName}` : props.projectName}
                </span>
              )}
              <span className="text-[var(--text-muted)]" aria-hidden="true">
                {props.isAscii ? '::' : '/'}
              </span>
            </>
          )}
          <span className={`font-semibold text-[var(--text-primary)] truncate ${navSection === 'workspace' ? NAME_PRIVACY_CLASS : ''}`}>
            {navSection === 'workspace' ? props.sessionTitle : SECTION_TITLES[navSection]}
          </span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        <ThemeSwitcherDropdown
          activeTheme={props.activeTheme}
          customThemes={props.customThemes}
          appearance={props.appearance}
          onSelectTheme={props.onSelectTheme}
          onToggleTerminalMode={props.onToggleTerminalMode}
          onToggleAsciiMode={props.onToggleAsciiMode}
          onSelectTransitionPattern={props.onSelectTransitionPattern}
          onOpenAppearanceStudio={props.onOpenThemeStudio}
        />
        {props.onOpenGlobalSearch && (
          <button
            type="button"
            onClick={props.onOpenGlobalSearch}
            title={`Global Workspace Search (${isMac ? '⌘⇧P' : 'Ctrl+Shift+P'})`}
            aria-label={`Global Workspace Search (${isMac ? '⌘⇧P' : 'Ctrl+Shift+P'})`}
            className="inline-flex items-center gap-1.5 h-7 px-2 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <kbd className="text-[10.5px] font-mono leading-none text-[var(--text-muted)] tracking-tight">
              {isMac ? '⌘⇧P' : 'Ctrl⇧P'}
            </kbd>
          </button>
        )}
        {props.onToggleAssistant && (
          <button
            type="button"
            onClick={props.onToggleAssistant}
            aria-pressed={Boolean(props.assistantOpen)}
            title={`${COPILOT_NAME} · Workspace Copilot (${isMac ? '⌘J' : 'Ctrl+J'})${
              props.assistantPendingCount ? ` · ${props.assistantPendingCount} approval waiting` : ''
            }`}
            aria-label={`Workspace Assistant (${isMac ? '⌘J' : 'Ctrl+J'})`}
            className={`inline-flex items-center gap-1.5 h-7 px-2 text-xs rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              props.assistantOpen
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
            }`}
          >
            <EyaCharacter
              size="xs"
              mood={
                props.assistantPendingCount && props.assistantPendingCount > 0
                  ? 'approval'
                  : props.assistantOpen
                  ? 'happy'
                  : 'idle'
              }
              isAscii={props.isAscii}
              reducedMotion={props.appearance.motionPreset === 'reduced'}
            />
            <span className="font-medium text-[11.5px]">{COPILOT_NAME}</span>
            {props.assistantPendingCount && props.assistantPendingCount > 0 ? (
              <span className="text-[10.5px] font-mono tabular-nums font-semibold text-[var(--status-warn)]">
                {props.assistantPendingCount}
              </span>
            ) : (
              <kbd className="text-[10.5px] font-mono leading-none text-[var(--text-muted)] tracking-tight">
                {isMac ? '⌘J' : 'Ctrl+J'}
              </kbd>
            )}
          </button>
        )}
        <button
          type="button"
          onClick={props.onOpenCommandPalette}
          title={`Command Palette (${isMac ? '⌘K' : 'Ctrl+K'})`}
          aria-label={`Command Palette (${isMac ? '⌘K' : 'Ctrl+K'})`}
          className="inline-flex items-center gap-1 h-7 px-2 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Command className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--icon-command)' }} />
          <kbd className="text-[10.5px] font-mono leading-none text-[var(--text-muted)] tracking-tight">
            {isMac ? 'K' : 'Ctrl+K'}
          </kbd>
        </button>
        {props.onOpenShortcutsModal && (
          <button
            type="button"
            onClick={props.onOpenShortcutsModal}
            aria-label="Keyboard shortcuts"
            title={`Keyboard shortcuts (${isMac ? '⌘/' : 'Ctrl+/'} or ?)`}
            className="inline-flex items-center justify-center h-7 w-7 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors shrink-0 cursor-pointer"
          >
            <Keyboard className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={props.onToggleFiles}
          aria-pressed={props.showFiles}
          aria-label={
            props.changesCount > 0
              ? `Project Files (${props.changesCount} changes)`
              : 'Project Files'
          }
          title={
            props.showFiles
              ? 'Hide Project Files'
              : `Show Project Files${props.changesCount > 0 ? ` (${props.changesCount} changes)` : ''}`
          }
          className={iconToggleClass(props.showFiles, props.changesCount > 0)}
        >
          <FolderOpen className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--icon-files)' }} />
          {props.changesCount > 0 && (
            <span className="text-[10.5px] font-mono tabular-nums text-[var(--text-primary)]">
              {props.changesCount}
            </span>
          )}
        </button>
        {navSection === 'workspace' && (
          <button type="button" onClick={props.onToggleCanvas} className={toggleClass(props.showCanvas)}>
            {props.showCanvas ? (
              <PanelRightClose className="w-3.5 h-3.5" style={{ color: 'var(--icon-canvas)' }} />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" style={{ color: 'var(--icon-canvas)' }} />
            )}
            <span>Canvas{props.artifactCount > 0 ? ` (${props.artifactCount})` : ''}</span>
          </button>
        )}
      </div>
    </header>
  );
};
