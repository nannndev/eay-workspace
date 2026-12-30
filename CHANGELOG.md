# Changelog

All notable changes to **EAY Workspace** (`eay-workspace`) are documented in this file.

## [Unreleased]

### Added
- **Clean up your Telegram account** under Gateway → Telegram Chats: sign in with your phone number, then search and filter your chats, leave groups and channels, delete private chats and sort chats into folders. You confirm a list of names before anything is removed, and can stop halfway. Agents can do the same when you ask them, with your approval for every change. Shown when eay-core supports it (the version after 0.23.0).
- **Telegram**: connect your own bot in Gateway & Routing → Telegram Bot. Chat with an agent, approve or deny its actions, and approve finished tickets or ask for changes from your phone. One Telegram account is linked with a one-time link; everyone else is ignored. The tab appears with a core that has the `telegram` capability.

## [0.13.0] - 2026-12-30

### Added
- **Tasks follow GitHub on their own**: while a board is open, it checks the issues of repositories you synced before every 10 minutes. New issues come in and closed ones move to Done. It only reads from GitHub; creating and closing issues there stays behind the Sync button. Needs eay-core 0.23.0 or newer.
- **Assign several tickets at once**: select tickets in the list view and pick an agent or team.
- **Blocked accounts say why**: Subscriptions and API providers show the provider's message when it refuses an account, for example because it has no credits left. Needs eay-core 0.23.0 or newer.

### Changed
- "Running" on the Tasks page counts only tickets with an agent at work. Tickets that are just in progress no longer count.
- Actions on the Tasks page says how many ready tickets Auto-run skips because they have no agent.

### Fixed
- **A failed or stopped ticket could not be run again**: the Run button was missing until you moved the ticket to another column. It now says "Run again".
- **The board stopped updating after the first change**: tickets kept showing "Stop" after their run had ended, until you refreshed. Tasks and Project Cortex now follow every change.

## [0.12.0] - 2026-12-25

### Added
- **Usage ranges**: usage can cover 60 days or all history, next to 7, 14 and 30 days. Past 92 days a point covers a week.
- **Chart per metric**: click Total tokens, Input tokens, Output tokens, Requests or Est. cost to chart it. It is a line now, and pointing at a day shows all its numbers. The left and right arrow keys work too.

### Changed
- **Usage and Projects are separate tabs** in Gateway & Routing. Usage is at `/gateway/usage`; `/gateway/projects` now shows only the projects.
- Active Keys is no longer on the usage page. Keys are on the Virtual Keys tab.

### Fixed
- **Usage cards ignored the filters**: they always showed all-time totals above a 7-day chart. They now follow the range and the app.
- **Days without traffic were missing from the chart**, so the days on either side of a gap looked adjacent. They now show as empty days.
- **Large numbers**: billions show as `16.52B` instead of thousands of K, and the request log shows the date next to the time.

## [0.11.0] - 2026-12-24

### Added
- **eay-core updates**: the desktop app says when a newer eay-core is available, once per version, and Gateway & Routing has a button to install it. For a Homebrew install it shows the command. Until now the app only spoke up when the core was too old to work.

### Fixed
- **An older eay-core in WSL or Docker**: "Switch to the newer eay-core" told you to quit the app that started it, although there was none on Windows. The message now says to stop it in Docker or WSL. If WSL keeps the port afterwards, the app explains that WSL needs a restart instead of only showing an exit code.

## [0.10.0] - 2026-12-24

### Added
- **Skill tools for agents**: when an agent creates, updates, or installs a skill with the new `eay_skills` tools of eay-core, the Skills page refreshes by itself. The assistant shows clean names for these tools, and the MCP page lists them.
- **Approval details**: the floating approval prompt and the banner above the chat show the tool's arguments, so you can see what you approve. Every approval card shows them as readable text instead of JSON, with real line breaks and long lines wrapped.
- **Usage per app**: Projects & Usage lists the requests, tokens and cost of each app that uses the gateway. Pick one to filter the charts and the request log. Needs eay-core 0.20.0; older cores show the page as before.
- Requests name the app (`x-eay-app: eay-workspace`).

