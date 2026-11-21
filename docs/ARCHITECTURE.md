# Architecture

## Stack

React 19 · TypeScript · Vite · Tailwind v4 · React Router (HashRouter) · TanStack Query ·
motion · Vitest + Testing Library (jsdom).

## Layout

```
src/
├── main.tsx                   providers: QueryClient → GatewayProvider → HashRouter → App
├── App.tsx                    app shell: layout state, URL ↔ section, routes, modals
├── hooks/
│   ├── useGatewayConnection.tsx  <GatewayProvider> + useGateway(): config, health heartbeat,
│   │                              latency history, live SSE feed, refresh()
│   ├── gatewayQueries.ts      one TanStack query hook per gateway resource (useAgents, useProviders, …)
│   ├── useWorkspaceSessions.ts   local chats (localStorage) + import of gateway sessions
│   ├── useChatStream.ts       send one turn, stream tokens into the session, stop
│   └── useThemeState.ts       themes, appearance prefs, animated transitions
├── components/
│   ├── layout/                AppSidebar, AppTopBar, mode constants
│   ├── gateway/               Gateway tabs: ConnectionPanel, ProvidersPanel (+ ManageProviderModal), McpPanel
│   ├── workspace/             chat pieces: MessageList, Composer
│   ├── *View.tsx              one per route (Workspace, AgentsTeams, Activity, GatewayConsole)
│   ├── NodeInspector.tsx      agent-tree side drawer;  FilePreviewDock.tsx  file peek under the tree
│   └── …                      panels, modals, canvas, renderers
├── lib/                       framework-free code, unit-tested
│   ├── gatewayClient.ts       barrel: re-exports lib/gateway/* (import from here)
│   ├── gateway/               the ONLY code that calls fetch(): http (gwFetch, headers), chat (SSE),
│   │                          health, projects, providers, agents, mcp, keys, routing, activity, usage, media, sessions
│   ├── agentTree/             layout.ts (tree model, tidy layout, edges) · signals.ts (latency, trace rows)
│   ├── commandSearch.ts       palette ranking + recent commands
│   ├── fileEvents.ts          activity events → project file changes
│   ├── diffEngine.ts, workspaceStore.ts, themeEngine.ts, themeTransition.ts, …
│   └── *.test.ts              Vitest
├── test/                      render.tsx (renderWithGateway, mockGateway) · fixtures/gateway.json
└── types/                     gateway.ts (API + workspace types), theme.ts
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
gatewayClient.ts ◀─────┤
   (fetch / SSE)       └── gatewayQueries.ts ── useAgents(), useProviders(), … (TanStack cache)
                                   ▲
                       any component calls the hook it needs; no prop drilling
```

- **Server data is TanStack Query.** Each resource has one hook in `gatewayQueries.ts`. Keys come
  from `gwKey(config, resource)` = `['gw', baseUrl, adminToken, virtualKey, resource]`, so
  switching gateways never shows stale data from another one, and `['gw']` invalidates
  everything. Queries run only while the gateway is online (`enabled: isConnected`).
- **Connection state is context** (`GatewayProvider`): it isn't request/response shaped. The
  heartbeat polls `/gateway/health` every 6 s online / 12 s offline (paused in hidden tabs). The SSE
  feed from `/gateway/events` invalidates `approvals` / `subagentTree` when matching phases arrive.
- **After a write**, call `refresh()` from `useGateway()` (everything) or
  `queryClient.invalidateQueries({ queryKey: gwKey(config, 'x') })` (one list).
- **Local chats** live in `useWorkspaceSessions`; edit the active one only through
  `updateActiveSession(prev => next)`. Streaming goes through `useChatStream`.

## Conventions for new code

1. **Network goes through `lib/gateway/<resource>.ts`** (use `gwFetch` from `http.ts`), imported via
   `lib/gatewayClient`. Never `fetch` from a component. Types live in `types/gateway.ts`.
2. **Shared server data = a hook in `gatewayQueries.ts`.** Components read what they need; don't
   pass lists down as props.
3. **UI-only state stays in the component that renders it** (filters, rename inputs, collapsed groups).
4. **Logic without JSX goes in `hooks/` (stateful) or `lib/` (pure).** Pure code gets a `*.test.ts`
   next to it; components get a `*.test.tsx` (see Testing).
5. **Styling uses theme CSS variables** (`var(--bg-surface)`, `var(--text-primary)`,
   `var(--accent)`, `var(--radius-sm)`…). No hard-coded colors except existing status colors.
6. **Motion respects `appearance.motionPreset`** (`reduced` must be near-instant).
7. **Accessibility:** icon-only buttons get `aria-label`; controls are real `<button>`/`<input>`.
8. **File size:** aim for under ~400 lines. Split a large view by tab/section into
   `components/<view>/` (see `components/gateway/McpPanel.tsx`).
9. **Persistence keys are versioned** (`…_v1`). Shape change → bump the key and migrate
   (see `loadAppearance` in `themeEngine.ts`).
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
npm run lint    # tsc --noEmit
npm test        # vitest run
npm run build
```

## Refactor status

Done: router, TanStack Query (views read their own data), `useChatStream`, client split by
resource, and these splits, each covered by tests:

| From | Into |
|---|---|
| `App.tsx` | hooks + `AppSidebar` / `AppTopBar` |
| `GatewayConsoleView` (2,000) | 133-line shell + `ConnectionPanel`, `ProvidersPanel`, `ManageProviderModal`, `McpPanel` |
| `WorkspaceView` (1,770) | 620 + `MessageList`, `Composer`, `useChatStream` |
| `AgentTreeCanvas` (2,500) | 1,610 + `NodeInspector`, `lib/agentTree/{layout,signals}` |
| `ProjectFilesTree` | + `FilePreviewDock`, `lib/fileEvents` |
| `CommandPalette` | + `lib/commandSearch` |
| `gatewayClient.ts` (1,310) | 13 files in `lib/gateway/` |

Still over the size target: `AgentTreeCanvas` (canvas JSX + pan/zoom), `ProjectFilesTree` (tree +
changes list), `FileEditorModal`, `ThemeStudioModal`, `CommandPalette` (the 600-line command list),
`ProvidersPanel` (connect + OAuth modals). Split them the same way: tests first, then one piece at a time.
