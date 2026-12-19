import React from 'react';
import {
  Activity,
  Bot,
  Columns2,
  Database,
  Folder,
  FolderPlus,
  GitBranch,
  Keyboard,
  Layers,
  LayoutGrid,
  MessageSquare,
  Palette,
  PanelLeft,
  PanelRight,
  Plus,
  RefreshCw,
  Search,
  Server,
  Shield,
  Sliders,
  Sparkles,
  Terminal,
  Type,
  Users,
  Volume2,
  VolumeX,
  Wand2,
  Zap,
} from 'lucide-react';
import {
  GatewayAgent,
  GatewayProject,
  GatewaySessionSummary,
  GatewaySubagentRun,
  GatewayTeam,
  NavSection,
  ReasoningEffort,
  WorkspaceMode,
  WorkspaceSession,
} from '../../../types/gateway';
import {
  AppearancePreferences,
  BUILTIN_THEMES,
  ChatWidth,
  FontScale,
  MotionPreset,
  SurfacePattern,
  ThemeTransitionPattern,
  WorkspaceTheme,
} from '../../../types/theme';
import { TRANSITION_PATTERN_LABELS } from '../../../lib/theme/themeTransition';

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

const SURFACE_CYCLE: SurfacePattern[] = [
  'none',
  'dots',
  'grid',
  'ascii-grid',
  'mesh',
  'aurora',
  'scanlines',
];
const SURFACE_LABELS: Record<SurfacePattern, string> = {
  none: 'Clean',
  dots: 'Dot Matrix',
  grid: 'Tech Grid',
  'ascii-grid': 'ASCII Matrix',
  mesh: 'Ambient Mesh',
  aurora: 'Chromatic Aura',
  scanlines: 'Scanlines',
};

const TRANSITION_CYCLE: ThemeTransitionPattern[] = [
  'random',
  'cross-fade',
  'diamond-burst',
  'hex-portal',
  'star-burst',
  'stepped-cascade',
  'split-curtain',
  'diagonal-weave',
  'pixel-curtain',
  'iris-grid',
  'radial-ripple',
  'none',
];
const TRANSITION_LABELS = TRANSITION_PATTERN_LABELS;

