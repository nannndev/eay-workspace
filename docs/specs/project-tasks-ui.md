# Specification: Agentic Project Tasks UI (`eay-workspace`)

> Status: **Approved Design (Ready for Implementation)**
> Companion Backend Spec: `eay-core/docs/specs/project-tasks.md`

---

## Problem Statement

Users in `eay-workspace` can manage projects, browse files, inspect multi-repo Git diffs, and run agent teams, but lack a visual, interactive project management surface to plan, visualize dependencies, assign agents/teams, monitor live ticket execution, and review agent-produced diffs per task.

## Solution

Build an elegant, high-craft, interactive **Project Tasks** experience accessible both as a **Tasks** tab inside `ProjectDetailView` and via a **Tasks** shortcut in the main sidebar (scoped to the active project). It provides three synchronized views (**Kanban Board**, **List/Table**, and **Dependency Graph**), a rich **Slide-over Task Detail Drawer** with live agent run streaming and Review Gate diff approval, and an **AI Ticket Generator** modal with skill selection and interactive draft preview.

## User Stories

1. As a user, I want to switch seamlessly between **Kanban**, **List**, and **Graph** views of my project's tasks without losing active filters or selected task state.
2. As a user, I want to drag and drop task cards across Kanban columns (`Backlog`, `Ready`, `In Progress`, `In Review`, `Done`) and reorder within a column with instant optimistic UI updates.
3. As a user, I want to see at a glance on every card: task key (`EAY-4`), priority indicator, assignee avatar/badge (single agent or team), blocker lock pill (`Blocked by 2`), live pulsing spinner if an agent is actively running, and GitHub Issue link badge (`#42`) if synced.
4. As a user, I want to filter tasks by search query, status, assignee, label, target repo, or "Unblocked Frontier only" across all three views.
5. As a user, I want to select multiple tasks in **List** view to bulk-assign an agent/team, bulk-change status, or bulk-run unblocked tasks.
6. As a user, I want to inspect and edit blocking relationships visually in the **Dependency Graph (DAG)** view, with clear visual distinction between `done` (emerald), `in_progress` (accent pulse), `ready & unblocked` (frontier highlight), and `blocked` (muted) nodes.
7. As a user, I want clicking any task (in Kanban, List, or Graph) to open a **Slide-over Detail Drawer** without leaving the board, showing editable description, interactive acceptance criteria checkboxes, assignee/skill/branch selectors, comments, live agent run activity, and Git diff preview.
8. As a user, I want to click **Run Agent** right from a card or the detail drawer and watch live tool calls, reasoning steps, and token/cost counters stream directly inside the drawer (with a 1-click "Open Full Chat" link to jump into the dedicated Workspace session).
9. As a user, I want a dedicated **Review Gate** bar when a task is `in_review`, letting me inspect the diff, check off acceptance criteria, and either click **Approve & Done** (with optional Commit / Open PR) or **Request Changes** with inline feedback that resumes the agent.
10. As a user, I want to click **Generate with AI** to pick a skill (defaulting to `to-tickets` if installed), enter a prompt or pick an existing spec file, and review/edit/prune the generated ticket tree + dependencies in a clean preview before clicking **Create N Tickets**.
11. As a user, I want a **Sync GitHub** control in the toolbar (when the project has a GitHub repo) to push/pull issues with clear sync feedback and zero duplicates.
12. As a user, I want a toggle in the toolbar for **Auto-run Frontier** (with concurrency limit) that clearly shows when autonomous queue dispatch is active and lets me pause it instantly.

## Implementation Decisions

### Navigation & Entry Points
- Add a **`Tasks`** tab to `ProjectDetailView` (positioned prominently next to Overview).
- Add a **`Tasks`** nav item in `AppSidebar` (`/tasks`) that opens the active project's Tasks board directly (with a quick project switcher in the header if multiple projects exist).

### Component Architecture
- **Gateway Client & Hook**:
  - `src/lib/gateway/tasks.ts`: typed client functions for all `/gateway/projects/:id/tasks*` endpoints.
  - `src/hooks/tasks/useProjectTasks.ts`: React Query / state hook subscribing to gateway SSE `task_*` events for real-time updates, optimistic drag-and-drop reordering, filter state, and run/approve actions.
- **Toolbar & View Switcher**:
  - Top bar with view segmented control (`Kanban | List | Graph`), search + quick filters (`Frontier`, `Assignee`, `Repo`), `Auto-run` pill toggle, `Sync GitHub` button, `Generate with AI` button, and `+ New Task` primary CTA.
- **View 1 — Kanban Board**:
  - 5 columns (`Backlog`, `Ready`, `In Progress`, `In Review`, `Done`), smooth HTML5/pointer drag-and-drop with drop-zone highlight, per-column count & quick `+` inline composer, compact cards with crisp hierarchy (no clutter: max 3 metadata rows per card).
- **View 2 — List / Table View**:
  - High-density scannable table grouped by status (or flat sortable), multi-select checkboxes with floating bulk action bar (`Assign`, `Set Status`, `Run Selected`, `Delete`).
- **View 3 — Interactive Dependency Graph (DAG)**:
  - Layered topological auto-layout (left-to-right by dependency depth) rendered with crisp SVG Bézier edges + interactive HTML node cards, pan/zoom controls, hover path highlighting (upstream blockers + downstream dependents), and click-to-open detail drawer.
- **Slide-over Task Detail Drawer**:
  - Right-docked resizable/wide drawer (`max-w-2xl`) with internal tabs: **Details** (markdown description, acceptance criteria checklist, dependencies editor, comments), **Agent Run** (live run activity stream, token/cost readout, Stop / Resume / Open in Workspace), and **Review & Diff** (scoped Git changes + unified/split diff viewer + Approve & Done / Request Changes bar).
- **AI Ticket Generator Modal**:
  - Two-step interactive modal:
    1. **Configure**: prompt/spec input (or pick a project markdown file), skill selector (auto-highlights `to-tickets` / `to-spec`), default assignee (agent/team), optional target repo.
    2. **Preview & Approve**: editable list of proposed tickets with dependency badges, inline title/assignee/priority editing, checkboxes to include/exclude, and atomic `Create N Tickets` button.

### Design Language & Taste
- Follow `eay-workspace` theme tokens (`--bg-canvas`, `--bg-surface`, `--bg-elevated`, `--border-subtle`, `--accent`), monospace keys (`EAY-12`), tabular numbers for counts/tokens/costs, subtle motion transitions, and zero visual clutter.

## Testing Decisions

- **Good tests verify user-visible behavior and interactions**, not internal state shapes.
- **Modules to test** (Vitest + React Testing Library, following `ProjectDetailView.test.tsx` and `ProjectFilesTree.test.tsx` conventions):
  - Kanban rendering, filtering (including Frontier filter), and status transition callbacks.
  - Task Detail Drawer: editing acceptance criteria, triggering `Run Agent`, and `Approve & Done` / `Request Changes` flows.
  - AI Ticket Generator modal: draft preview rendering, deselecting a ticket, and calling batch create with only selected tickets.
  - DAG layout helper: deterministic topological layering and cycle-safe rendering.

## Out of Scope

- Rich WYSIWYG block editor (clean Markdown write/preview matching `SkillsPanel` is sufficient).
- Calendar / Gantt timeline view in v1.
- Custom user-defined Kanban columns in v1 (fixed 5-stage agentic workflow keeps automation predictable).
