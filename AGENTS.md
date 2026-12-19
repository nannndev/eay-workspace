# eay-workspace: working rules

React 19 + Vite + Tauri v2 desktop client for eay-core. Layout, data flow and the full convention list live in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); read it before adding a file. This page holds the rules every change must pass.

## Checks (run before every commit)

```sh
npm run lint   # tsc --noEmit + file-size check + layer check
npm test       # vitest run, must be fully green
```

CI (`.github/workflows/ci.yml`) runs both on every push and pull request.

## File size

- **Target ≤ 500 lines, hard limit 600** for every `.ts`, `.tsx` and `.css` file under `src/`.
- `scripts/check-file-size.mjs` enforces the limit. Files that were already over it are listed in
  `scripts/file-size-baseline.json` and may only shrink. A new file over 600, or a baselined file that grows, fails lint.
- After splitting a baselined file, run `npm run check:size -- --update` and commit the shrunken baseline.
  Never raise a number in the baseline by hand.

## How to split a large file

Follow the pattern the codebase already uses (see "Refactor status" in ARCHITECTURE.md):

| What you pull out | Where it goes |
|---|---|
| A visual section (header, toolbar, tab, modal, row) | Sibling component in the same domain folder, prefixed with the parent's name: `TaskDetailDrawer.tsx` → `TaskDetailHeader.tsx`, `TaskDetailCommentsTab.tsx` |
| State, effects, handlers (no JSX) | `src/hooks/<domain>/use<Thing>.ts` |
| Pure functions, constants, types-only helpers | `src/lib/<domain>/<thing>.ts` |
| Large static data (icon maps, presets, character sheets) | `src/lib/<domain>/<thing>Data.ts` |
| CSS | `src/styles/<area>.css`, imported from `src/index.css` in the original order |

Rules:

1. **A split changes no behavior.** Move code verbatim: no renames of exported names, no logic edits, no
   "while I'm here" fixes. Put fixes in a separate commit.
2. **The original file keeps its path and its exports during a split**, so no caller changes. It becomes the shell
   that composes the pieces. Moving it into a feature folder (below) is a separate, move-only commit.
3. **Props stay explicit.** Pass what a child needs; don't introduce a context or a store just to avoid props.
4. **No barrels (`index.ts`).** Import the file you need by its path. (`lib/gateway/index.ts` is the one existing exception.)
5. Existing `*.test.tsx` files must pass unchanged. If a test needs edits after a split, the split changed behavior.
6. Keep `aria-*` labels, `data-testid`s, class names and DOM order exactly as they were.

## Folder layout

Three layers, each grouped by domain: `src/components/<domain>/`, `src/hooks/<domain>/`, `src/lib/<domain>/`, plus
`src/types/` and `src/styles/`. Don't add a fourth top-level layer.

- **A domain folder holds at most ~20 non-test files.** Past that, group by feature: one camelCase subfolder per
  feature (`components/workspace/composer/`, `components/workspace/canvas/`), holding the feature's main file,
  its prefixed pieces and their tests. One level of subfolders only.
- A file shared by several features in a domain stays at the domain root.
- Tests live next to the file they test (`Composer.tsx` + `Composer.test.tsx`).
- Moving files between folders is a move-only commit: `git mv` + import updates, nothing else.

**Dependency direction: `components → hooks → lib → types`.** `src/hooks` and `src/lib` never import runtime code
from `src/components` (`scripts/check-layers.mjs` enforces it; `import type` is allowed). A hook that builds JSX
(option lists with icons, context-menu payloads) lives next to the component that uses it, not in `src/hooks`.

## Git

- Branch per change; conventional commits (`refactor(tasks): split TaskDetailDrawer`).
- One commit per domain or per file for refactors, so a bad split can be reverted alone.