### Changed
- **One shared eay-core**: the desktop app no longer ships its own eay-core. It connects to the one on this computer, which other EAY apps use too, and starts it when it is stopped. The core keeps running after the app closes and exits after 30 minutes without use. Data stays in `~/.eay-gateway` (`%APPDATA%\eay-gateway` on Windows), so accounts and chats from 0.9 are kept. After the update the app may ask once to install eay-core.
- **Install screen**: without eay-core, one button downloads it, checks its checksum and signature, and starts it. Starting at login is a separate choice and off by default. Nothing is installed without a click.
- **Older cores are not replaced silently**: the app asks before it updates eay-core or stops one that another app may be using. "Restart Local Gateway" and turning off start at login ask first too.

### Fixed
- **Chat sends the admin token** when one is set in the gateway settings. eay-core 0.20.0 requires it for projects, MCP servers and the assistant on such gateways.
- **App re-rendered without stopping during a tool run**: while a chat run had tool events or waited for approval, every render started another one. This used CPU and held back saving the chat until the run ended.
- **Wrong version in the browser**: outside the desktop app, the workspace called itself v0.3.0 and always offered an update. The version now comes from `package.json`.

### Removed
- **Fallback ports 20130 to 20139** and the separate data in `~/.eay-gateway-workspace`. If that folder exists, the app says so and leaves it alone.

## [0.9.2] - 2026-12-22

### Added
- **Live answers while tools run**: with eay-core 0.19.0, text appears as the model writes it, also between tool calls, instead of all at once at the end.

### Fixed
- **Interrupted answers show the error**: when a request fails after part of the answer arrived, the chat keeps the text and shows the reason. Previously the answer just stopped.

