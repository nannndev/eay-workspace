import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Bot,
  Command,
  Database,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  MessageSquare,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Search,
  Server,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  CanvasArtifact,
  GatewayAccount,
  GatewayAccountUsage,
  GatewayAgent,
  GatewayAnalytics,
  GatewayApproval,
  GatewayConfig,
  GatewayEvent,
  GatewayHealth,
  GatewayLatencySample,
  GatewayMcpServer,
  GatewayModel,
  GatewayProject,
  GatewayProvider,
  GatewaySessionSummary,
  GatewaySettings,
  GatewaySkill,
  GatewayStats,
  GatewaySubagentRun,
  GatewayTeam,
  GatewayUsageRow,
  GatewayVirtualKey,
  NavSection,
  WorkspaceMessage,
  WorkspaceMode,
  WorkspaceSession,
} from './types/gateway';
import {
  AppearancePreferences,
  ThemeTransitionPattern,
  WorkspaceTheme,
} from './types/theme';
import {
  applyThemeToDocument,
  loadActiveThemeId,
  loadAppearance,
  loadCustomThemes,
  resolveThemeById,
  saveActiveThemeId,
  saveAppearance,
  saveCustomThemes,
} from './lib/themeEngine';
import {
  createProject,
  listGatewayDirs,
  deleteGatewaySession,
  renameGatewaySession,
  getAccountsUsage,
  getActivitySnapshot,
  getGatewayAnalytics,
  getGatewaySession,
  getGatewayStats,
  getRoutingSettings,
  getSubagentTree,
  listAccounts,
  listAgents,
  listApprovals,
  listCombos,
  listGatewaySessions,
  listMcpServers,
  listModels,
  listProjects,
  listProviders,
  listSkills,
  listTeams,
  listUsageLogs,
  listVirtualKeys,
  probeGatewayHealth,
  subscribeGatewayEvents,
  updateProject,
} from './lib/gatewayClient';
import {
  createSession,
  loadGatewayConfig,
  loadSessions,
  saveGatewayConfig,
  saveSessions,
} from './lib/workspaceStore';
import { WorkspaceView } from './components/WorkspaceView';
import { AgentsTeamsView } from './components/AgentsTeamsView';
import { ActivityView } from './components/ActivityView';
import { GatewayConsoleView } from './components/GatewayConsoleView';
import { ThemeStudioModal } from './components/ThemeStudioModal';
import { ProjectModal } from './components/ProjectModal';
import { ProjectFilesTree } from './components/ProjectFilesTree';
import { CommandPalette } from './components/CommandPalette';
import { ThemeSwitcherDropdown } from './components/ThemeSwitcherDropdown';
import { EayLogo } from './components/EayLogo';
import { runWholeUiThemeTransition } from './lib/themeTransition';

const MODE_LABELS: Record<WorkspaceMode, string> = {
  vibe: 'Vibe Code',
  research: 'Research',
  writing: 'Writing',
  general: 'General',
};

const MODE_SHORT: Record<WorkspaceMode, string> = {
  vibe: 'Code',
  research: 'Research',
  writing: 'Docs',
  general: 'Chat',
};

