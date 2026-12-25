# Architecture

## Stack

React 19 · TypeScript · Vite · Tailwind v4 · React Router (HashRouter) · TanStack Query ·
motion · Vitest + Testing Library (jsdom).

## Layout

All three source layers (`components/`, `hooks/`, `lib/`) are grouped by domain with **0 loose files** at their roots.
A domain folder past ~20 files is grouped into one level of feature subfolders (see [AGENTS.md](../AGENTS.md)):

```
src/
├── main.tsx                   providers: QueryClient → GatewayProvider → HashRouter → App
├── App.tsx                    app shell: layout state, URL ↔ section, routes, modals
├── hooks/
│   ├── gateway/               useGatewayConnection (<GatewayProvider> + useGateway), gatewayQueries (TanStack hooks)
│   ├── workspace/             useWorkspaceSessions, useChatStream, useApprovalWatcher
│   ├── files/                 useProjectWorkspaceFiles, useProjectFsOps, useProjectGitOps, workspaceFileHelpers
│   ├── theme/                 useThemeState (themes, appearance prefs, animated transitions)
│   └── ui/                    useResizablePanel
├── components/
│   ├── layout/                AppTopBar, AppRoutes, AppOverlays, ProjectModal, FloatingApprovalToast,
│   │   │                      buildGlobalContextMenu, mode constants
│   │   ├── sidebar/           AppSidebar, AppMainSidebar, SidebarMiniRail, SidebarProjectGroup, ProviderQuotaFooterBar
│   │   └── search/            CommandPalette (+ buildCommandItems), GlobalSearchModal, QuickOpenFileModal
│   ├── workspace/             WorkspaceView (+ CanvasDock, FocusedFile, TerminalStrip…), WorkspaceSplitContainer,
│   │   │                      WorkspaceTabBar, PaneTabBar, MediaStudioModal
│   │   ├── chat/              ChatSessionPane (+ pieces), MessageList, MessageRow, ChatBranchExportControls, RequestInspectorModal
│   │   ├── composer/          Composer (+ skills/model/context/powerups/tools sub-panels)
│   │   ├── canvas/            CanvasPanel (+ TabBar, EditorBody, FileToolbar, LiveUrlView…)
│   │   ├── activityHistory/   SessionActivityHistoryPanel (+ pieces), SessionScrubberBar, LiveRunActivityPanel
│   │   ├── stickmanWhip/      StickmanWhipStage (+ pieces), WhipSettingsPopover
│   │   ├── snapshots/         SnapshotControls, SnapshotStatusBanner, SnapshotUtilityAndRail
│   │   └── terminal/          IntegratedTerminalDrawer, CommandOutputDrawer
│   ├── projects/              ProjectDetailView + tabs; cortex/ holds ProjectCortexView, CortexFilesGraph and their pieces
│   ├── tasks/                 ProjectTasksView, Kanban/List views; detailDrawer/ and dependencyGraph/ subfolders
│   ├── agentTree/             ActivityView, AgentTreeCanvas (+ NodeCard, EdgeLayer, Toolbar, StatsBar), NodeInspector
│   ├── agents/                AgentsTeamsView, AgentCard, AgentPackModal, TeamsTabPanel, TemplatesGallery
│   │   ├── profile/           AgentProfileForm (+ guardrails/MCP/skills sections), AgentToolPolicyEditor
│   │   ├── personality/       AgentPersonalityLibrary (+ presets, toggles)
│   │   └── skills/            SkillsView, SkillsPanel, SkillsMarketplaceBrowser, SkillRightDrawer, InstalledSkillsList
│   ├── files/                 FileEditorView (+ FileCodeViewer, FileEditorToolbar), FilePreviewDock, FileRichPreview,
│   │   │                      DiffViewer, CSV/Image/MarkdownPreview
│   │   └── explorer/          ProjectFilesTree, ExplorerTreeList, ExplorerChangesTab, ExplorerSearchTab, ExplorerContextMenu
│   ├── gateway/               GatewayConsoleView, ConnectionPanel, GatewayAgentStats, ProjectsPanel, VirtualKeysPanel
│   │   ├── usage/             UsagePanel (+ chart, breakdowns, app filter, account quotas, request log)
│   │   ├── providers/         ProvidersPanel, Api/OAuth sections, ManageProviderModal, ProviderAuthModals
│   │   └── mcp/               McpView, McpPanel, McpCatalogSection (+ pieces)
│   ├── theme/                 ThemeStudioModal (+ Presets/Appearance/CustomBuilder tabs), ThemeSwitcherDropdown
│   └── ui/                    CustomSelect, ContextMenuProvider, MarkdownRenderer, ResizeHandle, Shimmer, EayLogo
├── lib/                       framework-free logic, unit-tested
│   ├── gateway/               the ONLY code that calls fetch(): index.ts (barrel), http (gwFetch, headers),
│   │                          chat (SSE), health, projects, providers, agents, mcp, keys, routing, activity,
│   │                          usage, media, sessions, providerCatalog; format/ holds UI formatting helpers
│   ├── agentTree/             buildLiveTree, layout (tidy layout + edges), signals (latency, trace rows)
│   ├── agents/                agentBundle, agentTeamTemplates, approvalTimer
│   ├── files/                 codeHighlighter, csvParser, diffEngine, fileEvents, fileIcons, filePreviewTypes
│   ├── theme/                 themeEngine, themePresets (BUILTIN_THEMES), themeTransition
│   ├── tasks/                 dagLayout, task graph constants
│   └── workspace/             workspaceStore, sessionExport, sessionSync, promptLibrary, battleLink, workspaceRunLineage…
│       ├── layout/            workspaceLayout, workspaceViewLayout, workspaceDnd
│       ├── search/            commandSearch, globalSearch
│       ├── text/              ansiParser, markdownEntities, sanitizeAssistantOutput
│       ├── whip/              smartWhip, whipTargets, stickman motion/renderers
│       └── activityHistory/   sessionActivityHistory (+ panel options)
├── styles/                    CSS partials imported in order by index.css
├── test/                      render.tsx (renderWithGateway, mockGateway) · fixtures/gateway.json
└── types/                     gateway.ts (API + workspace types), theme.ts (theme types & defaults)
```

