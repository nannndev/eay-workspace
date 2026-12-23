# Gateway Integration Reference

`eay-workspace` communicates exclusively with **`eay-gateway`** through `src/lib/gatewayClient.ts` (re-exporting modular clients under `src/lib/gateway/*`).

---

## 1. Inference & Chat Headers

When sending chat turns to `/v1/chat/completions`, `/v1/responses`, or `/v1/messages`, `eay-workspace` passes optional gateway context headers:

| Header | Purpose |
| :--- | :--- |
| `Authorization` | Virtual key (`Bearer gw-sk-…`) when configured |
| `x-eay-app` | Always `eay-workspace`, so the gateway can report usage per app |
| `x-eay-session-id` | Persists and recalls session memory on the gateway |
| `x-eay-project` | Binds the turn to a project (`prj_…`), injecting project instructions & `eay_project` tools |
| `x-eay-team` | Restricts `eay_delegate` calls to the active team roster (`tm_…`) |
| `x-eay-skills` | Comma-separated list of skill presets to inject into the system prompt |
| `x-eay-mcp` | Comma-separated MCP server names (or `*`) enabled for the turn |

---

## 2. Admin & Control Plane Endpoints

| Resource | Endpoints Used |
| :--- | :--- |
| **Health & Settings** | `GET /health`, `GET/POST /gateway/settings`, `GET /gateway/stats`, `GET /gateway/analytics`, `GET/DELETE /gateway/usage` |
| **Providers & Models** | `GET /gateway/providers`, `POST/DELETE /gateway/providers/:id`, `GET /gateway/models`, `GET/POST/DELETE /gateway/providers/:id/models`, `GET /gateway/combos`, `PUT/DELETE /gateway/combos/:name` |
| **Agents & Teams** | `GET/POST /gateway/agents`, `PUT/DELETE /gateway/agents/:name`, `PATCH /gateway/agents/:name/toggle`, `GET/POST /gateway/teams`, `DELETE /gateway/teams/:id`, `PUT /gateway/teams/:id/project` |
| **Skills & Marketplace** | `GET/POST /gateway/skills`, `PUT/DELETE /gateway/skills/:name`, `PATCH /gateway/skills/:name/toggle`, `GET /gateway/skills/marketplace?q=&limit=&offset=`, `POST /gateway/skills/marketplace/fetch` |
| **Activity & Subagents** | `GET /gateway/events` (SSE), `GET /gateway/activity`, `GET/POST /gateway/subagents`, `GET /gateway/subagents/tree`, `POST /gateway/subagents/:id/cancel`, `GET /gateway/approvals`, `POST /gateway/approvals/:id` |
| **Projects & Files** | `GET/POST /gateway/projects`, `GET/PUT/DELETE /gateway/projects/:id`, `GET /gateway/projects/:id/usage`, `GET /gateway/projects/:id/files`, `GET /gateway/fs/dirs` |
| **MCP Connectors** | `GET/POST /gateway/mcp`, `POST /gateway/mcp/import`, `DELETE /gateway/mcp/:name`, `PATCH /gateway/mcp/:name/toggle`, `POST /gateway/mcp/:name/tools`, `POST /gateway/mcp/:name/call` |
| **Virtual Keys & Sessions** | `GET/POST /gateway/keys`, `DELETE /gateway/keys/:id`, `PUT /gateway/keys/:id/project`, `GET /gateway/sessions`, `GET/PATCH/DELETE /gateway/sessions/:id` |

---

## 3. SSE Event Normalization

`subscribeGatewayEvents` (`src/lib/gateway/health.ts`) connects to `GET /gateway/events` with automatic exponential-backoff reconnect (`1s → 2s → 4s → 8s`) and normalizes gateway payloads (`id → run_id`, `target → model`, `tool → meta.tool`) so `LiveRunActivityPanel`, `AgentTreeCanvas`, `ProjectFilesTree`, and `AppSidebar` share one consistent event model.

---

## 4. Built-In Project Tools (`eay_project`)

When a project has a `root` folder configured, `eay-gateway` exposes 10 confined tools under server `eay_project` (subject to the agent's and key's `ToolPolicy`):

- **Read-only (`readOnlyHint: true`)**: `list_dir`, `find_files`, `read_file`, `grep`, `git_status`
- **Write & Shell (`readOnlyHint: false`)**: `write_file`, `edit_file`, `move_file`, `delete_file`, `run_command`

---

## 5. CORS Configuration

Because `eay-workspace` runs in the browser (e.g., `http://localhost:3000`) while `eay-gateway` listens on `http://127.0.0.1:20129` (or another port), start `eay-gateway` with:

```sh
eay-gateway --console-origin http://localhost:3000
```