export default function App() {
  // Theme & Appearance state (defaults to Deep Obsidian dark mode)
  const [customThemes, setCustomThemes] = useState<WorkspaceTheme[]>(() => loadCustomThemes());
  const [activeTheme, setActiveTheme] = useState<WorkspaceTheme>(() =>
    resolveThemeById(loadActiveThemeId(), loadCustomThemes())
  );
  const [appearance, setAppearance] = useState<AppearancePreferences>(() => loadAppearance());
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  // Navigation & layout state
  const [navSection, setNavSection] = useState<NavSection>('workspace');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showCanvas, setShowCanvas] = useState(false);
  const [sessionQuery, setSessionQuery] = useState('');

  // Gateway connection & data state
  const [config, setConfig] = useState<GatewayConfig>(() => loadGatewayConfig());
  const [health, setHealth] = useState<GatewayHealth>({ status: 'offline' });
  const [latencyHistory, setLatencyHistory] = useState<GatewayLatencySample[]>([]);
  const [lastHeartbeatTs, setLastHeartbeatTs] = useState<number>(0);
  const [models, setModels] = useState<GatewayModel[]>([]);
  const [combos, setCombos] = useState<Record<string, string[]>>({});
  const [projects, setProjects] = useState<GatewayProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [projectModalState, setProjectModalState] = useState<{
    open: boolean;
    editing: GatewayProject | null;
  }>({ open: false, editing: null });
  const [agents, setAgents] = useState<GatewayAgent[]>([]);
  const [teams, setTeams] = useState<GatewayTeam[]>([]);
  const [skills, setSkills] = useState<GatewaySkill[]>([]);
  const [mcpServers, setMcpServers] = useState<GatewayMcpServer[]>([]);
  const [providers, setProviders] = useState<GatewayProvider[]>([]);
  const [accounts, setAccounts] = useState<GatewayAccount[]>([]);
  const [accountUsage, setAccountUsage] = useState<GatewayAccountUsage[]>([]);
  const [routingSettings, setRoutingSettings] = useState<GatewaySettings | null>(null);
  const [liveEvents, setLiveEvents] = useState<GatewayEvent[]>([]);
  const [subagentTree, setSubagentTree] = useState<GatewaySubagentRun[]>([]);
  const [approvals, setApprovals] = useState<GatewayApproval[]>([]);
  const [stats, setStats] = useState<GatewayStats | null>(null);
  const [analytics, setAnalytics] = useState<GatewayAnalytics | null>(null);
  const [virtualKeys, setVirtualKeys] = useState<GatewayVirtualKey[]>([]);
  const [usageLogs, setUsageLogs] = useState<GatewayUsageRow[]>([]);
  const [gatewaySessions, setGatewaySessions] = useState<GatewaySessionSummary[]>([]);
  const [sessionSource, setSessionSource] = useState<'local' | 'gateway'>('local');
  const [collapsedProjects, setCollapsedProjects] = useState<Record<string, boolean>>({});
  const [showFiles, setShowFiles] = useState(false);
  const [projectChangesCount, setProjectChangesCount] = useState(0);
  const [pendingPrompt, setPendingPrompt] = useState<{ id: number; prompt: string } | null>(null);

  // Workspace sessions
  const [sessions, setSessions] = useState<WorkspaceSession[]>(() => loadSessions());
  const [activeSessionId, setActiveSessionId] = useState<string>(() => loadSessions()[0].id);

  // Apply theme & appearance CSS custom properties immediately on change
  useEffect(() => {
    applyThemeToDocument(activeTheme, appearance);
    saveActiveThemeId(activeTheme.id);
    saveAppearance(appearance);
  }, [activeTheme, appearance]);

  const handleSelectThemeAnimated = useCallback(
    (
      nextTheme: WorkspaceTheme,
      origin?: { x: number; y: number },
      skipPattern = false,
      appearancePatch?: Partial<AppearancePreferences>
    ) => {
      const nextAppearance = appearancePatch ? { ...appearance, ...appearancePatch } : appearance;
      const pattern: ThemeTransitionPattern = skipPattern
        ? 'none'
        : nextAppearance.themeTransition;

      runWholeUiThemeTransition({
        pattern,
        motionPreset: nextAppearance.motionPreset,
        origin,
        accentColor: nextTheme.palette.accent,
        onCommit: () => {
          applyThemeToDocument(nextTheme, nextAppearance);
          setActiveTheme(nextTheme);
          if (appearancePatch) {
            setAppearance(nextAppearance);
          }
        },
      });
    },
    [appearance]
  );

  const handleUpdateAppearance = useCallback(
    (
      patch: Partial<AppearancePreferences>,
      origin?: { x: number; y: number },
      triggerPattern = false
    ) => {
      const nextAppearance: AppearancePreferences = { ...appearance, ...patch };
      const pattern: ThemeTransitionPattern = triggerPattern
        ? nextAppearance.themeTransition
        : 'none';

      runWholeUiThemeTransition({
        pattern,
        motionPreset: nextAppearance.motionPreset,
        origin,
        accentColor: activeTheme.palette.accent,
        onCommit: () => {
          applyThemeToDocument(activeTheme, nextAppearance);
          setAppearance(nextAppearance);
        },
      });
    },
    [appearance, activeTheme]
  );

  const handlePreviewTransition = useCallback(
    (pattern: ThemeTransitionPattern, origin?: { x: number; y: number }) => {
      runWholeUiThemeTransition({
        pattern,
        motionPreset: appearance.motionPreset === 'reduced' ? 'fluid' : appearance.motionPreset,
        origin,
        accentColor: activeTheme.palette.accent,
        onCommit: () => {
          applyThemeToDocument(activeTheme, appearance);
        },
      });
    },
    [activeTheme, appearance]
  );

  // Persist sessions
  useEffect(() => {
    saveSessions(sessions);
  }, [sessions]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || sessions[0],
    [sessions, activeSessionId]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key === '.') {
        e.preventDefault();
        setShowCanvas((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setThemeModalOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        handleUpdateAppearance(
          {
            interfaceMode: appearance.interfaceMode === 'terminal' ? 'standard' : 'terminal',
          },
          undefined,
          true
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appearance.interfaceMode, handleUpdateAppearance]);

  const recordLatencySample = useCallback((sample: GatewayLatencySample) => {
    setLastHeartbeatTs(sample.ts);
    setLatencyHistory((prev) => [...prev, sample].slice(-24));
  }, []);

  const handlePingGateway = useCallback(
    async (cfg: GatewayConfig = config) => {
      const probe = await probeGatewayHealth(cfg);
      setHealth(probe);
      recordLatencySample({
        ts: Date.now(),
        latencyMs: typeof probe.latencyMs === 'number' ? probe.latencyMs : null,
        status: probe.status,
        source: 'health',
      });
    },
    [config, recordLatencySample]
  );

  // Load all gateway resources in parallel when healthy
  const refreshGatewayData = useCallback(
    async (cfg: GatewayConfig = config) => {
      const probe = await probeGatewayHealth(cfg);
      setHealth(probe);
      recordLatencySample({
        ts: Date.now(),
        latencyMs: typeof probe.latencyMs === 'number' ? probe.latencyMs : null,
        status: probe.status,
        source: 'health',
      });
      if (probe.status !== 'ok') return;

      const [
        modelsRes,
        combosRes,
        projectsRes,
        agentsRes,
        teamsRes,
        skillsRes,
        mcpRes,
        providersRes,
        accountsRes,
        usageRes,
        settingsRes,
        activityRes,
        treeRes,
        approvalsRes,
        statsRes,
        analyticsRes,
        keysRes,
        usageLogsRes,
        gwSessionsRes,
      ] = await Promise.allSettled([
        listModels(cfg),
        listCombos(cfg),
        listProjects(cfg),
        listAgents(cfg),
        listTeams(cfg),
        listSkills(cfg),
        listMcpServers(cfg),
        listProviders(cfg),
        listAccounts(cfg),
        getAccountsUsage(cfg),
        getRoutingSettings(cfg),
        getActivitySnapshot(cfg),
        getSubagentTree(cfg),
        listApprovals(cfg),
        getGatewayStats(cfg),
        getGatewayAnalytics(cfg, 7),
        listVirtualKeys(cfg),
        listUsageLogs(cfg, 100),
        listGatewaySessions(cfg, 100),
      ]);

      if (modelsRes.status === 'fulfilled') setModels(modelsRes.value);
      if (combosRes.status === 'fulfilled') setCombos(combosRes.value);
      if (projectsRes.status === 'fulfilled') setProjects(projectsRes.value);
      if (agentsRes.status === 'fulfilled') setAgents(agentsRes.value);
      if (teamsRes.status === 'fulfilled') setTeams(teamsRes.value);
      if (skillsRes.status === 'fulfilled') setSkills(skillsRes.value);
      if (mcpRes.status === 'fulfilled') setMcpServers(mcpRes.value);
      if (providersRes.status === 'fulfilled') setProviders(providersRes.value);
      if (accountsRes.status === 'fulfilled') setAccounts(accountsRes.value.accounts);
      if (usageRes.status === 'fulfilled') setAccountUsage(usageRes.value);
      if (settingsRes.status === 'fulfilled') setRoutingSettings(settingsRes.value);
      if (activityRes.status === 'fulfilled') setLiveEvents(activityRes.value.events);
      if (treeRes.status === 'fulfilled') setSubagentTree(treeRes.value);
      if (approvalsRes.status === 'fulfilled') setApprovals(approvalsRes.value);
      if (statsRes.status === 'fulfilled') setStats(statsRes.value);
      if (analyticsRes.status === 'fulfilled') setAnalytics(analyticsRes.value);
      if (keysRes.status === 'fulfilled') setVirtualKeys(keysRes.value);
      if (usageLogsRes.status === 'fulfilled') setUsageLogs(usageLogsRes.value);
      if (gwSessionsRes.status === 'fulfilled') setGatewaySessions(gwSessionsRes.value);
    },
    [config, recordLatencySample]
  );

  useEffect(() => {
    refreshGatewayData(config);
  }, [config, refreshGatewayData]);

  // Real-time background gateway latency heartbeat poller
  useEffect(() => {
    let cancelled = false;
    const intervalMs = health.status === 'ok' ? 6000 : 12000;
    const timer = window.setInterval(async () => {
      if (cancelled || document.hidden) return;
      const probe = await probeGatewayHealth(config);
      if (cancelled) return;
      setHealth(probe);
      recordLatencySample({
        ts: Date.now(),
        latencyMs: typeof probe.latencyMs === 'number' ? probe.latencyMs : null,
        status: probe.status,
        source: 'health',
      });
    }, intervalMs);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [config, health.status, recordLatencySample]);

  // Subscribe to SSE /gateway/events when gateway is online
  useEffect(() => {
    if (health.status !== 'ok') return;
    const unsubscribe = subscribeGatewayEvents(config, (evt) => {
      setLiveEvents((prev) => [evt, ...prev].slice(0, 150));
      setLastHeartbeatTs(Date.now());
      if (typeof evt.meta?.duration_ms === 'number' && evt.meta.duration_ms > 0) {
        recordLatencySample({
          ts: Date.now(),
          latencyMs: evt.meta.duration_ms,
          status: 'ok',
          source: 'sse',
          agent: evt.agent,
        });
      }
      if (
        evt.phase === 'awaiting_approval' ||
        evt.phase === 'approved' ||
        evt.phase === 'denied'
      ) {
        listApprovals(config)
          .then(setApprovals)
          .catch(() => {});
      }
      if (evt.phase === 'completed' || evt.phase === 'failed' || evt.phase === 'cancelled') {
        getSubagentTree(config)
          .then(setSubagentTree)
          .catch(() => {});
      }
    });
    return unsubscribe;
  }, [health.status, config, recordLatencySample]);

  const handleSaveConfig = (next: GatewayConfig) => {
    setConfig(next);
    saveGatewayConfig(next);
    refreshGatewayData(next);
  };

  const handleUpdateActiveSession = useCallback(
    (updater: (prev: WorkspaceSession) => WorkspaceSession) => {
      setSessions((prev) =>
        prev.map((s) => (s.id === activeSession.id ? updater(s) : s))
      );
    },
    [activeSession.id]
  );

  const handleOpenFileInCanvas = useCallback(
    (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => {
      const id = `art_${Math.random().toString(36).slice(2, 9)}`;
      handleUpdateActiveSession((prev) => ({
        ...prev,
        artifacts: [...prev.artifacts, { ...artifact, id, updatedAt: Date.now() }],
        activeArtifactId: id,
        updatedAt: Date.now(),
      }));
      setNavSection('workspace');
      setShowCanvas(true);
    },
    [handleUpdateActiveSession]
  );

  const handleSendFileToChat = useCallback((payload: { prompt: string; title?: string }) => {
    setNavSection('workspace');
    setPendingPrompt({ id: Date.now(), prompt: payload.prompt });
  }, []);

  const handleConsumePendingPrompt = useCallback(() => {
    setPendingPrompt(null);
  }, []);

  const handleNewSession = (
    mode: WorkspaceMode = activeSession?.mode || 'vibe',
    overrides: Partial<WorkspaceSession> = {}
  ) => {
    const fresh = createSession(mode, activeProjectId, overrides);
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setNavSection('workspace');
  };

  const handleSelectProject = useCallback(
    (projectId: string | null) => {
      setActiveProjectId(projectId);
      setProjectChangesCount(0);
      if (activeSession && activeSession.messages.length === 0) {
        handleUpdateActiveSession((prev) => ({ ...prev, projectId }));
      }
    },
    [activeSession, handleUpdateActiveSession]
  );

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (remaining.length === 0) {
        const fresh = createSession('vibe', activeProjectId);
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (activeSessionId === id) {
        setActiveSessionId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleOpenGatewaySession = async (summary: GatewaySessionSummary) => {
    try {
      const detail = await getGatewaySession(config, summary.id);
      const loadedMessages: WorkspaceMessage[] = (detail.messages || [])
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m, idx) => ({
          id: `gw_${summary.id}_${idx}`,
          role: m.role,
          content:
            typeof m.content === 'string'
              ? m.content
              : Array.isArray(m.content)
              ? m.content.map((p) => p.text || '').join('\n')
              : '',
          createdAt: m.ts ? m.ts * 1000 : Date.now(),
        }));
      const firstUser = loadedMessages.find((m) => m.role === 'user')?.content;
      const title = detail.title || summary.title || (firstUser
        ? firstUser.slice(0, 40) + (firstUser.length > 40 ? '...' : '')
        : summary.session || summary.id);

      setSessions((prev) => {
        const existing = prev.find((s) => s.id === summary.session || s.id === summary.id);
        if (existing) {
          return prev.map((s) =>
            s.id === existing.id
              ? {
                  ...s,
                  title,
                  projectId: detail.project ?? summary.project ?? s.projectId,
                  teamId: detail.team ?? summary.team ?? s.teamId,
                  messages: loadedMessages,
                  updatedAt: Date.now(),
                }
              : s
          );
        }
        const imported = createSession('general', detail.project ?? summary.project ?? null, {
          id: summary.session || summary.id,
          title,
          teamId: detail.team ?? summary.team ?? null,
          messages: loadedMessages,
        });
        return [imported, ...prev];
      });
      setActiveSessionId(summary.session || summary.id);
      setNavSection('workspace');
    } catch {
      // ignore fetch error
    }
  };

  // Inline rename: `local:<id>` for browser chats, `gw:<id>` for gateway sessions.
  const [renaming, setRenaming] = useState<{ key: string; value: string } | null>(null);
  const commitRename = async () => {
    if (!renaming) return;
    const { key, value } = renaming;
    setRenaming(null);
    const title = value.trim();
    if (key.startsWith('local:')) {
      const id = key.slice(6);
      if (title) setSessions((prev) => prev.map((x) => (x.id === id ? { ...x, title } : x)));
      return;
    }
    const id = key.slice(3);
    await renameGatewaySession(config, id, title).catch(() => {});
    setGatewaySessions((prev) => prev.map((x) => (x.id === id ? { ...x, title: title || null } : x)));
  };
  const renameInput = (
    <input
      autoFocus
      value={renaming?.value ?? ''}
      onChange={(e) => setRenaming((r) => (r ? { ...r, value: e.target.value } : r))}
      onBlur={commitRename}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commitRename();
        if (e.key === 'Escape') setRenaming(null);
      }}
      aria-label="Rename chat"
      className="flex-1 min-w-0 px-1.5 py-1 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--accent)] text-[var(--text-primary)] outline-none"
    />
  );

  const handleDeleteGatewaySession = async (id: string) => {
    await deleteGatewaySession(config, id).catch(() => {});
    setGatewaySessions((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSaveCustomTheme = (theme: WorkspaceTheme) => {
    setCustomThemes((prev) => {
      const exists = prev.some((t) => t.id === theme.id);
      const next = exists ? prev.map((t) => (t.id === theme.id ? theme : t)) : [...prev, theme];
      saveCustomThemes(next);
      return next;
    });
  };

  const handleDeleteCustomTheme = (id: string) => {
    setCustomThemes((prev) => {
      const next = prev.filter((t) => t.id !== id);
      saveCustomThemes(next);
      return next;
    });
    if (activeTheme.id === id) {
      setActiveTheme(resolveThemeById('deep-obsidian', []));
    }
  };

  const handleSaveProject = async (payload: {
    id?: string;
    name: string;
    instructions: string;
    metadata: Record<string, unknown>;
    root?: string;
    create?: boolean;
  }) => {
    const { id, ...body } = payload;
    if (id) {
      await updateProject(config, id, body);
    } else {
      const created = await createProject(config, body);
      if (created?.id) setActiveProjectId(created.id);
    }
    await refreshGatewayData(config);
  };

  const filteredSessions = useMemo(() => {
    const q = sessionQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if (!q) return true;
      return s.title.toLowerCase().includes(q) || s.model.toLowerCase().includes(q);
    });
  }, [sessions, sessionQuery]);

  const filteredGatewaySessions = useMemo(() => {
    const q = sessionQuery.trim().toLowerCase();
    return gatewaySessions.filter((s) => {
      if (!q) return true;
      return (
        (s.session || '').toLowerCase().includes(q) ||
        (s.id || '').toLowerCase().includes(q) ||
        (s.owner || '').toLowerCase().includes(q)
      );
    });
  }, [gatewaySessions, sessionQuery]);

  const activeProject = projects.find((p) => p.id === activeProjectId) || null;

  const sidebarTransition =
    appearance.motionPreset === 'snappy'
      ? { type: 'spring' as const, stiffness: 480, damping: 38, mass: 0.85 }
      : appearance.motionPreset === 'reduced'
      ? { duration: 0.01 }
      : { type: 'spring' as const, stiffness: 340, damping: 32, mass: 0.9 };

  const viewDuration =
    appearance.motionPreset === 'snappy'
      ? 0.12
      : appearance.motionPreset === 'reduced'
      ? 0.01
      : 0.18;

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Left Collapsible Sidebar with Smooth Spring Width/Slide Animation */}
      <AnimatePresence initial={false}>
        {sidebarOpen && (
          <motion.aside
            key="workspace-sidebar"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 264, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={sidebarTransition}
            className="shrink-0 overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <motion.div
              initial={{ x: -16 }}
              animate={{ x: 0 }}
              exit={{ x: -16 }}
              transition={sidebarTransition}
              className="w-[264px] h-full flex flex-col"
            >
              {/* Sidebar Brand Header */}
              <div className="h-13 px-3.5 flex items-center justify-between border-b border-[var(--border-subtle)] shrink-0">
                <button
                  type="button"
                  onClick={() => setNavSection('workspace')}
                  className="inline-flex items-center gap-2.5 min-w-0 text-left group focus-visible:outline-none"
                >
                  <EayLogo
                    size={24}
                    terminal={appearance.interfaceMode === 'terminal'}
                    className="transition-transform duration-200 group-hover:scale-105"
                  />
                  <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
                    {appearance.interfaceMode === 'terminal' ? 'eay@workspace' : 'eay workspace'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  title="Collapse sidebar (Cmd+B)"
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </div>

              {/* Primary Navigation with Sliding Active Highlight */}
              <nav className="p-2.5 space-y-0.5 border-b border-[var(--border-subtle)]">
                {(
                  [
                    { id: 'workspace', label: 'Workspace', icon: MessageSquare },
                    { id: 'agents', label: 'Agents & Teams', icon: Bot },
                    {
                      id: 'activity',
                      label:
                        approvals.length > 0
                          ? `Agent Tree (${approvals.length})`
                          : 'Agent Tree',
                      icon: Activity,
                    },
                    { id: 'gateway', label: 'Gateway & Routing', icon: Server },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const isActive = navSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setNavSection(item.id)}
                      className={`relative w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                        isActive
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="sidebar-nav-active"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          className="absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]"
                        />
                      )}
                      <Icon className="relative z-10 w-4 h-4 shrink-0 text-[var(--text-muted)]" />
                      <span className="relative z-10 truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              {/* Projects → Sessions (nested) */}
              <div className="flex-1 flex flex-col min-h-0 p-2.5">
                <div className="flex items-center justify-between gap-2 px-1 pb-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Projects</span>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setSessionSource(sessionSource === 'local' ? 'gateway' : 'local')}
                      title={sessionSource === 'local' ? 'Showing chats saved in this browser' : 'Showing sessions saved on the gateway'}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    >
                      <Database className="w-2.5 h-2.5" />
                      {sessionSource === 'local' ? 'local' : 'gateway'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setProjectModalState({ open: true, editing: null })}
                      title="Open a folder as a project"
                      className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="relative mb-2">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={sessionQuery}
                    onChange={(e) => setSessionQuery(e.target.value)}
                    placeholder="Filter chats..."
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
                  />
                </div>

                <div className="flex-1 overflow-y-auto space-y-0.5">
                  {[...projects.map((p) => ({ id: p.id as string | null, name: p.name, project: p as GatewayProject | null })),
                    { id: null as string | null, name: 'No project', project: null as GatewayProject | null }].map((group) => {
                    const open = collapsedProjects[group.id ?? ''] !== true;
                    const isActiveGroup = activeProjectId === group.id;
                    const localRows = filteredSessions.filter((x) => (x.projectId ?? null) === group.id);
                    const gwRows = filteredGatewaySessions.filter((x) => (x.project ?? null) === group.id);
                    const count = sessionSource === 'local' ? localRows.length : gwRows.length;
                    if (group.id === null && count === 0) return null;
                    return (
                      <div key={group.id ?? 'none'}>
                        <div
                          className={`group flex items-center gap-1 px-1.5 py-1.5 rounded-[var(--radius-sm)] ${
                            isActiveGroup ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                          } hover:bg-[var(--bg-hover)]`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              // First click selects (and opens) a project; clicking the active one folds it.
                              setCollapsedProjects((c) => ({ ...c, [group.id ?? '']: isActiveGroup ? open : false }));
                              handleSelectProject(group.id);
                            }}
                            className="flex-1 min-w-0 flex items-center gap-1.5 text-left text-xs font-medium"
                            title={group.project?.root || group.name}
                          >
                            {open ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />}
                            {open ? <FolderOpen className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" /> : <Folder className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />}
                            <span className="truncate">{group.name}</span>
                            <span className="ml-auto text-[10px] font-mono text-[var(--text-muted)]">{count || ''}</span>
                          </button>
                          {group.project && (
                            <button
                              type="button"
                              onClick={() => setProjectModalState({ open: true, editing: group.project })}
                              aria-label={`Edit ${group.name}`}
                              className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] opacity-0 group-hover:opacity-100"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          )}
                          {sessionSource === 'local' && (
                            <button
                              type="button"
                              onClick={() => {
                                handleSelectProject(group.id);
                                handleNewSession(activeSession?.mode || 'vibe', { projectId: group.id });
                              }}
                              aria-label={`New chat in ${group.name}`}
                              className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] opacity-0 group-hover:opacity-100"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        {open && (
                          <div className="ml-3 pl-2 border-l border-[var(--border-subtle)] space-y-0.5">
                            {count === 0 && (
                              <div className="px-2 py-1 text-[11px] text-[var(--text-muted)]">
                                {sessionSource === 'local' ? 'No chats yet' : health.status === 'ok' ? 'No gateway sessions' : 'Gateway offline'}
                              </div>
                            )}
                            {sessionSource === 'local'
                              ? localRows.map((sess) => {
                                  const isSelected = navSection === 'workspace' && sess.id === activeSession.id;
                                  return (
                                    <div
                                      key={sess.id}
                                      className={`group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-[var(--radius-sm)] transition-colors ${
                                        isSelected
                                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                                      }`}
                                    >
                                      {renaming?.key === `local:${sess.id}` ? renameInput : (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setActiveProjectId(group.id);
                                          setActiveSessionId(sess.id);
                                          setNavSection('workspace');
                                        }}
                                        onDoubleClick={() => setRenaming({ key: `local:${sess.id}`, value: sess.title })}
                                        className="flex-1 min-w-0 text-left"
                                      >
                                        <div className="text-xs truncate">{sess.title}</div>
                                        <div className="text-[10px] font-mono text-[var(--text-muted)] truncate">
                                          {MODE_SHORT[sess.mode]} · {sess.model}
                                        </div>
                                      </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => setRenaming({ key: `local:${sess.id}`, value: sess.title })}
                                        aria-label={`Rename ${sess.title}`}
                                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                                      >
                                        <Pencil className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteSession(sess.id)}
                                        aria-label={`Delete ${sess.title}`}
                                        className="p-1 text-[var(--text-muted)] hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  );
                                })
                              : gwRows.map((gs) => (
                                  <div
                                    key={gs.id}
                                    className="group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors"
                                  >
                                    {renaming?.key === `gw:${gs.id}` ? renameInput : (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenGatewaySession(gs)}
                                      onDoubleClick={() => setRenaming({ key: `gw:${gs.id}`, value: gs.title || '' })}
                                      className="flex-1 min-w-0 text-left"
                                    >
                                      <div className={`text-xs truncate ${gs.title ? '' : 'font-mono'}`}>{gs.title || gs.session || gs.id}</div>
                                      <div className="text-[10px] font-mono text-[var(--text-muted)] truncate tabular-nums">
                                        {gs.message_count ?? gs.messages_count ?? 0} msgs{gs.team ? ` · ${gs.team}` : ''}
                                      </div>
                                    </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setRenaming({ key: `gw:${gs.id}`, value: gs.title || '' })}
                                      aria-label={`Rename ${gs.title || gs.session || gs.id}`}
                                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                                    >
                                      <Pencil className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteGatewaySession(gs.id)}
                                      aria-label={`Delete gateway session ${gs.session || gs.id}`}
                                      className="p-1 text-[var(--text-muted)] hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Sidebar Footer: Appearance Studio, Terminal Mode & Gateway Status */}
              <div className="p-2.5 border-t border-[var(--border-subtle)] space-y-1">
                <button
                  type="button"
                  onClick={() => setThemeModalOpen(true)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Palette className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Appearance</span>
                  </span>
                  <span className="text-[11px] font-mono text-[var(--text-muted)] truncate max-w-[110px]">
                    {activeTheme.name}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={(e) =>
                    handleUpdateAppearance(
                      {
                        interfaceMode:
                          appearance.interfaceMode === 'terminal' ? 'standard' : 'terminal',
                      },
                      { x: e.clientX, y: e.clientY },
                      true
                    )
                  }
                  title="Toggle Terminal Mode (Cmd+Shift+T)"
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Terminal className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Terminal Mode</span>
                  </span>
                  <span
                    className={`text-[11px] font-mono ${
                      appearance.interfaceMode === 'terminal'
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {appearance.interfaceMode === 'terminal' ? 'On' : 'Off'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setNavSection('gateway')}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <Server className="w-3.5 h-3.5 shrink-0" />
                    <span>Gateway</span>
                  </span>
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      health.status === 'ok' ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {health.status === 'ok' ? `v${health.version || '0.5'}` : 'Offline'}
                  </span>
                </button>
              </div>
            </motion.div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Clean 3-Zone Top Bar */}
        <header className="h-13 px-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-6 shrink-0">
          {/* Zone 1: Breadcrumb */}
          <div className="flex items-center gap-2.5 min-w-0">
            <AnimatePresence initial={false}>
              {!sidebarOpen && (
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
                    onClick={() => setSidebarOpen(true)}
                    title="Expand sidebar (Cmd+B)"
                    className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0"
                  >
                    <PanelLeftOpen className="w-4 h-4" />
                  </button>
                  <EayLogo
                    size={20}
                    terminal={appearance.interfaceMode === 'terminal'}
                  />
                </motion.div>
              )}
            </AnimatePresence>
            <div className="flex items-center gap-2 text-sm min-w-0">
              {activeProject && (
                <>
                  <span className="text-[var(--text-muted)] truncate max-w-[140px]">
                    {activeProject.name}
                  </span>
                  <span className="text-[var(--text-muted)]" aria-hidden="true">
                    /
                  </span>
                </>
              )}
              <span className="font-semibold text-[var(--text-primary)] truncate">
                {navSection === 'workspace'
                  ? activeSession.title
                  : navSection === 'agents'
                  ? 'Agents & Teams'
                  : navSection === 'activity'
                  ? 'Agent Tree & Activity'
                  : 'Gateway & Routing'}
              </span>
            </div>
          </div>

          {/* Zone 2: Contextual Mode Selector in Workspace with Sliding Pill */}
          {navSection === 'workspace' ? (
            <div className="hidden md:flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] shrink-0">
              {(['vibe', 'research', 'writing', 'general'] as WorkspaceMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    handleUpdateActiveSession((prev) => ({
                      ...prev,
                      mode: m,
                      reasoningEffort:
                        m === 'research' && prev.reasoningEffort === 'off'
                          ? 'high'
                          : prev.reasoningEffort,
                    }))
                  }
                  className={`relative px-3 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap shrink-0 ${
                    activeSession.mode === m
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {activeSession.mode === m && (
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

          {/* Zone 3: Simple Theme Dropdown, Command Palette & Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <ThemeSwitcherDropdown
              activeTheme={activeTheme}
              customThemes={customThemes}
              appearance={appearance}
              onSelectTheme={handleSelectThemeAnimated}
              onToggleTerminalMode={(origin) =>
                handleUpdateAppearance(
                  {
                    interfaceMode:
                      appearance.interfaceMode === 'terminal' ? 'standard' : 'terminal',
                  },
                  origin,
                  true
                )
              }
              onSelectTransitionPattern={(pattern) =>
                handleUpdateAppearance({ themeTransition: pattern })
              }
              onOpenAppearanceStudio={() => setThemeModalOpen(true)}
            />
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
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
              onClick={() => setShowFiles((v) => !v)}
              aria-pressed={showFiles}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap shrink-0 ${
                showFiles
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>
                Files
                {projectChangesCount > 0 ? ` · ${projectChangesCount}` : ''}
              </span>
            </button>
            {navSection === 'workspace' ? (
              <button
                type="button"
                onClick={() => setShowCanvas((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap shrink-0 ${
                  showCanvas
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {showCanvas ? (
                  <PanelRightClose className="w-3.5 h-3.5" />
                ) : (
                  <PanelRightOpen className="w-3.5 h-3.5" />
                )}
                <span>
                  Canvas
                  {activeSession.artifacts.length > 0
                    ? ` (${activeSession.artifacts.length})`
                    : ''}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setThemeModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Appearance</span>
              </button>
            )}
          </div>
        </header>

        <div className="flex-1 flex min-h-0">
        {/* Active View with Smooth Cross-Fade & Subtle Motion */}
        <AnimatePresence mode="wait">
          <motion.div
            key={navSection}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: viewDuration, ease: [0.16, 1, 0.3, 1] }}
            className="flex-1 flex flex-col min-h-0 overflow-hidden"
          >
            {navSection === 'workspace' && (
              <WorkspaceView
                session={activeSession}
                config={config}
                health={health}
                appearance={appearance}
                models={models}
                combos={combos}
                agents={agents}
                teams={teams}
                skills={skills}
                mcpServers={mcpServers}
                liveEvents={liveEvents}
                approvals={approvals}
                showCanvas={showCanvas}
                onToggleCanvas={setShowCanvas}
                onUpdateSession={handleUpdateActiveSession}
                onOpenGatewaySettings={() => setNavSection('gateway')}
                onRefreshApprovals={() => {
                  listApprovals(config)
                    .then(setApprovals)
                    .catch(() => {});
                }}
                pendingPrompt={pendingPrompt}
                onConsumePendingPrompt={handleConsumePendingPrompt}
              />
            )}

            {navSection === 'agents' && (
              <AgentsTeamsView
                config={config}
                isConnected={health.status === 'ok'}
                gatewayHealth={health}
                latencyHistory={latencyHistory}
                events={liveEvents}
                lastHeartbeatTs={lastHeartbeatTs}
                onPingGateway={() => handlePingGateway(config)}
                agents={agents}
                teams={teams}
                skills={skills}
                mcpServers={mcpServers}
                projects={projects}
                usageLogs={usageLogs}
                analytics={analytics}
                subagentTree={subagentTree}
                onRefresh={() => refreshGatewayData(config)}
                onLaunchAgentSession={(model, teamId) =>
                  handleNewSession(activeSession.mode, {
                    model,
                    teamId: teamId || null,
                    title: teamId ? `Team · ${model}` : model,
                  })
                }
              />
            )}

            {navSection === 'activity' && (
              <ActivityView
                config={config}
                isConnected={health.status === 'ok'}
                gatewayHealth={health}
                latencyHistory={latencyHistory}
                lastHeartbeatTs={lastHeartbeatTs}
                onPingGateway={() => handlePingGateway(config)}
                agents={agents}
                teams={teams}
                events={liveEvents}
                subagentTree={subagentTree}
                approvals={approvals}
                usageLogs={usageLogs}
                analytics={analytics}
                onRefresh={() => refreshGatewayData(config)}
                onLaunchChat={(model, teamId) =>
                  handleNewSession(activeSession.mode, {
                    model,
                    teamId: teamId || null,
                    title: teamId ? `Team · ${model}` : model,
                  })
                }
              />
            )}

            {navSection === 'gateway' && (
              <GatewayConsoleView
                config={config}
                health={health}
                routingSettings={routingSettings}
                combos={combos}
                providers={providers}
                accounts={accounts}
                accountUsage={accountUsage}
                mcpServers={mcpServers}
                projects={projects}
                virtualKeys={virtualKeys}
                usageLogs={usageLogs}
                stats={stats}
                analytics={analytics}
                onSaveConfig={handleSaveConfig}
                onTestConnection={() => refreshGatewayData(config)}
                onRefreshAll={() => refreshGatewayData(config)}
                onOpenProjectModal={(project) =>
                  setProjectModalState({ open: true, editing: project })
                }
              />
            )}
          </motion.div>
        </AnimatePresence>
        {showFiles && (
          <aside className="w-72 shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 flex flex-col min-h-0">
            <ProjectFilesTree
              key={activeProject?.id || 'local-explorer'}
              config={config}
              project={activeProject}
              liveEvents={liveEvents}
              onOpenInCanvas={handleOpenFileInCanvas}
              onSendToChat={handleSendFileToChat}
              onChangesCountChange={setProjectChangesCount}
              onOpenProjectModal={() => setProjectModalState({ open: true, editing: null })}
            />
          </aside>
        )}
        </div>
      </div>

      {/* Appearance & Theme Studio Modal */}
      <ThemeStudioModal
        isOpen={themeModalOpen}
        onClose={() => setThemeModalOpen(false)}
        activeTheme={activeTheme}
        customThemes={customThemes}
        appearance={appearance}
        onSelectTheme={handleSelectThemeAnimated}
        onUpdateAppearance={handleUpdateAppearance}
        onPreviewTransition={handlePreviewTransition}
        onSaveCustomTheme={handleSaveCustomTheme}
        onDeleteCustomTheme={handleDeleteCustomTheme}
      />

      {/* Gateway Project Modal */}
      <ProjectModal
        isOpen={projectModalState.open}
        editingProject={projectModalState.editing}
        onClose={() => setProjectModalState({ open: false, editing: null })}
        onSave={handleSaveProject}
        listDirs={(path) => listGatewayDirs(config, path)}
      />

      {/* Global Command Palette (Ctrl+K / Cmd+K) */}
      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        navSection={navSection}
        sidebarOpen={sidebarOpen}
        showCanvas={showCanvas}
        activeProjectId={activeProjectId}
        projects={projects}
        sessions={sessions}
        activeSession={activeSession}
        gatewaySessions={gatewaySessions}
        agents={agents}
        teams={teams}
        subagentTree={subagentTree}
        activeTheme={activeTheme}
        customThemes={customThemes}
        appearance={appearance}
        onSelectProject={handleSelectProject}
        onCreateProject={() => setProjectModalState({ open: true, editing: null })}
        onSelectSession={(sessionId) => {
          setActiveSessionId(sessionId);
          setNavSection('workspace');
        }}
        onOpenGatewaySession={handleOpenGatewaySession}
        onNewSession={handleNewSession}
        onNavigate={setNavSection}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onToggleCanvas={() => setShowCanvas((v) => !v)}
        onOpenThemeStudio={() => setThemeModalOpen(true)}
        onSelectTheme={handleSelectThemeAnimated}
        onUpdateAppearance={handleUpdateAppearance}
        onUpdateActiveSession={handleUpdateActiveSession}
        onRefreshGateway={() => refreshGatewayData(config)}
      />
    </div>
  );
}