## Routes

| URL | View |
|---|---|
| `#/workspace/:sessionId` | Chat. A missing or unknown id redirects to the session shown |
| `#/agents` | Agents, teams, skills |
| `#/activity` | Agent tree, events, approvals |
| `#/gateway/:tab` | `connection` · `providers` · `keys` · `mcp` · `projects` |
| anything else | redirects to `/` → current session |

HashRouter is used because the workspace is a static bundle with no server fallback to
`index.html`. Switching to `BrowserRouter` (in `main.tsx`) requires the host to rewrite unknown
paths. Put state in the URL when a user would expect refresh, back or a shared link to keep it
(section, session, tab); keep transient UI state (open menus, drafts) in components.

## Data flow

```
                       ┌── useGateway() ── config, health, liveEvents, refresh()
lib/gateway (index) ◀──┤
   (fetch / SSE)       └── gatewayQueries.ts ── useAgents(), useProviders(), … (TanStack cache)
                                   ▲
                       any component calls the hook it needs; no prop drilling
```

- **Server data is TanStack Query.** Each resource has one hook in `hooks/gateway/gatewayQueries.ts`. Keys come
  from `gwKey(config, resource)` = `['gw', baseUrl, adminToken, virtualKey, resource]`, so
  switching gateways never shows stale data from another one, and `['gw']` invalidates
  everything. Queries run only while the gateway is online (`enabled: isConnected`).
- **Connection state is context** (`GatewayProvider`): it isn't request/response shaped. The
  heartbeat polls `/gateway/health` every 6 s online / 12 s offline (paused in hidden tabs). The SSE
  feed from `/gateway/events` invalidates `approvals` / `subagentTree` when matching phases arrive.
- **After a write**, call `refresh()` from `useGateway()` (everything) or
  `queryClient.invalidateQueries({ queryKey: gwKey(config, 'x') })` (one list).
- **Local chats** live in `hooks/workspace/useWorkspaceSessions.ts`; edit the active one only through
  `updateActiveSession(prev => next)`. Streaming goes through `hooks/workspace/useChatStream.ts`.

## Conventions for new code

1. **Network goes through `lib/gateway/<resource>.ts`** (use `gwFetch` from `http.ts`), imported via
   `lib/gateway`. Never `fetch` from a component. Types live in `types/gateway.ts`.
2. **Shared server data = a hook in `hooks/gateway/gatewayQueries.ts`.** Components read what they need; don't
   pass lists down as props.
3. **UI-only state stays in the component that renders it** (filters, rename inputs, collapsed groups).
4. **Logic without JSX goes in `hooks/<domain>/` (stateful) or `lib/<domain>/` (pure).** Pure code gets a `*.test.ts`
   next to it; components get a `*.test.tsx` (see Testing).
