# Roadmap

## Shipped
- [x] **Core Workspace & Multi-Protocol Streaming** (`/v1/chat/completions`, `/v1/responses`, `/v1/messages`) with Canvas live HTML preview & diff view.
- [x] **Live Execution Telemetry**: SSE activity drawer, tool call traces, inline approval buttons with `expires_at` countdowns & audio chime, 1-click error recovery.
- [x] **Visual Agent Configuration**: Role presets, interactive Tool Allow/Deny glob rules, built-in 10-tool `eay_project` awareness (including `run_command`), wildcard `*` MCP + live tool discovery, Active/Paused toggle, Duplicate.
- [x] **Skills & `skills.sh` Marketplace**: Gateway-proxied search with GitHub Stars/Forks/Updated stats, responsive 2-column grid, infinite scroll, shimmer skeletons, and live Markdown Preview.
- [x] **Sidebar Upgrades**: Drag-and-drop project ordering, Show/Hide projects, `All / Active / Hidden` filters, and live per-session & per-project activity status badges.
- [x] **Universal Polish**: Custom dropdowns across all views, provider brand icons, elevated modal animations, and on-demand animated drawers.
- [x] **Inline Terminal / Command Output Viewer**: Dedicated live output drawer for `eay_project/run_command` tool calls with ANSI color support.
- [x] **Code Splitting & Bundle Optimization**: Lazy-load heavy views (`AgentTreeCanvas`, `FileEditorModal`, `MediaStudioModal`) and secondary routes to keep initial bundle under 500 KB.
- [x] **Skill & Agent Export / Share**: Export/import complete agent + skill bundles as portable JSON/Markdown packs.
- [x] **Deep Link to `eay-battle`**: 1-click "Compare in `eay-battle`" action from any chat prompt or agent profile.
- [x] **Real Git Integration, File Save & Binary Preview**: Persistent working-tree Git status (`branch`, `↑ahead`/`↓behind`, `+added/-removed`), real `HEAD` diffs, Stage/Unstage/Discard/Commit/Pull/Push controls in the Changes tab, `PUT /files` saving, and `GET /files/raw` binary preview.
- [x] **Interactive Integrated Terminal (`Ctrl+\``)**: Toggleable bottom terminal drawer scoped to the project root with multi-tab support, stateful `cd`, command history, ANSI colors, and 1-click **"Ask Agent to Fix"** / **"Send to Chat"**.
- [x] **Git Phase 2 — Full Source Control**: Branch switcher & create branch, Commit History (`git log` + commit diff inspector modal), Stash/Pop, and **AI Commit Message** generator.

- [x] **File Explorer CRUD & Global Find-in-Files (`Cmd+Shift+F`)**: Right-click & toolbar New File, New Folder, Rename, and Delete in the File Tree, plus project-wide grep search with jump-to-file.
- [x] **Composer Power-Ups (`@file` Mentions & Prompt Library)**: Fuzzy `@file` / `@git-diff` context mentions in the composer and reusable built-in + custom `/slash` prompt templates (`/review`, `/fix`, `/test`, `/refactor`, `/explain`, `/docs`).
- [x] **Chat Branching & Export**: Fork/branch a conversation from any message or snapshot checkpoint to explore alternative approaches without overwriting the main thread, plus Markdown/JSON session export & import.
- [x] **Modular Codebase Architecture**: All `components/`, `hooks/`, and `lib/` layers grouped by domain with 0 files > 1,000 lines and lazy-loaded heavy modals/views/previews.
- [x] **Agentic Project Tasks & Tickets (`v0.2.0`)**: Full Kanban, List/Bulk, and Topological DAG Dependency Graph views, Slide-over Detail Drawer with Review Gate & Diff viewer, AI Ticket Generator with Matt Pocock standard skills, Multi-Repo GitHub Issues 2-way sync, deterministic `.eay/tasks/` Markdown export, and Auto-run Frontier.
- [x] **Workspace Controls & Desktop Shell (`v0.2.0`)**: Extensible `/gateway/settings` control panel for AI utility models (Commit & Task generators), animated brand splash screen, About & Community modal, compact sidebar footer, and cross-platform Tauri v2 installers with auto-managed `eay-core` sidecar.