const WIDTH_CYCLE: ChatWidth[] = ['narrow', 'standard', 'wide'];
const SCALE_CYCLE: FontScale[] = ['sm', 'md', 'lg'];
const MOTION_CYCLE: MotionPreset[] = ['fluid', 'snappy', 'reduced'];
const REASONING_CYCLE: ReasoningEffort[] = ['off', 'minimal', 'low', 'medium', 'high'];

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
  const nextSurface =
    SURFACE_CYCLE[(SURFACE_CYCLE.indexOf(appearance.surfacePattern) + 1) % SURFACE_CYCLE.length];
  const nextTransition =
    TRANSITION_CYCLE[
      (TRANSITION_CYCLE.indexOf(appearance.themeTransition) + 1) % TRANSITION_CYCLE.length
    ];
  const nextWidth =
    WIDTH_CYCLE[(WIDTH_CYCLE.indexOf(appearance.chatWidth) + 1) % WIDTH_CYCLE.length];
  const nextScale =
    SCALE_CYCLE[(SCALE_CYCLE.indexOf(appearance.fontScale) + 1) % SCALE_CYCLE.length];
  const nextMotion =
    MOTION_CYCLE[(MOTION_CYCLE.indexOf(appearance.motionPreset) + 1) % MOTION_CYCLE.length];
  const nextReasoning =
    REASONING_CYCLE[
      (REASONING_CYCLE.indexOf(activeSession.reasoningEffort) + 1) % REASONING_CYCLE.length
    ];

  items.push(
    {
      id: 'setting:terminal-mode',
      title: 'Toggle Terminal Mode (TUI)',
      subtitle: 'Switch between standard workspace and monospace terminal interface',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['terminal', 'tui', 'monospace', 'crt', 'interface', 'mode', 'toggle'],
      icon: <Terminal className="w-4 h-4" />,
      rightText: appearance.interfaceMode === 'terminal' ? 'On' : 'Off',
      shortcut: 'Ctrl+Shift+T',
      isActive: appearance.interfaceMode === 'terminal',
      onSelect: (origin) =>
        onUpdateAppearance(
          {
            interfaceMode: appearance.interfaceMode === 'terminal' ? 'standard' : 'terminal',
          },
          origin,
          true
        ),
    },
    {
      id: 'setting:ascii-mode',
      title: 'Toggle Fully ASCII Theme Mode (100%)',
      subtitle: 'Pure monospace wireframe, 0px corners, dashed rules, and ASCII glyph chrome',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['ascii', 'wireframe', 'retro', 'box-drawing', 'tui', 'monospace', 'mode', 'theme'],
      icon: <span className="font-mono text-xs font-bold text-[var(--accent)]">[#]</span>,
      rightText: appearance.interfaceMode === 'ascii' ? '100%' : 'Off',
      isActive: appearance.interfaceMode === 'ascii',
      onSelect: (origin) =>
        onUpdateAppearance(
          {
            interfaceMode: appearance.interfaceMode === 'ascii' ? 'standard' : 'ascii',
          },
          origin,
          true
        ),
    },
    {
      id: 'setting:sidebar',
      title: sidebarOpen ? 'Collapse Left Sidebar' : 'Expand Left Sidebar',
      subtitle: 'Show or hide the navigation and thread rail',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['sidebar', 'rail', 'collapse', 'expand', 'toggle', 'layout'],
      icon: <PanelLeft className="w-4 h-4" />,
      rightText: sidebarOpen ? 'Open' : 'Hidden',
      shortcut: 'Ctrl+B',
      onSelect: () => onToggleSidebar(),
    },
    {
      id: 'setting:canvas',
      title: showCanvas ? 'Close Split Canvas Panel' : 'Open Split Canvas Panel',
      subtitle: 'Toggle live code, markdown, and HTML artifact preview pane',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['canvas', 'artifact', 'preview', 'split', 'panel', 'toggle'],
      icon: <PanelRight className="w-4 h-4" />,
      rightText: showCanvas ? 'Open' : 'Closed',
      shortcut: 'Ctrl+.',
      onSelect: () => onToggleCanvas(),
    },
    {
      id: 'setting:scanlines',
      title: 'Toggle CRT Scanlines',
      subtitle: 'Subtle phosphor scanline overlay for Terminal Mode',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['scanlines', 'crt', 'terminal', 'retro', 'toggle'],
      icon: <Sliders className="w-4 h-4" />,
      rightText: appearance.terminalScanlines ? 'On' : 'Off',
      isActive: appearance.terminalScanlines,
      onSelect: () =>
        onUpdateAppearance({ terminalScanlines: !appearance.terminalScanlines }),
    },
    {
      id: 'setting:privacy-emails',
      title: 'Toggle Hide Email Addresses',
      subtitle: 'Blur account emails for screen sharing',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['privacy', 'email', 'hide', 'blur', 'sensor', 'censor', 'screen share'],
      icon: <Sliders className="w-4 h-4" />,
      rightText: appearance.privacyEmails ? 'On' : 'Off',
      isActive: appearance.privacyEmails,
      onSelect: () => onUpdateAppearance({ privacyEmails: !appearance.privacyEmails }),
    },
    {
      id: 'setting:privacy-names',
      title: 'Toggle Hide Project & Chat Names',
      subtitle: 'Blur project names and session titles for screen sharing',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['privacy', 'project', 'session', 'title', 'hide', 'blur', 'sensor', 'censor', 'screen share'],
      icon: <Sliders className="w-4 h-4" />,
      rightText: appearance.privacyNames ? 'On' : 'Off',
      isActive: appearance.privacyNames,
      onSelect: () => onUpdateAppearance({ privacyNames: !appearance.privacyNames }),
    },
    {
      id: 'setting:agent-sound',
      title: 'Toggle Agent Action & Chat Sounds',
      subtitle: `Subtle ${appearance.agentSoundStyle || 'ping'} cue when messages or responses appear`,
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['sound', 'audio', 'mute', 'unmute', 'ping', 'click', 'agent', 'chime'],
      icon: (appearance.agentSoundOn ?? true) ? (
        <Volume2 className="w-4 h-4" />
      ) : (
        <VolumeX className="w-4 h-4" />
      ),
      rightText: (appearance.agentSoundOn ?? true) ? 'On' : 'Off',
      isActive: appearance.agentSoundOn ?? true,
      onSelect: () =>
        onUpdateAppearance({ agentSoundOn: !(appearance.agentSoundOn ?? true) }),
    },
    {
      id: 'setting:redact-secrets',
      title: 'Toggle Secret Redaction (Active Thread)',
      subtitle: 'Mask API keys and tokens before sending to gateway',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['security', 'secret', 'redact', 'mask', 'privacy', 'toggle'],
      icon: <Shield className="w-4 h-4" />,
      rightText: activeSession.redactSecrets ? 'On' : 'Off',
      isActive: activeSession.redactSecrets,
      onSelect: () =>
        onUpdateActiveSession((prev) => ({
          ...prev,
          redactSecrets: !prev.redactSecrets,
        })),
    },
    {
      id: 'setting:surface-pattern',
      title: `Cycle Surface Pattern → ${SURFACE_LABELS[nextSurface]}`,
      subtitle: `Current: ${SURFACE_LABELS[appearance.surfacePattern]}`,
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['surface', 'pattern', 'background', 'dots', 'grid', 'mesh', 'canvas'],
      icon: <LayoutGrid className="w-4 h-4" />,
      rightText: SURFACE_LABELS[appearance.surfacePattern],
      onSelect: () => onUpdateAppearance({ surfacePattern: nextSurface }),
    },
    {
      id: 'setting:theme-transition',
      title: `Cycle Theme Transition → ${TRANSITION_LABELS[nextTransition]}`,
      subtitle: `Current: ${TRANSITION_LABELS[appearance.themeTransition]}`,
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['transition', 'animation', 'pattern', 'iris', 'weave', 'ripple'],
      icon: <Wand2 className="w-4 h-4" />,
      rightText: TRANSITION_LABELS[appearance.themeTransition],
      onSelect: () => onUpdateAppearance({ themeTransition: nextTransition }),
    },
    {
      id: 'setting:chat-width',
      title: `Cycle Reading Width → ${nextWidth}`,
      subtitle: `Current conversation column width: ${appearance.chatWidth}`,
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['width', 'column', 'layout', 'narrow', 'standard', 'wide'],
      icon: <Columns2 className="w-4 h-4" />,
      rightText: appearance.chatWidth,
      onSelect: () => onUpdateAppearance({ chatWidth: nextWidth }),
    },
    {
      id: 'setting:font-scale',
      title: `Cycle Text Scale → ${nextScale.toUpperCase()}`,
      subtitle: `Current typography scale: ${appearance.fontScale.toUpperCase()}`,
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['font', 'text', 'size', 'scale', 'typography'],
      icon: <Type className="w-4 h-4" />,
      rightText: appearance.fontScale.toUpperCase(),
      onSelect: () => onUpdateAppearance({ fontScale: nextScale }),
    },
    {
      id: 'setting:motion-preset',
      title: `Cycle Motion Feel → ${nextMotion}`,
      subtitle: `Current animation preset: ${appearance.motionPreset}`,
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['motion', 'animation', 'spring', 'fluid', 'snappy', 'reduced'],
      icon: <Zap className="w-4 h-4" />,
      rightText: appearance.motionPreset,
      onSelect: () => onUpdateAppearance({ motionPreset: nextMotion }),
    },
    {
      id: 'setting:reasoning-effort',
      title: `Cycle Reasoning Effort → ${nextReasoning}`,
      subtitle: `Active thread thinking depth: ${activeSession.reasoningEffort}`,
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['reasoning', 'thinking', 'effort', 'depth', 'high', 'off'],
      icon: <Sparkles className="w-4 h-4" />,
      rightText: activeSession.reasoningEffort,
      onSelect: () =>
        onUpdateActiveSession((prev) => ({
          ...prev,
          reasoningEffort: nextReasoning,
        })),
    }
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