5. **Styling uses theme CSS variables** (`var(--bg-surface)`, `var(--text-primary)`,
   `var(--accent)`, `var(--radius-sm)`…). No hard-coded colors except existing status colors.
6. **Motion respects `appearance.motionPreset`** (`reduced` must be near-instant).
7. **Accessibility:** icon-only buttons get `aria-label`; controls are real `<button>`/`<input>`.
8. **File size & code splitting:** aim under 500 lines, hard limit 600 (enforced by `npm run lint`, see
   [AGENTS.md](../AGENTS.md)), and lazy-load secondary views, heavy modals, and rich previews.
9. **Persistence keys are versioned** (`…_v1`). Shape change → bump the key and migrate
   (see `loadAppearance` in `lib/theme/themeEngine.ts`).
10. **`noUnusedLocals` is on.** Remove imports and variables you stop using.

## Testing

```sh
npm test        # vitest run: pure tests on node, component tests on jsdom
```

- Pure `lib/` code: plain Vitest, no DOM.
- Components: start the file with `// @vitest-environment jsdom`, render with
  `renderWithGateway(ui, { route })` from `src/test/render.tsx` (fresh query cache, online gateway
  context, memory router) and stub the network with `mockGateway({ 'GET /gateway/mcp': { body } })`.
  Unmocked routes return 404, so unexpected calls fail loudly. The returned array logs every call.
- Query by role and label (`getByRole('button', { name: 'Send message' })`). If you can't, the
  control is probably missing an accessible name: fix the component, not the test.
- `src/test/fixtures/gateway.json` holds responses recorded from a real, empty gateway. Re-record it
  when the API changes shape instead of hand-writing payloads.

## Checks

```sh
npm run lint    # tsc --noEmit + file-size check (scripts/check-file-size.mjs)
npm test        # vitest run
npm run build
```

## Refactor status

All major monoliths (> 1,000 lines) have been decomposed and all source layers (`components/`, `hooks/`, `lib/`) are grouped by domain:

| From | Into |
|---|---|
| `App.tsx` | shell + `useApprovalWatcher`, `FloatingApprovalToast`, `buildGlobalContextMenu`, `AppSidebar`, `AppTopBar` |
| `GatewayConsoleView` (2,000) | thin shell + `ConnectionPanel`, `ProvidersPanel` (+ sections/modals), `ManageProviderModal`, `McpPanel`, `VirtualKeysPanel`, `ProjectsPanel`, `UsagePanel` |
| `WorkspaceView` (1,770) | shell + `MessageList`, `Composer` (+ skills/model/context/powerups), `WorkspaceTabBar`, `WorkspaceBannersAndUtilityBar`, `useChatStream`, lazy modals/drawers |
| `AgentTreeCanvas` (2,500) | `AgentTreeCanvas` + `AgentTreeNodeCard`, `AgentTreeEdgeLayer`, `AgentTreeToolbar`, `AgentTreeStatsBar`, `NodeInspector`, `lib/agentTree/*` |
| `ProjectFilesTree` / `FileEditorView` | `ExplorerTreeList`, `ExplorerChangesTab`, `ExplorerSearchTab`, `ExplorerModals`, `ExplorerGitHistoryModal`, `FileCodeViewer`, `FileEditorToolbar`, `FilePreviewDock`, `lib/files/*` |
| `AgentsTeamsView` / `SkillsPanel` | `AgentCard`, `AgentProfileForm`, `TeamsTabPanel`, `TemplatesGallery`, `SkillsMarketplaceBrowser`, `SkillCard`, `SkillCreateModal` |
| `ThemeStudioModal` / `types/theme.ts` | `ThemePresetsTab`, `ThemeAppearanceTab`, `ThemeCustomBuilderTab`, `lib/theme/themePresets.ts` |
| `CommandPalette` | `CommandPalette` + `buildCommandItems`, `lib/workspace/search/commandSearch.ts` |
| Phase 1 (Dec 2026): 17 files > 1,000 lines | every one split to ≤ 600 lines (see `git log --grep "refactor("`); domain folders over ~20 files grouped into feature subfolders |
| Phase 2 (Dec 2026): 50 files of 601–1,000 lines | all split; `scripts/file-size-baseline.json` is empty, so every source file is ≤ 600 lines |
| `gatewayClient.ts` (1,310) | `lib/gateway/` (14 resource modules + barrel `index.ts`) |
