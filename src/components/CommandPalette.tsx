import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Bot,
  Check,
  Columns2,
  CornerDownLeft,
  Database,
  Folder,
  FolderPlus,
  GitBranch,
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
} from '../types/gateway';
import {
  AppearancePreferences,
  BUILTIN_THEMES,
  ChatWidth,
  FontScale,
  MotionPreset,
  SurfacePattern,
  ThemeTransitionPattern,
  WorkspaceTheme,
} from '../types/theme';
import { TRANSITION_PATTERN_LABELS } from '../lib/themeTransition';

export type CommandScope = 'all' | 'sessions' | 'projects' | 'agents' | 'settings';

type CommandCategory =
  | 'Recent'
  | 'Projects'
  | 'Sessions'
  | 'Agents & Teams'
  | 'Navigation & Actions'
  | 'Quick Settings'
  | 'Themes';

interface CommandItem {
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
  onSelect: (origin?: { x: number; y: number }) => void;
}

interface CommandPaletteProps {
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
  onSelectTheme: (theme: WorkspaceTheme, origin?: { x: number; y: number }) => void;
  onUpdateAppearance: (
    patch: Partial<AppearancePreferences>,
    origin?: { x: number; y: number },
    triggerPattern?: boolean
  ) => void;
  onUpdateActiveSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  onRefreshGateway: () => void;
}

const RECENT_STORAGE_KEY = 'eay_workspace_cmd_recent_v1';

