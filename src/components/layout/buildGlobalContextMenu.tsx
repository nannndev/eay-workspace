import {
  ArrowLeftRight,
  Command,
  FolderOpen,
  Keyboard,
  MessageSquarePlus,
  Palette,
  PanelLeft,
  PanelRight,
  RefreshCw,
  Search,
  Terminal,
} from 'lucide-react';
import { ContextMenuPayload } from '../ui/ContextMenuProvider';

export interface GlobalContextMenuOptions {
  subtitle: string;
  sidebarOpen: boolean;
  showFiles: boolean;
  showCanvas: boolean;
  sidebarsSwapped?: boolean;
  isTerminal: boolean;
  onOpenGlobalSearch?: () => void;
  onOpenCommandPalette: () => void;
  onNewChat: () => void;
  onToggleSidebar: () => void;
  onToggleFiles: () => void;
  onSwapSidebars?: () => void;
  onToggleCanvas: () => void;
  onOpenThemeStudio: () => void;
  onOpenShortcutsModal?: () => void;
  onToggleTerminalMode: () => void;
  onRefreshGateway: () => void;
}

export function buildGlobalContextMenu(opts: GlobalContextMenuOptions): ContextMenuPayload {
  return {
    title: 'Eay Workspace',
    subtitle: opts.subtitle,
    items: [
      ...(opts.onOpenGlobalSearch
        ? [
            {
              id: 'global-workspace-search',
              label: 'Global Workspace Search',
              shortcut: 'Ctrl+Shift+P',
              icon: <Search className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
              onSelect: opts.onOpenGlobalSearch,
            },
          ]
        : []),
      {
        id: 'global-command-palette',
        label: 'Command Palette',
        shortcut: 'Ctrl+K',
        icon: <Command className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: opts.onOpenCommandPalette,
      },
      {
        id: 'global-new-chat',
        label: 'New Chat Session',
        icon: <MessageSquarePlus className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: opts.onNewChat,
      },
      { type: 'separator', id: 'sep-global-panels' },
      {
        id: 'global-toggle-sidebar',
        label: opts.sidebarOpen ? 'Hide Sidebar' : 'Show Sidebar',
        shortcut: 'Ctrl+B',
        icon: <PanelLeft className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: opts.onToggleSidebar,
      },
      {
        id: 'global-toggle-files',
        label: opts.showFiles ? 'Hide Files Explorer' : 'Show Files Explorer',
        icon: <FolderOpen className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: opts.onToggleFiles,
      },
      ...(opts.onSwapSidebars
        ? [
            {
              id: 'global-swap-sidebars',
              label: opts.sidebarsSwapped
                ? 'Swap Sidebars (Main Left · Files Right)'
                : 'Swap Sidebars (Files Left · Main Right)',
              icon: <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
              onSelect: opts.onSwapSidebars,
            },
          ]
        : []),
      {
        id: 'global-toggle-canvas',
        label: opts.showCanvas ? 'Hide Split Canvas' : 'Show Split Canvas',
        shortcut: 'Ctrl+.',
        icon: <PanelRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: opts.onToggleCanvas,
      },
      { type: 'separator', id: 'sep-global-appearance' },
      {
        id: 'global-theme-studio',
        label: 'Theme & Appearance Studio',
        shortcut: 'Ctrl+Shift+K',
        icon: <Palette className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: opts.onOpenThemeStudio,
      },
      ...(opts.onOpenShortcutsModal
        ? [
            {
              id: 'global-keyboard-shortcuts',
              label: 'Keyboard Shortcuts',
              shortcut: 'Ctrl+/',
              icon: <Keyboard className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
              onSelect: opts.onOpenShortcutsModal,
            },
          ]
        : []),
      {
        id: 'global-terminal-ui-mode',
        label: opts.isTerminal ? 'Switch to Standard UI' : 'Switch to Terminal UI',
        shortcut: 'Ctrl+Shift+T',
        icon: <Terminal className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: opts.onToggleTerminalMode,
      },
      {
        id: 'global-refresh-gateway',
        label: 'Refresh Gateway State',
        icon: <RefreshCw className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: opts.onRefreshGateway,
      },
    ],
  };
}
