# eay workspace

A browser workspace for [eay-gateway](../eay-gateway): chat and vibe-code against any model the
gateway routes, run agents and teams, watch the live subagent tree, approve tool calls, and
manage providers, accounts, virtual keys and projects. Nothing runs server-side. The app is a
static React SPA that talks straight to the gateway HTTP API.

## Requirements

- Node 20+
- A running `eay-gateway` (default `http://127.0.0.1:20129`). See
  [eay-gateway getting started](../eay-gateway/docs/getting-started.md).

## Run

```sh
npm install
npm run dev        # http://localhost:3000
npm run lint       # tsc --noEmit
npm test           # vitest run
npm run build      # static bundle in dist/
npm run preview    # serve dist/
```

Open **Gateway & Routing → Connection** to set the gateway URL, an admin token (if the gateway
runs with `--admin-token`) and an optional virtual key (`gw-sk-…`) used for chat requests.

If the browser is blocked by CORS, start the gateway with the workspace origin allowed, e.g.
`eay-gateway --console-origin http://localhost:3000` (the empty-state screen has a copy button).

## Features

| Section | What it does |
|---|---|
| **Workspace** | Chat with modes (Vibe Code, Research, Writing, General), model/agent/team picker, reasoning effort, skills, MCP tools, attachments. Code blocks open in the **Canvas** (live HTML preview, diff view). |
| **Files** panel | Browse the active project's folder through the gateway, edit files, see files changed by agents in real time, send a file to chat. |
| **Agents & Teams** | Create agent profiles and team rosters, per-agent usage and latency. |
| **Agent Tree** | Live subagent tree from `/gateway/events`, pending approvals, session scrubber. |
| **Gateway & Routing** | Providers and OAuth logins, accounts and quotas, routing strategy, combos, virtual keys, MCP servers, projects, usage and cost analytics. |

Keyboard: `Ctrl/⌘+K` command palette · `Ctrl/⌘+B` sidebar · `Ctrl/⌘+.` canvas ·
`Ctrl/⌘+Shift+K` appearance studio · `Ctrl/⌘+Shift+T` terminal mode.

## Where data lives

| Data | Stored in |
|---|---|
| Gateway URL, admin token, virtual key | `localStorage` `eay_workspace_gateway_config_v1` |
| Local chats (newest 60) | `localStorage` `eay_workspace_sessions_v1` |
| Theme, custom themes, appearance | `localStorage` `eay_workspace_active_theme_v1`, `…_custom_themes_v1`, `…_appearance_v2` |
| Projects, agents, keys, gateway sessions, usage | The gateway (`gateway.db`) |

The admin token sits in `localStorage` in plain text. Use the workspace only on a machine you
trust, and point it at a gateway you run yourself.

## Docs

- [Architecture & React conventions](docs/ARCHITECTURE.md): folder layout, data flow, and the
  rules for adding code.
