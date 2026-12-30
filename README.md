# EAY Workspace

**Agentic AI Workspace, Project Mission Control & Gateway Control Plane** for [`eay-core`](https://github.com/Eay-Core/eay-core) (available as a cross-platform **macOS / Windows / Linux Desktop App**, or as a fast static React SPA).

Chat and vibe-code against any model, combo, agent, or team; plan and execute **Agentic Project Tasks** with Kanban, List, and Topological DAG Dependency Graphs; inspect live tool calls and subagent trees; review agent diffs through a built-in **Review Gate**; install community & Matt Pocock standard skills; and manage providers, OAuth accounts, virtual keys, MCP servers, and multi-repo GitHub workspaces.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/02-tasks-kanban.png">
    <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/light/02-tasks-kanban.png">
    <img alt="EAY Workspace — Agentic Project Tasks Kanban Board" src="docs/screenshots/dark/02-tasks-kanban.png" width="100%">
  </picture>
</p>

---

## Visual Showcase (Dark & Light Themes)

All screenshots below are rendered in **Deep Obsidian (Dark)** and **Paper Studio (Light)** using clean showcase data. Full-resolution assets live in [`docs/screenshots/dark/`](docs/screenshots/dark/) and [`docs/screenshots/light/`](docs/screenshots/light/) for documentation and landing page use.

### Interactive Dependency Graph (DAG) & Task Review Gate

| Dark (`Deep Obsidian`) | Light (`Paper Studio`) |
| :---: | :---: |
| ![DAG Dependency Graph Dark](docs/screenshots/dark/03-tasks-graph.png) | ![DAG Dependency Graph Light](docs/screenshots/light/03-tasks-graph.png) |
| ![Task Detail Drawer & Review Gate Dark](docs/screenshots/dark/04-tasks-drawer.png) | ![Task Detail Drawer & Review Gate Light](docs/screenshots/light/04-tasks-drawer.png) |

### Workspace Chat, Agents & Teams, and Skills

| Dark (`Deep Obsidian`) | Light (`Paper Studio`) |
| :---: | :---: |
| ![Workspace Chat Dark](docs/screenshots/dark/01-workspace-chat.png) | ![Workspace Chat Light](docs/screenshots/light/01-workspace-chat.png) |
| ![Agents & Teams Dark](docs/screenshots/dark/05-agents-teams.png) | ![Agents & Teams Light](docs/screenshots/light/05-agents-teams.png) |
| ![Skills Catalog Dark](docs/screenshots/dark/07-skills.png) | ![Skills Catalog Light](docs/screenshots/light/07-skills.png) |

### MCP Connectors, Gateway Routing & Workspace Controls

| Dark (`Deep Obsidian`) | Light (`Paper Studio`) |
| :---: | :---: |
| ![MCP Connectors Dark](docs/screenshots/dark/08-mcp.png) | ![MCP Connectors Light](docs/screenshots/light/08-mcp.png) |
| ![Gateway & Routing Control Dark](docs/screenshots/dark/10-gateway-routing.png) | ![Gateway & Routing Control Light](docs/screenshots/light/10-gateway-routing.png) |
| ![Workspace Controls Dark](docs/screenshots/dark/11-workspace-controls.png) | ![Workspace Controls Light](docs/screenshots/light/11-workspace-controls.png) |

<details>
<summary>More Screenshots (Agent Tree & GitHub Hub)</summary>

| Dark (`Deep Obsidian`) | Light (`Paper Studio`) |
| :---: | :---: |
| ![Agent Tree Dark](docs/screenshots/dark/06-agent-tree.png) | ![Agent Tree Light](docs/screenshots/light/06-agent-tree.png) |
| ![GitHub Hub Dark](docs/screenshots/dark/09-github.png) | ![GitHub Hub Light](docs/screenshots/light/09-github.png) |

</details>

---

## Download Desktop App

Download the latest signed installer from [**GitHub Releases**](https://github.com/nannndev/eay-workspace/releases/latest):

- **macOS (Apple Silicon & Intel)** — `.dmg` (Developer ID signed & notarized)
- **Windows (x64)** — `.exe` (NSIS) & `.msi`
- **Linux (x64)** — `.AppImage` & `.deb`

---

## Local Development

### Requirements
- **Node.js 20+**
- A running **`eay-core` / `eay-gateway`** daemon (default `http://127.0.0.1:20129`) — or run the Tauri desktop app, which finds and starts the shared `eay-core` on your computer, or offers to install it with one button.

```sh
# Start eay-gateway allowing local web dev origins
eay-gateway --port 20129 --console-origin http://localhost:3000,http://localhost:1420
```

### Quick Start

```sh
npm install
npm run dev        # Web SPA at http://localhost:3000
npm run tauri:dev  # Native desktop app (Tauri v2)
npm run lint       # tsc --noEmit
npm test           # vitest run (57 suites)
npm run build      # production bundle in dist/
```

---

## Key Features

| Area | Highlights |
| :--- | :--- |
| **Agentic Project Tasks & Tickets** | **Kanban Board**, **List/Table** with bulk actions, and **Interactive Topological DAG Dependency Graph**; **Frontier Only** filter; **Slide-over Detail Drawer** with acceptance criteria, blocker editor, comments, live Agent Run stream, scoped Git Diff viewer, and pinned **Review Gate** (`Approve & Done` / `Request Changes`); **AI Ticket Generator** powered by Matt Pocock's planning standards (`to-tickets`, `to-spec`, `grill-with-docs`, `implement-spec`); **Smart Single & Multi-Repo GitHub Issues Sync** (with deleted-issue reconciliation); deterministic `.eay/tasks/` Markdown export; and **Auto-run Frontier**. |
| **Workspace Chat & Canvas** | Streaming chat across `/v1/chat/completions`, `/v1/responses`, and `/v1/messages`; `@file` & `@git-diff` mentions; `/slash` prompt library; live execution activity drawer with inline approvals & error recovery; auto-extracted **Canvas** artifacts with live HTML preview & diff view; chat branching & export. |
| **Multi-Repo Git & Terminal** | Real working-tree Git status across single or nested multi-repo workspaces, diff viewer, Stage/Unstage/Discard/Commit/Push/Pull, branch switcher, commit history, AI Commit Message generator, File Explorer CRUD, and integrated PTY Terminal (`Ctrl+\``). |
| **Agents, Teams & Skills** | Visual Agent Configuration (role presets, Tool Mode & Approval Gate, subagent budget, interactive Allow/Deny glob rules, wildcard `*` MCP discovery); Team Rosters; pre-installed **Matt Pocock Skills** (`mattpocock/skills`), local device skill scanner/importer, and **`skills.sh` Marketplace** with live Markdown preview. |
| **Agent Tree & Approvals** | Interactive subagent tree & timeline from `/gateway/events`, worker spawning with `parent_id` & virtual `api_key`, live `expires_at` approval countdowns, and Web Audio chime alerts. |
| **Gateway & Workspace Controls** | Provider OAuth logins & API keys, quota monitors, routing presets & failover, model combos, virtual keys with budgets, MCP connectors, GitHub Integration Hub, a **Telegram bot** (chat, approvals and finished tickets on your phone), **Telegram Chats** (leave groups, delete chats and sort folders in your own account), usage/cost analytics, and **Workspace Controls** (`/gateway/settings`) to configure default models for AI Commit & AI Task generators. |

### Keyboard Shortcuts

`Ctrl/⌘+K` Command Palette · `Ctrl/⌘+P` Global Search · `Ctrl/⌘+B` Toggle Sidebar · `Ctrl/⌘+.` Toggle Canvas · `Ctrl/⌘+Shift+K` Appearance Studio · `Ctrl/⌘+Shift+T` Terminal Mode · `Ctrl+\`` Integrated Terminal

---

## Documentation

- [Features Guide](docs/features.md) — Walkthrough of Project Tasks, Workspace Chat, Multi-Repo Git, Agents/Teams/Skills, Agent Tree, and Workspace Controls.
- [Architecture & React Conventions](docs/ARCHITECTURE.md) — Folder layout, TanStack Query data flow, testing patterns, and coding rules.
- [Gateway Integration Reference](docs/gateway-integration.md) — Endpoints, headers, SSE event normalization, and built-in tools (`eay_project`, `eay_tasks`, `eay_github`).
- [Project Tasks UI Spec](docs/specs/project-tasks-ui.md) — Full product & UX specification for the Agentic Project Tasks system.
- [Roadmap](docs/roadmap.md) — Shipped milestones and upcoming improvements.

## Part of the `EAY` Ecosystem

- **[`eay-core`](https://github.com/Eay-Core/eay-core)** — High-performance Rust multi-provider AI gateway, router, MCP host, task engine, and agent runtime.
- **[`eay-workspace`](https://github.com/nannndev/eay-workspace)** — Cross-platform Agentic IDE, Project Tasks Mission Control & chat workspace (this repo).
- **`eay-battle`** — Local multi-model & multi-agent AI Battle Arena and benchmark suite.
