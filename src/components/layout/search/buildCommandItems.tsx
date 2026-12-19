import React from 'react';
import {
  Activity,
  Bot,
  Database,
  Folder,
  FolderPlus,
  GitBranch,
  Keyboard,
  Layers,
  MessageSquare,
  Palette,
  Plus,
  RefreshCw,
  Search,
  Server,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  GatewayAgent,
  GatewayProject,
  GatewaySessionSummary,
  GatewaySubagentRun,
  GatewayTeam,
  NavSection,
  WorkspaceMode,
  WorkspaceSession,
} from '../../../types/gateway';
import {
  AppearancePreferences,
  BUILTIN_THEMES,
  WorkspaceTheme,
} from '../../../types/theme';
import { buildCommandQuickSettingsItems } from './buildCommandItemsQuickSettings';

export type CommandScope = 'all' | 'sessions' | 'projects' | 'agents' | 'settings';

export type CommandCategory =
  | 'Recent'
  | 'Projects'
  | 'Sessions'
  | 'Agents & Teams'
  | 'Navigation & Actions'
  | 'Quick Settings'
  | 'Themes';

export interface CommandItem {
  id: string;
  title: string;
  subtitle?: string;
  category: CommandCategory;
  scope: Exclude<CommandScope, 'all'>;
  keywords?: string[];
  icon: React.ReactNode;
  rightText?: string;
  shortcut?: string;
  isActive?: boolean;
  swatches?: [string, string, string];
  /** Title (and subtitle) hold project/session names: blurred in privacy mode. */
  sensitive?: boolean;
  onSelect: (origin?: { x: number; y: number }) => void;
}

export interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  navSection: NavSection;
  sidebarOpen: boolean;
  showCanvas: boolean;
  activeProjectId: string | null;
  projects: GatewayProject[];
  sessions: WorkspaceSession[];
  activeSession: WorkspaceSession;
  gatewaySessions: GatewaySessionSummary[];
  agents: GatewayAgent[];
  teams: GatewayTeam[];
  subagentTree: GatewaySubagentRun[];
  activeTheme: WorkspaceTheme;
  customThemes: WorkspaceTheme[];
  appearance: AppearancePreferences;
  onSelectProject: (projectId: string | null) => void;
  onCreateProject: () => void;
  onSelectSession: (sessionId: string) => void;
  onOpenGatewaySession: (summary: GatewaySessionSummary) => void;
  onNewSession: (mode?: WorkspaceMode, overrides?: Partial<WorkspaceSession>) => void;
  onNavigate: (section: NavSection) => void;
  onToggleSidebar: () => void;
  onToggleCanvas: () => void;
  onOpenThemeStudio: () => void;
  onOpenGlobalSearch?: () => void;
  onOpenShortcutsModal?: () => void;
  onOpenWelcome?: () => void;
  onSelectTheme: (theme: WorkspaceTheme, origin?: { x: number; y: number }) => void;
  onUpdateAppearance: (
    patch: Partial<AppearancePreferences>,
    origin?: { x: number; y: number },
    triggerPattern?: boolean
  ) => void;
  onUpdateActiveSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  onRefreshGateway: () => void;
}

export const SCOPES: { id: CommandScope; label: string; prefix?: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'projects', label: 'Projects', prefix: '#' },
  { id: 'sessions', label: 'Sessions', prefix: '/' },
  { id: 'agents', label: 'Agents', prefix: '@' },
  { id: 'settings', label: 'Settings', prefix: '>' },
];

const MODE_LABELS: Record<WorkspaceMode, string> = {
  vibe: 'Vibe Code',
  research: 'Research',
  writing: 'Writing',
  general: 'General',
};


export type CommandCatalogInput = Omit<CommandPaletteProps, 'isOpen' | 'onClose'>;

