# Changelog

All notable changes to **EAY Workspace** (`eay-workspace`) are documented in this file.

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
