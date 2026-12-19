# eay-workspace: working rules

React 19 + Vite + Tauri v2 desktop client for eay-core. Layout, data flow and the full convention list live in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); read it before adding a file. This page holds the rules every change must pass.

## Checks (run before every commit)

```sh
npm run lint   # tsc --noEmit + file-size check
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
2. **The original file keeps its path and its exports**, so no caller changes. It becomes the shell that composes the pieces.
3. **Props stay explicit.** Pass what a child needs; don't introduce a context or a store just to avoid props.
4. Don't create barrels (`index.ts`) or folders-per-component; the domain folders stay flat.
5. Existing `*.test.tsx` files must pass unchanged. If a test needs edits after a split, the split changed behavior.
6. Keep `aria-*` labels, `data-testid`s, class names and DOM order exactly as they were.

## Git

- Branch per change; conventional commits (`refactor(tasks): split TaskDetailDrawer`).
- One commit per domain or per file for refactors, so a bad split can be reverted alone.
