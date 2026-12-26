# Agent Development Guidelines (`hbc`)

16x16 Multi-Faction Reversi Engine. Universal CLI, `.npmrc`, CI, and Git guardrails come from `common-modern-tools`.

## 1. Architecture Map

- `src/engine/`: Headless 16x16 Reversi engine, Fog of War & Zod validation
- `src/fx/`: Web Audio synthesizers & event choreography
- `src/ui/`: Modular vanilla DOM views, native `<dialog>` & `[popover]`
- `src/styles/`: Layered modern CSS (`@layer`, `color-mix`, `@container`)
- `src/app.js` + `src/app/`: Game controller, state loop, and match telemetry
- `test/e2e/`: Pure `node:test` + Playwright headless Chromium smoke tests
- `.agents/rules/`: Domain rules (`engine`, `ui-styling`, `localization`)

## 2. Core Invariants

- **Headless Engine**: Zero DOM, Canvas, or browser API dependencies inside `src/engine/`; tested headlessly via `node --test`.
- **Pure State Transitions**: `dispatch(state, action)` is pure and deterministic, returning `{ nextState, events }`.
- **Fog of War & Validation**: Hidden skills (`WALL`, `BOMB`, `COUNTER`, unrevealed `PIERCE`) stay confidential via `sanitizeForViewer`; previews & AI operate on sanitized states. Validate external notations/JSON with Zod (`src/engine/replay.js`).
- **Vanilla JS & Modern CSS**: Runtime `dependencies` contains only `zod`. Build UI with modular vanilla ESM DOM (`src/ui/`, zero `innerHTML`), native `<dialog>`, `[popover="manual"]`, semantic HTML (`<progress>`, `<output>`, `<dl>`, `<ol>`), and layered modern CSS (`src/global.css`, `src/styles/*.css`).
- **Toolchain**: Plain Vite 8 (zero plugins), `node:test` + `node:assert/strict`, Playwright Chromium E2E, strict Oxlint (`.oxlintrc.json`: `correctness`, `suspicious`, `perf`, `pedantic`, `nursery` as errors; `npm run lint` also rejects inline disable comments), and default Prettier.
- **UI Localization**: All user-facing UI text and combat notifications must use Traditional Chinese (see `.agents/rules/localization.md`).

## 3. Shared Commands

- **Static Checks**: `npm run lint && npm run format:check` (fix: `npm run lint:fix && npm run format`)
- **Tests & Build**: `npm run test:unit`, `npm run build`, `npm run test:e2e` (against `vite preview` of `dist/`)
- **Full Gate (DoD)**: `npm run verify` (`lint`, `format:check`, `build`, `npm test`)
- **On-Demand Audits**: `actionlint` (workflow edits), `npm audit --omit=dev`