const SCOPES: { id: CommandScope; label: string; prefix?: string }[] = [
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

const SURFACE_CYCLE: SurfacePattern[] = ['none', 'dots', 'grid', 'mesh', 'scanlines'];
const SURFACE_LABELS: Record<SurfacePattern, string> = {
  none: 'Clean',
  dots: 'Dot Matrix',
  grid: 'Tech Grid',
  mesh: 'Ambient Mesh',
  scanlines: 'Scanlines',
};

const TRANSITION_CYCLE: ThemeTransitionPattern[] = [
  'random',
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

function loadRecentIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveRecentId(id: string): string[] {
  const prev = loadRecentIds();
  const next = [id, ...prev.filter((x) => x !== id)].slice(0, 5);
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

function scoreMatch(item: CommandItem, query: string): number {
  if (!query) return 1;
  const q = query.toLowerCase();
  const title = item.title.toLowerCase();
  const subtitle = (item.subtitle || '').toLowerCase();
  const category = item.category.toLowerCase();
  const keywords = (item.keywords || []).join(' ').toLowerCase();

  if (title === q) return 100;
  if (title.startsWith(q)) return 85;
  if (title.includes(q)) return 70;

  const tokens = q.split(/\s+/).filter(Boolean);
  const haystack = `${title} ${subtitle} ${category} ${keywords}`;
  if (tokens.every((t) => haystack.includes(t))) {
    const titleMatches = tokens.filter((t) => title.includes(t)).length;
    return 45 + titleMatches * 12;
  }

  // Subsequence fuzzy match on title
  let ti = 0;
  let qi = 0;
  while (ti < title.length && qi < q.length) {
    if (title[ti] === q[qi]) qi++;
    ti++;
  }
  if (qi === q.length) return 30;

  return 0;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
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
  onSelectTheme,
  onUpdateAppearance,
  onUpdateActiveSession,
  onRefreshGateway,
}) => {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<CommandScope>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentIds());

  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const ignoreMouseUntilMoveRef = useRef(false);

  // Reset search state on open and focus input
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setScope('all');
      setSelectedIndex(0);
      setRecentIds(loadRecentIds());
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [isOpen]);

  // Parse optional prefix shortcuts (# projects, / sessions, @ agents, > settings)
  const { effectiveScope, effectiveQuery } = useMemo(() => {
    const trimmed = query.trimStart();
    if (scope === 'all') {
      if (trimmed.startsWith('#')) {
        return { effectiveScope: 'projects' as CommandScope, effectiveQuery: trimmed.slice(1).trim() };
      }
      if (trimmed.startsWith('/')) {
        return { effectiveScope: 'sessions' as CommandScope, effectiveQuery: trimmed.slice(1).trim() };
      }
      if (trimmed.startsWith('@')) {
        return { effectiveScope: 'agents' as CommandScope, effectiveQuery: trimmed.slice(1).trim() };
      }
      if (trimmed.startsWith('>')) {
        return { effectiveScope: 'settings' as CommandScope, effectiveQuery: trimmed.slice(1).trim() };
      }
    }
    return { effectiveScope: scope, effectiveQuery: trimmed };
  }, [query, scope]);

  // Build complete command catalog from live app state
  const allCommands = useMemo<CommandItem[]>(() => {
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
      }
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

    // Workspace mode quick-switchers
    (['vibe', 'research', 'writing', 'general'] as WorkspaceMode[]).forEach((mode) => {
      items.push({
        id: `mode:${mode}`,
        title: `Switch Workspace Mode → ${MODE_LABELS[mode]}`,
        subtitle: `Set active thread mode to ${MODE_LABELS[mode]}`,
        category: 'Quick Settings',
        scope: 'settings',
        keywords: ['mode', 'workspace', mode, MODE_LABELS[mode].toLowerCase()],
        icon: <Sparkles className="w-4 h-4" />,
        rightText: activeSession.mode === mode ? 'Active' : undefined,
        isActive: activeSession.mode === mode,
        onSelect: () => {
          onUpdateActiveSession((prev) => ({
            ...prev,
            mode,
            reasoningEffort:
              mode === 'research' && prev.reasoningEffort === 'off'
                ? 'high'
                : prev.reasoningEffort,
          }));
          onNavigate('workspace');
        },
      });
    });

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
  }, [
    activeProjectId,
    projects,
    sessions,
    navSection,
    activeSession,
    gatewaySessions,
    agents,
    teams,
    subagentTree,
    appearance,
    sidebarOpen,
    showCanvas,
    customThemes,
    activeTheme.id,
    onSelectProject,
    onCreateProject,
    onSelectSession,
    onOpenGatewaySession,
    onNewSession,
    onNavigate,
    onToggleSidebar,
    onToggleCanvas,
    onOpenThemeStudio,
    onSelectTheme,
    onUpdateAppearance,
    onUpdateActiveSession,
    onRefreshGateway,
  ]);

  // Filter, score, and group commands
  const { grouped, flatList } = useMemo(() => {
    const scoped =
      effectiveScope === 'all'
        ? allCommands
        : allCommands.filter((item) => item.scope === effectiveScope);

    if (!effectiveQuery) {
      const groups: Array<{ label: CommandCategory; items: CommandItem[] }> = [];

      // Surface Recent items first when viewing All with empty query
      if (effectiveScope === 'all' && recentIds.length > 0) {
        const recents = recentIds
          .map((id) => scoped.find((c) => c.id === id))
          .filter((x): x is CommandItem => Boolean(x));
        if (recents.length > 0) {
          groups.push({ label: 'Recent', items: recents });
        }
      }

      const categoryOrder: CommandCategory[] = [
        'Projects',
        'Sessions',
        'Agents & Teams',
        'Quick Settings',
        'Navigation & Actions',
        'Themes',
      ];

      const recentSet = new Set(effectiveScope === 'all' ? recentIds : []);
      categoryOrder.forEach((cat) => {
        const catItems = scoped.filter((c) => c.category === cat && !recentSet.has(c.id));
        if (catItems.length > 0) {
          // Keep default browse crisp without drowning the list in 20+ items per group
          const limit = effectiveScope === 'all' ? (cat === 'Themes' ? 4 : 6) : 30;
          groups.push({ label: cat, items: catItems.slice(0, limit) });
        }
      });

      const flat = groups.flatMap((g) => g.items);
      return { grouped: groups, flatList: flat };
    }

    const scored = scoped
      .map((item) => ({ item, score: scoreMatch(item, effectiveQuery) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score);

    const byCategory = new Map<CommandCategory, CommandItem[]>();
    scored.forEach(({ item }) => {
      const existing = byCategory.get(item.category) || [];
      existing.push(item);
      byCategory.set(item.category, existing);
    });

    const groups = Array.from(byCategory.entries()).map(([label, items]) => ({
      label,
      items,
    }));
    const flat = groups.flatMap((g) => g.items);
    return { grouped: groups, flatList: flat };
  }, [allCommands, effectiveScope, effectiveQuery, recentIds]);

  // Clamp selected index whenever result length changes
  useEffect(() => {
    setSelectedIndex((prev) => {
      if (flatList.length === 0) return 0;
      return Math.min(prev, flatList.length - 1);
    });
  }, [flatList.length]);

  // Keep active item visible during keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const node = itemRefs.current.get(selectedIndex);
    if (node) {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex, isOpen]);

  const executeItem = (item: CommandItem, el?: HTMLElement | null) => {
    const rect = el?.getBoundingClientRect();
    const origin = rect
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : { x: window.innerWidth / 2, y: window.innerHeight * 0.25 };
    setRecentIds(saveRecentId(item.id));
    onClose();
    item.onSelect(origin);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      ignoreMouseUntilMoveRef.current = true;
      setSelectedIndex((prev) => (flatList.length === 0 ? 0 : (prev + 1) % flatList.length));
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      ignoreMouseUntilMoveRef.current = true;
      setSelectedIndex((prev) =>
        flatList.length === 0 ? 0 : (prev - 1 + flatList.length) % flatList.length
      );
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const idx = SCOPES.findIndex((s) => s.id === scope);
      const next = e.shiftKey
        ? SCOPES[(idx - 1 + SCOPES.length) % SCOPES.length]
        : SCOPES[(idx + 1) % SCOPES.length];
      setScope(next.id);
      setSelectedIndex(0);
      return;
    }

    if (e.key === 'Backspace' && query === '' && scope !== 'all') {
      e.preventDefault();
      setScope('all');
      setSelectedIndex(0);
      return;
    }

    if (e.key === 'Enter' && flatList[selectedIndex]) {
      e.preventDefault();
      const el = itemRefs.current.get(selectedIndex);
      executeItem(flatList[selectedIndex], el);
    }
  };

  const modalTransition =
    appearance.motionPreset === 'reduced'
      ? { duration: 0.01 }
      : appearance.motionPreset === 'snappy'
      ? { type: 'spring' as const, stiffness: 520, damping: 38, mass: 0.75 }
      : { type: 'spring' as const, stiffness: 400, damping: 32, mass: 0.85 };

  let runningIndex = 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="command-palette-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: appearance.motionPreset === 'reduced' ? 0.01 : 0.14 }}
          onClick={onClose}
          onMouseMove={() => {
            ignoreMouseUntilMoveRef.current = false;
          }}
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/60 backdrop-blur-[3px]"
        >
          <motion.div
            key="command-palette-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Global Command Palette"
            initial={{ opacity: 0, scale: 0.97, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={modalTransition}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            className="w-full max-w-[640px] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Search Input Header */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
              {appearance.interfaceMode === 'terminal' ? (
                <span className="font-mono text-sm font-semibold text-[var(--accent)] shrink-0 select-none">
                  $
                </span>
              ) : (
                <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              )}
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                placeholder="Search projects, agent sessions, settings, or themes... (# / @ >)"
                className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSelectedIndex(0);
                    inputRef.current?.focus();
                  }}
                  className="text-[11px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] px-1.5 py-0.5 rounded-[var(--radius-sm)] hover:bg-[var(--bg-hover)] transition-colors"
                >
                  Clear
                </button>
              )}
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)]">
                ESC
              </kbd>
            </div>

            {/* Scope Filter Bar */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="flex items-center gap-1 overflow-x-auto">
                {SCOPES.map((s) => {
                  const active = effectiveScope === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setScope(s.id);
                        setSelectedIndex(0);
                        inputRef.current?.focus();
                      }}
                      className={`relative px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                        active
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="cmd-scope-active"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-strong)]"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1">
                        {s.prefix && (
                          <span className="font-mono text-[10px] opacity-60">{s.prefix}</span>
                        )}
                        <span>{s.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums shrink-0 pr-1">
                {flatList.length} result{flatList.length === 1 ? '' : 's'}
              </span>
            </div>

            {/* Results List */}
            <div className="max-h-[54vh] overflow-y-auto p-2 space-y-3">
              {grouped.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-1.5">
                  <div className="text-sm font-medium text-[var(--text-secondary)]">
                    No matching commands
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    Try searching for a project name, agent, session title, theme, or toggle.
                  </div>
                </div>
              ) : (
                grouped.map((group) => (
                  <div key={group.label} className="space-y-0.5">
                    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {group.label}
                    </div>
                    {group.items.map((item) => {
                      const itemIndex = runningIndex++;
                      const isSelected = itemIndex === selectedIndex;
                      return (
                        <button
                          key={`${group.label}-${item.id}`}
                          ref={(el) => {
                            if (el) {
                              itemRefs.current.set(itemIndex, el);
                            } else {
                              itemRefs.current.delete(itemIndex);
                            }
                          }}
                          type="button"
                          onMouseEnter={() => {
                            if (!ignoreMouseUntilMoveRef.current) {
                              setSelectedIndex(itemIndex);
                            }
                          }}
                          onClick={(e) => executeItem(item, e.currentTarget)}
                          className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-[var(--radius-sm)] text-left transition-colors ${
                            isSelected
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`shrink-0 ${
                                isSelected ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {item.icon}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-[var(--text-primary)] truncate flex items-center gap-2">
                                <span className="truncate">{item.title}</span>
                                {item.isActive && (
                                  <Check className="w-3 h-3 text-[var(--accent)] shrink-0" />
                                )}
                              </div>
                              {item.subtitle && (
                                <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                                  {item.subtitle}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {item.swatches && (
                              <span className="inline-flex items-center gap-1" aria-hidden="true">
                                {item.swatches.map((hex, i) => (
                                  <span
                                    key={i}
                                    className="w-2.5 h-2.5 rounded-full border border-[var(--border-strong)]"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </span>
                            )}
                            {item.rightText && (
                              <span
                                className={`text-[11px] font-mono tabular-nums ${
                                  item.isActive
                                    ? 'text-[var(--accent)]'
                                    : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {item.rightText}
                              </span>
                            )}
                            {item.shortcut && (
                              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-canvas)]">
                                {item.shortcut}
                              </kbd>
                            )}
                            {isSelected && (
                              <CornerDownLeft className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            {/* Footer Keyboard Hints */}
            <div className="px-4 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between gap-4 text-[11px] text-[var(--text-muted)]">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="inline-flex items-center gap-1">
                  <kbd className="px-1 py-0.5 font-mono text-[10px] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)]">
                    ↑↓
                  </kbd>
                  <span>Navigate</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="px-1 py-0.5 font-mono text-[10px] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)]">
                    ↵
                  </kbd>
                  <span>Run</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="px-1 py-0.5 font-mono text-[10px] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)]">
                    Tab
                  </kbd>
                  <span>Scope</span>
                </span>
              </div>
              <span className="font-mono text-[10px] hidden sm:inline">
                # projects · / sessions · @ agents · &gt; settings
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