### Changed
- **MIN_CORE_VERSION 0.19.0**: the desktop sidecar replaces older cores (was 0.17.1). On first start, eay-core moves saved sessions to a new table that older cores cannot read.
- **File-size standard**: every source file under `src/` is 600 lines or fewer (target 500). `npm run lint` and the new CI workflow fail a file that grows past the limit. 68 files over 600 lines were split without behavior changes (#67, #68, #69). Rules are in `AGENTS.md`.
- **Layer direction**: `hooks/` and `lib/` no longer import runtime code from `components/`, and `npm run lint` checks it. The toast API moved to `hooks/ui/useToast` and agent metrics moved to `lib/agents/agentMetrics`. The old import paths still re-export both.
- **Feature subfolders**: domain folders with more than about 20 files are grouped into subfolders (`workspace/chat`, `workspace/composer`, `agents/skills`, `gateway/mcp`, and others).
- **Tests**: 461 → 579. The suite is stable under full parallel load (longer async timeouts, plus a fixed `requestAnimationFrame` race in the theme tests).

## [0.9.1] - 2026-12-17

### Added
- **Compare in eay battle**: prompt actions open the local arena with the prompt, model, skills, and gateway URL.

### Fixed
- **Long model names**: selectors and model labels wrap the full id instead of clipping it. Hover still shows the same name.
- **Ask for Final Summary** sends immediately, includes the end of the reasoning trace and the tools already called, and forces Think off for that turn.
- **Empty-answer failover** shows “Trying next model…” while the router moves on, and the finished empty banner says the next model was already tried when a failover event is present.

### Changed
- **One drag stack**: file, session, and editor-tab drags use the browser drag events. Pane splits stay on `@dnd-kit`. `react-dnd` is removed.
- **Large-file editor**: files over 300 lines paint a window of rows instead of mounting every line, so the edit gate only remains for a huge file made of a few very long lines.

## [0.9.0] - 2026-12-13

### Changed
- **MIN_CORE_VERSION 0.17.1**: desktop sidecar replaces older cores below 0.17.1 (was 0.15.1).
- **Gateway capabilities**: `/gateway/health` `capabilities` are parsed and shown; connected cores without them get a single upgrade banner instead of silent half-IDE soft-fails. Files, terminal, Cortex, and tasks use one shared unavailable state when a capability is explicitly false.
- **Large-file edit gate**: files over ~400 KB skip live syntax highlight and require “Edit anyway” before typing.
- **Segmented SSE live rings**: live events keep up to 100 per run (300 global) so agent/Cortex floods don’t wipe other panels.
- **Explorer rows**: `content-visibility: auto` for large expanded trees.
- **eay-battle deep links removed** from product UI until battle ships (URL helpers kept).

## [0.8.4] - 2026-12-12

### Fixed
- **Windows: Open Folder as Project**: browsing folders no longer fails with "os error 123" (bundles eay-core v0.17.1).

## [0.8.3] - 2026-12-10

### Added
- **Research scoping card**: broad prompts in Research mode first show a short card of clarifying questions, tailored to the topic and language, before the full research run starts.
- **Generative answer cards**: structured blocks in assistant replies render as native comparison-matrix, metric/benchmark chart and timeline/roadmap cards.
- **Smart Markdown entities**: workspace file paths (with optional `:line:col`) and shell commands in replies are detected and made actionable.
- **Mode guidance**: chat requests now include a short system message for the session's mode, unless the conversation already has one.

### Changed
- **Long chats stay fast**: the message list is virtualized (only messages near the viewport stay mounted, and the streaming message stays live). Message rendering is split into `MessageRow`.
- **Provider quotas in the sidebar**: the quota bar moved into a compact popover in the sidebar footer, with a manual refresh button. The sidebar header and top bar toggles were tidied, and the command palette gained global search.
- **File previews**: richer HTML/Markdown previews (links can open in the canvas, and HTML runtime errors are reported), and modals render through portals so they are no longer clipped.

## [0.8.2] - 2026-12-08

### Fixed
- **Split-pane chat padding**: chat column no longer overflows narrow split panes (`min-w-0` + `overflow-x-hidden`), so the side padding stays visible; long reasoning text now wraps.

### Added
- **Send to all panes**: composer toggle that mirrors a prompt to every chat visible in other split panes (busy panes are skipped, not interrupted).
- **Drag file into chat**: drop a file from the explorer onto the composer to attach it as context.
- **Prompt navigation**: ↑/↓ buttons (and `Alt+↑/↓`) to jump between your prompts in long sessions.
- Full model name tooltip on truncated response headers.

### Changed
- Reasoning trace auto-collapses once the answer starts streaming.
- Split panes use a compact one-line skills strip and starter chips instead of large cards.

## [0.6.7] - 2026-12-07

### Fixed
- **Zero-Touch Windows Sidecar Upgrade (`eay-core.exe` File Lock)**: added NSIS `NSIS_HOOK_PREINSTALL` and `NSIS_HOOK_PREUNINSTALL` hooks (`src-tauri/nsis/hooks.nsh`) plus a `stop_local_core` command invoked automatically before in-app `downloadAndInstall()`, so Windows cleanly unlocks and replaces `eay-core.exe` with the latest bundled version (`v0.15.1`) without any manual `taskkill` steps.

## [0.6.6] - 2026-12-07

### Fixed
- **Sidecar Version Detection (`/gateway/health`)**: fixed `probe_core_port` in `src-tauri/src/lib.rs` to recognize `eay-core`'s actual health payload (`status == "ok"` + `version` field), ensuring older running `eay-core` instances are detected and replaced in-place with the bundled `v0.15.1` sidecar.
- **Reliable In-App Updater Manifest (`latest.json`)**: added 5-attempt retry around `gh release download` in `release-desktop.yml` and ensured `publish-updater-manifest` always publishes `latest.json` for completed platforms so in-app **Install & Restart** stays active even if one platform hits a transient GitHub API error.

## [0.6.5] - 2026-12-07

### Fixed
- **Windows Post-Update Offline / `eay-core exited (code: 3)` (`gateway.lock`)**: fixed `src-tauri/src/lib.rs` to probe port `20129` with `Origin: http://tauri.localhost` on Windows and longer timeouts (`500ms`/`1500ms`), stop lingering `eay-core.exe` processes cleanly without flashing a PowerShell window (with `netstat`/`taskkill` fallback), always isolate `--data-dir` when falling back to ports `20130..=20139`, and upgrade older sidecars in-place (`MIN_CORE_VERSION = 0.15.1`).

## [0.6.4] - 2026-12-07

### Changed
- **Top-Center Desktop Update Banner**: moved `DesktopUpdateBanner` from the bottom-right corner to a high-visibility top-center floating pill (`z-[60]`) with slide-down animation, accent border/glow, pulsing indicator, version badge, and inline progress bar.
- **Response-Header Stickman Whip**: moved `StickmanWhipStage` out of the composer completely and anchored it inline next to the streaming assistant response's agent/model header (`facing={-1}`), whipping the active `[agent/model]` badge directly with recoil & rim flash while scrolling naturally with the message list.
- Bundled `eay-core` sidecar updated to `v0.15.1` (OpenCode device OAuth flow, Gemini CLI env fallback, and per-turn token efficiency optimizations).

## [0.6.3] - 2026-12-06

### Changed
- **Composer-Scoped Stickman Whip**: hid the standalone `auto · Streaming...` engine bar above the composer (rendering only the stickman itself while keeping the mini preview in Whip Settings) and scoped roaming whip targets strictly to the composer toolbar buttons (`model-picker`, `Deep`/`Web`, `Cortex`, `Context`, `Attach`, `@`, `Tools`, `Queue`, `Stop`) without shaking or crossing over the message text box.
- **OpenCode OAuth Device Flow**: updated `opencode` (`oc`) provider catalog metadata to `device` flow to match `eay-core v0.15.1`.

### Fixed
- **Gateway OAuth Error Messages & Inline Gemini CLI Setup**: fixed `gwFetch` to surface string `error` and `message` fields returned by `eay-gateway` instead of falling back to a generic `HTTP 400`, and added an inline **Google OAuth Client ID & Secret** setup form directly inside the *Sign in to Gemini CLI (Google)* modal.

## [0.6.2] - 2026-12-06

### Added
- **Roaming Interactive Stickman Whip**: the stickman now walks around the active workspace pane with a procedural two-leg stride, targeting declarative `[data-whip-target]` UI elements (engine bar, skill pills, Web/Cortex/Attach/Mention/Stop buttons, and live activity panel) and triggering GPU-composited physical recoil + accent rim flash on impact.

### Fixed
- **Broken SVG Graph Nodes on Glass Themes**: disabled `backdrop-filter` inside `svg foreignObject` to avoid the WebKit/WKWebView compositing bug that piled Task Dependency Graph (Wave DAG) and Agent Tree nodes at `(0, 0)` on glass themes.

## [0.6.1] - 2026-12-06

### Fixed
- **Sidecar `gateway.lock` Conflict on Port `20129`**: when port `20129` is occupied by an older or CORS-restricted `eay-gateway` / `eay-core` (e.g. OpenNotchi's `0.10.0` holding `~/.eay-gateway/gateway.lock`), `eay-workspace` now gracefully replaces it in-place with the bundled `eay-core v0.15.0` on port `20129` (sharing `~/.eay-gateway` and keeping both apps online), and isolates `--data-dir` if a fallback port is ever needed.

### Changed
- Bundled `eay-core` sidecar updated to `v0.15.0`.

## [0.6.0] - 2026-12-06

### Added
- **Per-Project GitHub Workbench**: upgraded `ProjectGitHubTab` with multi-repo switcher, Overview / PRs / Issues / Branches / Actions tabs, Open / Merged / Closed / Draft / Label / Protected / CI status filtering and search, copyable branch commit SHAs, and an in-app slide-over **PR & Issue Detail Drawer** with Markdown description, comment threads, inline commenting, and expandable syntax-colored PR file diffs.
- **OpenCode OAuth & CLI Import**: added `OpenCode (OAuth / CLI)` (`opencode` / `oc`) to Subscription Providers with browser OAuth sign-in and one-click CLI import.
- **Workspace Assistant Agents & Teams Sync**: handles `reload_data` UI actions for `agents` and `teams` and adds a *"Design & create an agent team"* explore prompt.
- **Desktop Sidecar Auto-Fallback Port**: probes `/gateway/health` (CORS origin + minimum `eay-core >= 0.14.0`) on port `20129` and automatically starts the bundled `eay-core` on a free fallback port (`20130..=20139`) with auto-connect in `useGatewayConnection` so EAY Workspace coexists cleanly with older local gateways (e.g. OpenNotchi running `eay-core 0.10.0`).
- **Stickman Whip UI & Effects**: interactive stickman whip reactions in chat sessions.

### Changed
- Bundled `eay-core` sidecar target updated to `v0.15.0`.

### Fixed
- **Instant Chat Send & New Session Transition**: committed user messages, assistant placeholders, titles, and active streaming state synchronously in `useChatStream` before awaiting `createProjectCheckpoint`, eliminating send lag on both new and existing project sessions.
- **Task `Run` Button on `in_progress` Tickets**: hid `Run` / `Run Now` actions across Task Detail Drawer, List View, and Kanban menus when a task is already `in_progress` (e.g. tagged from a chat session) and surfaced **Open Chat** in the drawer header.
- **File Explorer Opening Diff Mode**: clicking a modified file in the File Explorer or Search (`preferDiff: false`) now opens normal Code / Preview view instead of staying stuck in Diff mode; Diff view remains dedicated to the Changes tab.

## [0.5.2] - 2026-12-05

### Added
- **Desktop Sidecar Auto-Recovery & Manual Control**: added `ensure_local_core_running` and `restart_local_core` Tauri commands, automatic sidecar restart on `offline` local gateway detection, fast `1.5s` boot warmup polling on desktop, and a **Start / Restart Local Gateway** button with `core_error` diagnostics in `ConnectionPanel`.

### Changed
- **Cleaner Desktop Daemon Connection UI**: hid the browser-only `--console-origin` command hint in desktop mode (shown only when needed in browser or on `403` CORS errors) and collapsed optional `Admin Token` / `Virtual Key` fields under **Remote / VPS Auth (optional)**.

## [0.5.1] - 2026-12-05

### Added
- **Workspace Assistant panel** (`⌘J` / top-bar button): global right-side chat with the built-in `eay-assistant` agent, Eya mood & gesture system, model picker in Copilot panel, UI context block per turn, rolling `kind: "assistant"` thread, and inline approvals (#32, #38).
- **Assistant settings tab** under Gateway → Assistant: model, access mode (`read_only` / `standard` / `god`, god needs an explicit confirm) and approval (#31).
- **UI actions from the gateway**: applies `ui_action` events (switch theme, navigate, open project in a new session, open session, reload prefs/data) sent by the assistant's tools (#30).
- **Theme Presets & Effects**: per-theme FX (patterns, gradients, borders, shadows, icons, chrome), lockable randomizer, edit/duplicate/save-as-new theme presets, and `CustomSelect` everywhere (#36, #37).

### Changed
- Bundled `eay-core` sidecar updated to `v0.14.2`.

### Fixed
- **Windows Sidecar Admin Token Error (`401`)**: cleared inherited `EAY_GATEWAY_ADMIN_TOKEN` / `EAY_GATEWAY_ADMIN_READ_TOKEN` env vars when spawning the bundled loopback sidecar, added `401` admin auth detection to `probeGatewayHealth`, auto-adopted local OS `EAY_GATEWAY_ADMIN_TOKEN` when connecting to an external local gateway on desktop, and surfaced `"Auth Required (401)"` / `"Enter Admin Token"` prompts in banners and `ConnectionPanel` (#39).

## [0.5.0] - 2026-12-03

### Added
- **ASCII Interface Mode & Sidebar Swapping**: added an ASCII visual interface mode (`EayAsciiLogo`, custom terminal styling, Theme Studio Terminal tab, Theme Mini Preview, Toast settings, and animated theme transitions) plus left/right sidebar position swapping persisted in local storage.
- **Interactive Welcome Onboarding Modal**: first-run guided onboarding walkthrough for new users, replayable anytime from the Command Palette or About modal.
- **Unified Sidebar Sessions**: workspace chats and external gateway sessions (CLI, scripts, API keys) now appear together under each project with `External` / `API key` badges and automatic deduplication, removing the separate local/gateway toggle.

### Changed
- Bundled `eay-core` sidecar updated to `v0.14.1`.

## [0.4.0] - 2026-12-01

### Added
- **Project Cortex tab**: backed by eay-core Project Cortex. Control panel for enable/disable, rebuild, Core budget and status; Knowledge review inbox for agent proposals; opt-in file Summaries with a cost preview and daily cap.
- **Files graph**: import graph of the project from `GET /cortex/graph`. Opens per folder and expands into files; node size follows importers and color follows language. Constellation, Orbits and Clusters layouts with smooth morphing, curved flow edges, hotspots and a Full View mode. File inspector lists symbols, imports and importers, with a source peek.
- **Cortex comparison**: Usage tab toggle compares tokens and file reads with and without Cortex. The Composer Cortex chip runs a single message without Cortex.

### Changed
- Use full width for every project detail tab.

### Fixed
- Download and install updates in the app on macOS and Windows instead of opening GitHub Releases. Releases now ship signed update bundles and `latest.json`.

## [0.3.0] - 2026-11-29

### Added
- **Isolated Git Worktree Diff, 1-Click Merge & 1-Click GitHub PRs**:
  - Ticket Review Gate (`TaskDetailDrawer`) inspects isolated `.eay/worktrees/<KEY>` branches & diffs, supports **Approve & Merge**, and opens GitHub Pull Requests in 1 click (`Open GitHub PR`).
- **Project Memory (`.eay/memory.md`) Editor & 1-Click Chat Pin**:
  - Dedicated `.eay/memory.md` editor inside Project Instructions & Disk Footprint plus a 1-click **Memory** action on chat messages (hover toolbar & context menu) to append durable project notes.
- **Hidden Git File Checkpoints & 1-Click `Revert Files & Chat`**:
  - Automatically snapshots project working-tree files right before each chat turn and exposes **Revert Files & Chat** in the Session Scrubber to roll back disk files and conversation history together.
- **Live Localhost Dev Server Preview & Prompt Bridge in Canvas**:
  - **Live URL** mode in `CanvasPanel` with quick port presets (`:3000`, `:5173`, `:8080`, `:4321`), Desktop/Tablet/Mobile viewport switcher, Reload, and a 1-click **Send to Agent** prompt bridge.
- **Antigravity-Style Busy Send Queue & Override Modes**:
  - Send follow-up prompts while an agent is streaming using either **Queue** (auto-dispatches sequentially when active run finishes, with inline queue manager & `Send now`) or **Override** (aborts current run and dispatches immediately).
- **Connected Provider Quota Footer Slider & Animated Detail Modal**:
  - Global footer bar (`ProviderQuotaFooterBar`) displaying SVG circular remaining-quota rings across connected OAuth & API-key providers, smooth auto-scrolling horizontal slider, and animated per-account breakdown modal.
- **Fullscreen Activity Analytics & Live Telemetry Inspector**:
  - Expanded Workspace Activity History (`52W` / `1Y` contribution heatmap, 5 KPI cards, 14-day velocity chart, mode/model distribution, sticky Session Inspector) and upgraded `/activity` Live Events search, pause/resume, JSON export, and event payload inspector.
- **Task Mentions (`@EAY-1`), Chat Draft Persistence & Origin Jump**:
  - `@task` / `@EAY-1` autocomplete in Composer with linked Tasks bar in Chat, per-session draft persistence across navigation, Stop Run & inline tool approvals in `TaskDetailDrawer`, and clickable `<Project> / <Session> · Open Chat` origin header on `FloatingQuestionPrompt`.
- **Universal Context Menus & Inline File/Folder CRUD**:
  - Portaled File Explorer context menu (`z-[110]`) with inline New File, New Folder, stem-aware Rename/Move, and recursive Delete confirmation (plus hover `⋯` trigger and empty-area menu), alongside right-click menus on Sidebar Projects, Workspace Tabs, Canvas Tabs, and Kanban/List Tasks.

### Fixed
- **Instant Session & Project Switching During Active Streams**: Disabled React Router view-transition deferral (`useTransitions={false}`), debounced `localStorage` session persistence, and batched high-frequency SSE `liveEvents` updates.
- **Context Menu Premature Dismissal**: Scoped capture-phase `scroll` listeners to ancestor containers of the right-clicked target so background stream scrolling and footer tickers never dismiss open menus.
- **Truncated / Stringified `eay_ask_user` Payloads**: Normalized stringified and truncated `questions` JSON arrays so interactive follow-up prompts always render reliably.

## [0.2.0] - 2026-11-27

### Added
- **Agentic Project Tasks & Tickets**: Kanban board, List/Bulk view, Topological DAG Dependency Graph, Slide-over Detail Drawer with Review Gate & Diff viewer, AI Ticket Generator with standard skills, 2-way Multi-Repo GitHub Issues sync, and `.eay/tasks/` Markdown footprint export.
- **Workspace Controls & Desktop Shell**: AI utility model settings, animated splash screen, About & Community modal, and cross-platform Tauri v2 installers with bundled `eay-core` sidecar.

## [0.1.0] - 2026-11-25

### Added
- Initial release of **EAY Workspace** (multi-pane AI workspace, Project Explorer & Diff viewer, Integrated PTY Terminal, Agent Tree & Battle Arena integration, Skills & MCP management, and Tauri v2 desktop app).
