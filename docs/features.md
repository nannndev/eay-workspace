# Features Guide

A tour of the core workflows in **`eay-workspace`**.

---

## 0. Agentic Project Tasks & Tickets (`/tasks` & per-project sidebar)

- **Three Synchronized Views**: Switch seamlessly between **Kanban Board** (5-stage drag-and-drop with inline `+` quick composer), **List / Table** (grouped by status with multi-select bulk actions), and **Interactive Dependency Graph (DAG)** (topological left-to-right SVG Bézier layout with zoom controls and upstream/downstream hover path highlighting).
- **Frontier & Auto-Run**: Filter to **Frontier Only** (`ready` and unblocked tickets) and toggle **Auto-run Frontier** so approving a ticket starts the next unblocked `ready` tickets that have an agent or team, up to your concurrency cap. Assign several at once in the list view.
- **Slide-over Task Detail Drawer & Review Gate**: Edit title, Markdown description, acceptance criteria checkboxes, assignee (Agent / Team), skills, target repo, Git branch, DAG blockers, and comments without leaving the board. Inspect live **Agent Run** telemetry and scoped **Review & Diff** changes, then use the pinned **Review Gate** bar to **Approve & Done** (with optional Git commit) or **Request Changes**.
- **AI Ticket Generator**: Powered by Matt Pocock's planning skills (`to-tickets`, `to-spec`, `grill-with-docs`, `implement-spec`) with a 2-step Configure → Preview & Prune modal and per-run model selector.
- **Smart Single & Multi-Repo GitHub Sync + `.eay/tasks/` Export**: Automatically detects whether a project is local-only (`Local only`), a single GitHub repo (`Sync GitHub`), or a multi-repo workspace (`Sync GitHub (N)` with per-`target_repo` scoping and deleted-issue reconciliation), and an open board checks the issues of synced repos every 10 minutes (read only), plus deterministic YAML-frontmatter Markdown export to `.eay/tasks/`.

---

## 1. Workspace Chat & Live Execution

- **Multi-Protocol Composer**: Send requests via OpenAI `/v1/chat/completions`, `/v1/responses`, or Anthropic `/v1/messages` with provider brand icons, searchable model/combo/agent combobox, reasoning effort selector, file/image attachments, and per-turn skill/MCP overrides.
- **Live Run Activity Panel**: Streams real-time phases (`routing`, `thinking`, `tool_call`, `streaming`, `delegating`), elapsed timer, routed provider/model, inline **Approve / Deny** buttons with live expiry countdowns, and 1-click error recovery (`Retry`, `Switch to auto & Retry`, `Configure Providers & Combos`).
- **Canvas & Diff View**: Code blocks and generated HTML/SVG artifacts automatically open in the side **Canvas** with live preview, syntax highlighting, and line/word diffing.

---

## 2. Sidebar: Projects & Sessions

- **Drag-and-Drop Reordering**: Hover any project folder to reveal the grip handle (`⋮⋮`) and drag to reorder your project list. Order persists in `localStorage` (`eay_project_order_v1`).
- **Show / Hide Projects**: Click the eye icon (`EyeOff`) on a project to hide it from the active list without deleting it from `eay-gateway` (no re-importing later). Switch to the **`Hidden (N)`** filter pill to unhide anytime.
- **Quick Filters**: Filter the sidebar by **`All`**, **`Active (N)`** (currently running or awaiting approval), or **`Hidden (N)`**, combined with instant text search across project names, chat titles, and models.
- **Live Activity Badges**:
  - Pulsing blue dot + phase (`streaming`, `thinking`, `tool`, `delegating`) while a session or agent is working.
  - Pulsing amber dot + `approval` when a tool call awaits your decision.
  - Red dot (`err`) if the last run failed; subtle green dot when recently completed.
  - Active states roll up to the parent project folder header so you can see background progress even when folders are collapsed.

---

## 3. Agents, Teams & Skills Marketplace

- **On-Demand Animated Drawers**: All three tabs (**Agents**, **Teams**, **Skills**) display full-width lists by default; create/edit/preview panels slide in smoothly on demand.
- **Visual Agent Configuration**:
  - **Quick Role Presets** (*Builder/Coder*, *Code Reviewer*, *Researcher*, *Architect/Lead*, *Docs & UX Writer*).
  - **Tool Mode** (`all`, `read_only`, `none`) & **Approval Gate** (`auto`, `manual_for_writes`, `manual`) with descriptive sublabels.
  - **Interactive Controls**: Segmented `Max Subagents` pill selector (`Off`..`8`), `Temperature` slider + presets, `Max Output Tokens` presets.
  - **Interactive Tool Allow / Deny Picker**: Clickable pills for all 10 built-in `eay_project` tools (`run_command`, `find_files`, `git_status`, `read_file`, `write_file`, `edit_file`, `move_file`, `delete_file`, etc.), registered MCP servers (`<server>/*`), live-discovered MCP tools, and safety deny presets (`Block run_command`, `*delete*`, `*drop*`).
  - **MCP Connectors**: Toggle `* (All active MCP)` or individual servers with inline tool discovery (`RefreshCw`).
  - **Card Actions**: Launch Chat, Dispatch Background Worker (`Run`), Pause/Enable (`Power`), Duplicate (`Copy`), Edit, and Delete.
- **Skills & `skills.sh` Marketplace**:
  - Browse and search live community skills from [`skills.sh`](https://skills.sh) via `eay-gateway` proxy with **GitHub Stars**, **Forks**, **Installs**, **Last Updated**, repo description, and direct GitHub links.
  - **Responsive 2-Column Grid** + **Infinite Scroll** (16 skills/page up to 100 cached results per query) with smooth shimmer skeletons.
  - **Live Markdown Preview**: Preview any marketplace `SKILL.md` before installing, toggle `Write` / `Preview` in the skill editor, or expand rendered Markdown inline on installed skill cards. Frontmatter (`--- name / description ---`) is automatically parsed.

---

## 4. Agent Tree & Approvals

- **Interactive Graph & Timeline**: Visualizes live foreground runs, delegated subagent hierarchies (`eay_delegate`), and standby agents from `/gateway/events` and `/gateway/subagents/tree`.
- **Spawn Worker**: Launch background workers with optional `parent_id` (attach into an active tree) and virtual `api_key` (run under a specific budget/policy).
- **Approval Queue**: Live `expires_at` countdowns, automatic expiry pruning, global toast notifications, and toggleable Web Audio chime alerts.

---

## 5. Gateway & Routing Console

- **Providers & Accounts**: Brand icons across all views, OAuth subscription logins, multi-key API rotation, custom model IDs, and per-account quota/cooldown meters.
- **Routing & Combos**: Configure `priority` / `round_robin` / `fill_first`, `model_first` / `account_first` failover, provider priority ordering, and custom model combos.
- **Virtual Keys, MCP & Projects**: Manage budgeted virtual keys with tool policies, import/test MCP servers, and link projects & root folders.
- **Usage (`/gateway/usage`)**: Chart total, input or output tokens, requests or cost over 7, 14, 30 or 60 days or all history, overall or for one app, with breakdowns per model, app, agent and team.
- **Workspace Controls (`/gateway/settings`)**: Configure default models for built-in AI utilities (**Git Commit Message Generator**, **AI Ticket / Task Generator**), default Matt Pocock planning skill, and default new-ticket status.