export function buildCommandCatalog({
  navSection,
  sidebarOpen,
  showCanvas,
  activeProjectId,
  projects,
  sessions,
  activeSession,
  gatewaySessions,
  agents,
  teams,
  subagentTree,
  activeTheme,
  customThemes,
  appearance,
  onSelectProject,
  onCreateProject,
  onSelectSession,
  onOpenGatewaySession,
  onNewSession,
  onNavigate,
  onToggleSidebar,
  onToggleCanvas,
  onOpenThemeStudio,
  onOpenGlobalSearch,
  onOpenShortcutsModal,
  onOpenWelcome,
  onSelectTheme,
  onUpdateAppearance,
  onUpdateActiveSession,
  onRefreshGateway,
}: CommandCatalogInput): CommandItem[] {
  const items: CommandItem[] = [];

  // 1. Projects
  items.push({
    id: 'project:all',
    title: 'All Workspaces',
    subtitle: 'Show threads across all gateway projects',
    category: 'Projects',
    scope: 'projects',
    keywords: ['project', 'workspace', 'clear', 'filter', 'all'],
    icon: <Layers className="w-4 h-4" />,
    rightText: activeProjectId === null ? 'Active' : undefined,
    isActive: activeProjectId === null,
    onSelect: () => onSelectProject(null),
  });

  projects.forEach((p) => {
    items.push({
      id: `project:${p.id}`,
      sensitive: true,
      title: p.name,
      subtitle: p.instructions ? p.instructions.slice(0, 70) : `Project ID · ${p.id}`,
      category: 'Projects',
      scope: 'projects',
      keywords: ['project', 'switch', p.id, p.instructions || ''],
      icon: <Folder className="w-4 h-4" />,
      rightText: activeProjectId === p.id ? 'Active' : 'Switch',
      isActive: activeProjectId === p.id,
      onSelect: () => onSelectProject(p.id),
    });
  });

  items.push({
    id: 'project:create',
    title: 'Create New Project',
    subtitle: 'Define shared instructions and gateway project scope',
    category: 'Projects',
    scope: 'projects',
    keywords: ['new', 'add', 'folder', 'project'],
    icon: <FolderPlus className="w-4 h-4" />,
    onSelect: () => onCreateProject(),
  });

  // 2. Local Sessions
  sessions.forEach((sess) => {
    const isCurrent = navSection === 'workspace' && sess.id === activeSession.id;
    const projName = sess.projectId
      ? projects.find((p) => p.id === sess.projectId)?.name
      : undefined;
    items.push({
      id: `session:${sess.id}`,
      sensitive: true,
      title: sess.title,
      subtitle: `${MODE_LABELS[sess.mode]} · ${sess.model}${projName ? ` · ${projName}` : ''}`,
      category: 'Sessions',
      scope: 'sessions',
      keywords: ['session', 'thread', 'chat', sess.mode, sess.model, sess.teamId || ''],
      icon: <MessageSquare className="w-4 h-4" />,
      rightText: isCurrent ? 'Current' : `${sess.messages.length} msgs`,
      isActive: isCurrent,
      onSelect: () => onSelectSession(sess.id),
    });
  });

  // 3. Gateway SQLite Sessions
  gatewaySessions.forEach((gs) => {
    const count = gs.message_count ?? gs.messages_count ?? 0;
    items.push({
      id: `gw-session:${gs.id}`,
      sensitive: true,
      title: gs.session || gs.id,
      subtitle: `SQLite Session${gs.team ? ` · Team ${gs.team}` : ''}${gs.owner ? ` · ${gs.owner}` : ''}`,
      category: 'Sessions',
      scope: 'sessions',
      keywords: ['sqlite', 'gateway', 'session', 'remote', gs.team || '', gs.owner || ''],
      icon: <Database className="w-4 h-4" />,
      rightText: `${count} msgs`,
      onSelect: () => onOpenGatewaySession(gs),
    });
  });

  // 4. Agents, Teams & Running Subagents
  agents.forEach((agent) => {
    items.push({
      id: `agent:${agent.name}`,
      title: `Start session with @${agent.name}`,
      subtitle: agent.description || `Model: ${agent.model}`,
      category: 'Agents & Teams',
      scope: 'agents',
      keywords: ['agent', 'launch', 'chat', agent.name, agent.model, ...(agent.skills || [])],
      icon: <Bot className="w-4 h-4" />,
      rightText: `agent:${agent.name}`,
      onSelect: () =>
        onNewSession(activeSession.mode, {
          model: `agent:${agent.name}`,
          title: `@${agent.name}`,
        }),
    });
  });

  teams.forEach((team) => {
    items.push({
      id: `team:${team.id}`,
      title: `Launch Team · ${team.name}`,
      subtitle: `Lead: ${team.lead} · ${team.members.length} member${team.members.length === 1 ? '' : 's'}`,
      category: 'Agents & Teams',
      scope: 'agents',
      keywords: ['team', 'orchestrate', 'multi-agent', team.name, team.lead, ...team.members],
      icon: <Users className="w-4 h-4" />,
      rightText: 'Team Session',
      onSelect: () =>
        onNewSession(activeSession.mode, {
          model: `agent:${team.lead}`,
          teamId: team.id,
          title: `Team · ${team.name}`,
        }),
    });
  });

  subagentTree.slice(0, 8).forEach((run) => {
    const status = run.phase || run.status || 'active';
    items.push({
      id: `subagent:${run.id}`,
      title: `Inspect Subagent · ${run.agent || run.role || run.id.slice(0, 10)}`,
      subtitle: run.prompt ? run.prompt.slice(0, 68) : `Run ${run.id} · ${run.model || 'gateway'}`,
      category: 'Agents & Teams',
      scope: 'agents',
      keywords: ['subagent', 'tree', 'run', 'worker', status, run.agent || '', run.model || ''],
      icon: <GitBranch className="w-4 h-4" />,
      rightText: status,
      onSelect: () => onNavigate('activity'),
    });
  });

  // 5. Navigation & Core Actions
  items.push(
    {
      id: 'action:new-session',
      title: 'New Workspace Thread',
      subtitle: `Start a clean ${MODE_LABELS[activeSession.mode]} session`,
      category: 'Navigation & Actions',
      scope: 'sessions',
      keywords: ['new', 'create', 'chat', 'thread', 'session'],
      icon: <Plus className="w-4 h-4" />,
      onSelect: () => onNewSession(activeSession.mode),
    },
    {
      id: 'nav:workspace',
      title: 'Go to Workspace',
      subtitle: 'Primary chat, code, and research canvas',
      category: 'Navigation & Actions',
      scope: 'sessions',
      keywords: ['navigate', 'view', 'workspace', 'chat'],
      icon: <MessageSquare className="w-4 h-4" />,
      isActive: navSection === 'workspace',
      rightText: navSection === 'workspace' ? 'Current' : undefined,
      onSelect: () => onNavigate('workspace'),
    },
    {
      id: 'nav:agents',
      title: 'Go to Agents & Teams',
      subtitle: 'Manage agents, teams, skills, and MCP servers',
      category: 'Navigation & Actions',
      scope: 'agents',
      keywords: ['navigate', 'agents', 'teams', 'skills', 'mcp'],
      icon: <Bot className="w-4 h-4" />,
      isActive: navSection === 'agents',
      rightText: navSection === 'agents' ? 'Current' : undefined,
      onSelect: () => onNavigate('agents'),
    },
    {
      id: 'nav:activity',
      title: 'Go to Agent Tree & Activity',
      subtitle: 'Inspect live subagent execution tree, events, and approvals',
      category: 'Navigation & Actions',
      scope: 'agents',
      keywords: ['navigate', 'activity', 'tree', 'approvals', 'subagents', 'live'],
      icon: <Activity className="w-4 h-4" />,
      isActive: navSection === 'activity',
      rightText: navSection === 'activity' ? 'Current' : undefined,
      onSelect: () => onNavigate('activity'),
    },
    {
      id: 'nav:gateway',
      title: 'Go to Gateway & Routing Console',
      subtitle: 'Providers, accounts, virtual keys, routing, and analytics',
      category: 'Navigation & Actions',
      scope: 'settings',
      keywords: ['navigate', 'gateway', 'routing', 'providers', 'accounts', 'keys', 'analytics'],
      icon: <Server className="w-4 h-4" />,
      isActive: navSection === 'gateway',
      rightText: navSection === 'gateway' ? 'Current' : undefined,
      onSelect: () => onNavigate('gateway'),
    },
    {
      id: 'action:refresh-gateway',
      title: 'Sync & Refresh Gateway Data',
      subtitle: 'Re-fetch models, projects, agents, sessions, and health',
      category: 'Navigation & Actions',
      scope: 'settings',
      keywords: ['refresh', 'sync', 'reload', 'gateway', 'health'],
      icon: <RefreshCw className="w-4 h-4" />,
      onSelect: () => onRefreshGateway(),
    },
    {
      id: 'action:appearance-studio',
      title: 'Open Appearance & Theme Studio',
      subtitle: 'Customize themes, palette harmony, terminal look, and layout',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['theme', 'appearance', 'colors', 'custom', 'studio'],
      icon: <Palette className="w-4 h-4" />,
      shortcut: 'Ctrl+Shift+K',
      onSelect: () => onOpenThemeStudio(),
    },
    ...(onOpenGlobalSearch
      ? [
          {
            id: 'action:global-search',
            title: 'Global Workspace Search',
            subtitle: 'Search across files, messages, sessions, and artifacts',
            category: 'Navigation & Actions' as const,
            scope: 'sessions' as const,
            keywords: ['search', 'find', 'files', 'grep', 'global', 'workspace', 'messages'],
            icon: <Search className="w-4 h-4" />,
            shortcut: 'Ctrl+Shift+P',
            onSelect: () => onOpenGlobalSearch(),
          },
        ]
      : []),
    ...(onOpenShortcutsModal
      ? [
          {
            id: 'action:keyboard-shortcuts',
            title: 'Keyboard Shortcuts',
            subtitle: 'View and search all active hotkeys and keybindings',
            category: 'Navigation & Actions' as const,
            scope: 'settings' as const,
            keywords: ['hotkeys', 'keybindings', 'shortcuts', 'help', 'cheatsheet', '?'],
            icon: <Keyboard className="w-4 h-4" />,
            shortcut: 'Ctrl+/',
            onSelect: () => onOpenShortcutsModal(),
          },
        ]
      : []),
    ...(onOpenWelcome
      ? [
          {
            id: 'action:welcome-guide',
            title: 'Open Welcome & Setup Guide',
            subtitle: 'Replay the interactive first-run introduction and quick setup tour',
            category: 'Navigation & Actions' as const,
            scope: 'settings' as const,
            keywords: ['welcome', 'onboarding', 'intro', 'guide', 'tour', 'setup', 'getting started'],
            icon: <Sparkles className="w-4 h-4" />,
            onSelect: () => onOpenWelcome(),
          },
        ]
      : [])
  );

  // 6. Quick Settings Toggles
  items.push(
    ...buildCommandQuickSettingsItems({
      sidebarOpen,
      showCanvas,
      activeSession,
      appearance,
      onToggleSidebar,
      onToggleCanvas,
      onUpdateAppearance,
      onUpdateActiveSession,
    })
  );

  // 7. Built-in & Custom Themes
  [...BUILTIN_THEMES, ...customThemes].forEach((theme) => {
    items.push({
      id: `theme:${theme.id}`,
      title: `Theme · ${theme.name}`,
      subtitle: theme.description,
      category: 'Themes',
      scope: 'settings',
      keywords: ['theme', 'color', 'palette', theme.name, theme.category || ''],
      icon: <Palette className="w-4 h-4" />,
      rightText: activeTheme.id === theme.id ? 'Active' : undefined,
      isActive: activeTheme.id === theme.id,
      swatches: [theme.palette.bgCanvas, theme.palette.bgElevated, theme.palette.accent],
      onSelect: (origin) => onSelectTheme(theme, origin),
    });
  });

  return items;
}
