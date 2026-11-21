# eay workspace

**Agentic AI Workspace & Control Plane** for [`eay-gateway`](https://github.com/nannndev/eay-gateway).

Chat and vibe-code against any model, combo, agent, or team routed by your local `eay-gateway`; inspect live tool execution and subagent trees; approve sensitive writes/commands with live countdowns; install community skills from [`skills.sh`](https://skills.sh); and manage providers, OAuth accounts, virtual keys, MCP servers, and projects — all from a fast static React SPA with zero server-side backend.

---

## Requirements

- **Node.js 20+**
- A running **`eay-gateway`** daemon (default `http://127.0.0.1:20129`).

```sh
# Start eay-gateway allowing the workspace origin
eay-gateway --port 20129 --console-origin http://localhost:3000
```

## Quick Start

```sh
npm install
npm run dev        # http://localhost:3000
npm run lint       # tsc --noEmit
npm test           # vitest run (13 suites)
npm run build      # production bundle in dist/
npm run preview    # serve dist/
```

Open **Gateway & Routing → Connection** to set your gateway base URL, optional admin token (when running `--admin-token`), and optional virtual key (`gw-sk-…`) for budgeted chat requests.

---

## Key Features

| Area | Highlights |
| :--- | :--- |
| **Workspace & Canvas** | Streaming chat across `/v1/chat/completions`, `/v1/responses`, and `/v1/messages`; live execution activity drawer (phases, routed model, tool calls, inline approvals, error recovery); auto-extracted **Canvas** artifacts with live HTML preview & diff view; reasoning effort & attachments. |
| **Sidebar Projects & Sessions** | Drag-and-drop **orderable projects**, **Show/Hide** projects without deleting, **`All` / `Active` / `Hidden`** filters, and **live activity status dots** (`streaming`, `thinking`, `tool`, `approval`, `err`) per session and rolled up to project folders. |
| **Project Files & Built-in Tools** | Browse & edit project files confined to the project root, watch real-time agent file edits, and give agents access to 10 built-in `eay_project` tools (`list_dir`, `find_files`, `read_file`, `grep`, `git_status`, `write_file`, `edit_file`, `move_file`, `delete_file`, `run_command`). |
| **Agents, Teams & Skills** | Visual Agent Configuration (role presets, Tool Mode & Approval Gate, subagent pill budget, temperature slider, interactive Allow/Deny glob rules, wildcard `*` MCP + live tool discovery, Active/Paused toggle, Duplicate); Team Rosters; **Skills Marketplace (`skills.sh`)** with GitHub Stars/Forks stats, infinite scroll, responsive 2-column grid, and live **Markdown Preview**. |
| **Agent Tree & Approvals** | Interactive subagent tree & timeline from `/gateway/events`, worker spawning with `parent_id` & virtual `api_key`, live `expires_at` approval countdowns, auto-pruning, and Web Audio chime alerts. |
| **Gateway & Routing** | Provider brand icons, OAuth subscription logins & API keys, quota monitors, routing strategy & failover order, combos, virtual keys with budgets/policies, MCP connectors, projects, and usage/cost analytics. |

### Keyboard Shortcuts

`Ctrl/⌘+K` Command Palette · `Ctrl/⌘+B` Toggle Sidebar · `Ctrl/⌘+.` Toggle Canvas · `Ctrl/⌘+Shift+K` Appearance Studio · `Ctrl/⌘+Shift+T` Terminal Mode

---

## Where Data Lives

| Data | Stored In |
| :--- | :--- |
| Gateway URL, admin token, virtual key | `localStorage` (`eay_workspace_gateway_config_v1`) |
| Local chats (newest 60) | `localStorage` (`eay_workspace_sessions_v1`) |
| Sidebar project order & hidden projects | `localStorage` (`eay_project_order_v1`, `eay_hidden_projects_v1`) |
| Themes, custom themes & appearance prefs | `localStorage` (`eay_workspace_active_theme_v1`, `…_custom_themes_v1`, `…_appearance_v2`) |
| Projects, agents, teams, skills, keys, sessions, usage | `eay-gateway` (`gateway.db`) |

> **Security note**: The optional admin token is stored in browser `localStorage`. Only run `eay-workspace` on a trusted machine pointed at your own local `eay-gateway`.

---

## Documentation

- [Architecture & React Conventions](docs/ARCHITECTURE.md) — Folder layout, TanStack Query data flow, testing patterns, and coding rules.
- [Features Guide](docs/features.md) — Detailed walkthrough of Workspace, Sidebar, Agents/Teams/Skills Marketplace, Agent Tree, and Gateway Console.
- [Gateway Integration Reference](docs/gateway-integration.md) — Endpoints, headers, SSE event normalization, and built-in `eay_project` tools.
- [Roadmap](docs/roadmap.md) — Shipped milestones and upcoming improvements.

## Part of the `eay` Ecosystem

- **`eay-gateway`** — High-performance Rust multi-provider AI gateway, router, MCP host, and agent runtime.
- **`eay-workspace`** — Agentic IDE & chat workspace (this repo).
- **`eay-battle`** — Local multi-model & multi-agent AI Battle Arena and benchmark suite.
