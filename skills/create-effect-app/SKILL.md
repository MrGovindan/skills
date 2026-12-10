---
name: create-effect-app
description: "Scaffold a new full-stack Effect v4 TypeScript monorepo (pnpm or bun workspaces: api, backend, optional Effect UI frontend) with oxlint, oxfmt, husky, lint-staged, strict Effect LSP rules and a vendored Effect repo for agent guidance. Use when the user wants to create, bootstrap or set up a new Effect app or Effect monorepo."
---

# Create Effect app

Creates a workspace monorepo:

| Package | Contents |
|---|---|
| `packages/api` | Schemas + `HttpApi` contract (shared, no server code) |
| `packages/backend` | `HttpApiBuilder` handlers, `@effect/platform-node` (pnpm) or `@effect/platform-bun` (bun) server, `@effect/vitest` test |
| `packages/frontend` | *Only if opted in.* Effect UI (`effect/ui`, ships inside `effect` ≥ 4.2) on Vite, typed `HttpApiClient`, `/api` proxied to the backend |

Plus: TypeScript 7 + Effect LSP (`@effect/tsgo`) with a **strict** rule set that **allows unstable APIs**, oxlint (correctness/suspicious/pedantic/perf as errors, `--deny-warnings`), oxfmt (no semicolons, single quotes, width 120), husky + lint-staged (format → lint → typecheck → test), exact versions shared through a workspace **catalog**, `repos/effect` (squashed `git subtree` at the installed `effect` tag, read-only), and agent docs: `AGENTS.md` (+ `CLAUDE.md` → `@AGENTS.md`), `CODING_STANDARDS.md`, `GLOSSARY.md`.

`templates/CODING_STANDARDS.md` holds the review standards every generated project starts with: readability first, Effect idioms, typed errors, `Option` over `undefined`, integration tests first, naming and single source of truth. Projects adapt it to their domain.

All the mechanics live in `scripts/scaffold.mjs`; your job is to gather answers, run it, verify, and report.

## 1. Detect the package manager (no prompt if it can be inferred)

```sh
sh <skill-dir>/scripts/detect-pm.sh <target-dir>
```

- `pnpm` / `bun` → use it, don't ask. Mention which one and why in one line (e.g. "only bun is installed").
- `ask` → both installed, nothing disambiguates → include the PM question below.
- `none` → tell the user neither is installed and ask which to install (`npm i -g pnpm` or `curl -fsSL https://bun.sh/install | bash`). Don't continue until one exists.

The user can always override by saying which one they want.

## 2. Ask the remaining questions in ONE prompt

Use AskUserQuestion (or plain text if unavailable). Skip any question the user already answered in their request.

1. **App name / directory** — only if not given. Lowercase kebab-case; it becomes the `@<name>/*` workspace scope.
2. **Effect UI frontend?** — "Yes, add `packages/frontend` with Effect UI" / "No, backend + api only". Effect UI is in public preview and its APIs are `@stability experimental`; this setup allows `effect/ui` in `packages/frontend/src` only.
3. **Package manager** — only when detect-pm printed `ask`: pnpm / bun.
4. **Effect oxlint add-on (highly recommended)** — label the first option "Yes (Recommended)". Explain: runs the Effect LSP rules inside oxlint's type-aware linting (`@effect/tsgo` strict preset + `oxlint-tsgolint`), so Effect rules run in lint-staged and the oxc editor extension and aren't reported twice. Without it, the same strict rules are enforced through `tsc` (the patched TypeScript) instead.

## 3. Run the scaffold

Requires Node ≥ 22.18 (pnpm path; type-stripping for `node src/main.ts`) or Bun, plus git and network access to npm and GitHub.

```sh
node <skill-dir>/scripts/scaffold.mjs --dir <target-dir> --pm <pnpm|bun> [--name <name>] [--ui] [--effect-lint]
# (bun-only machines: `bun <skill-dir>/scripts/scaffold.mjs ...`)
```

What it does, in order:
1. Resolves exact latest versions (`pnpm view` / `bun info`) for `effect`, the platform package, vitest, `@effect/vitest`, `@types/*`, vite, oxfmt, husky, lint-staged.
2. `git init` + an empty `chore: init` commit, then shallow-fetches tag `effect@<version>` and `git subtree add --squash`es it into `repos/effect` (two commits).
3. Writes root config, the packages (deps as `catalog:`), `AGENTS.md`, `CLAUDE.md`, `CODING_STANDARDS.md`, `GLOSSARY.md`, README, `.vscode/`, and `scripts/effect-rules.mjs` + `scripts/update-effect-repo.sh`.
4. Installs `@effect/tsgo`, reads its **Supported Package Versions** table and pins `typescript`, `oxlint` and `oxlint-tsgolint` to the newest stable supported versions (the patch refuses others). Installs the rest exact (`-E`).
5. Adds `prepare: effect-tsgo patch [--oxlint] && husky`, reinstalls (patches TS/oxlint, installs hooks), applies the rule set, formats with oxfmt.

Flags: `--skip-install`, `--skip-vendor`, `--force` (non-empty dir). The script exits non-zero on failure — read the output, fix the cause, and rerun with `--force` into a clean directory rather than patching by hand.

## 4. Verify (do not skip)

In the new project:

```sh
<pm> run check      # oxfmt --check, oxlint, tsc and vitest in every package
git add -A && git commit -m "chore: scaffold Effect app"   # exercises husky + lint-staged
```

Then prove the strict rules bite: add `packages/api/src/probe.ts` containing `import { Effect } from "effect"` and a top-level `Effect.log("x")`; `<pm> run lint` (add-on) or `<pm> run typecheck` (no add-on) must report `floatingEffect`. Delete the file.

Optionally smoke-test the server: `PORT=3000 <node|bun> packages/backend/src/main.ts` and `curl localhost:3000/api/greeting/World` → `{"message":"Hello, World!"}`. API docs at `/api/docs`.

If something fails, check `references/troubleshooting.md` before improvising.

## 5. Report

Keep it short: where the project is, the PM/runtime and why, whether Effect UI and the oxlint add-on are on, the commands (`dev`, `check`, `test`), and two reminders:
- `repos/effect` is committed (squashed subtree); bump it with `<pm> run effect:vendor <version>` in the same change as an `effect` upgrade.
- Fill in `GLOSSARY.md` and adapt `CODING_STANDARDS.md` to the domain.
- In VS Code/Cursor choose **"Use Workspace Version"** of TypeScript so the Effect LSP loads; install the recommended extensions (oxc, Effect devtools, TS native preview).

## Rule set (what "strict but unstable allowed" means)

`scripts/effect-rules.mjs` reads the installed `@effect/tsgo`, so it tracks new rules automatically (`<pm> run effect:rules` after upgrading):

- **LSP (`tsconfig.base.json`)**: every diagnostic that is on by default → `"error"`; `unstableApiUsage: "off"`; `ignoreEffectSuggestionsInTscExitCode: false`; with a frontend, an `overrides` entry allowing `effect/ui` in `packages/frontend/src`. With the add-on, `diagnostics: false` so editor/tsc don't duplicate oxlint.
- **Oxlint (add-on only)**: extends `@effect/tsgo/oxlint-presets/strict.json` (all default-on rules as errors), `effecttsgo/unstable-api-usage: off`, and per-file overrides (tests may `Effect.provide`; scripts/config files may use Node globals; Effect UI files skip `missing-pipeable-signature`).
- **Oxlint (always)**: `correctness`, `suspicious`, `pedantic`, `perf` as errors with `--deny-warnings`. Off: `require-yield` (Effect generators), `max-classes-per-file`, `no-redeclare` (schema const + type share a name), `prefer-readonly-parameter-types` (Effect's HttpApi handlers and Effect UI `$`/`h` callbacks take mutable framework types; turn it back on with an `allow` list of those types if wanted).
- `experimentalApiUsage` stays an error, except that with a frontend the plugin's `overrides` allow `effect/ui` (`allowedExperimentalApis`) in `packages/frontend/src/**/*.ts`. Effect UI has been `@stability experimental` since `effect` 4.2.1; the override lives in the LSP plugin options, so both `tsc` and oxlint honour it, and an `effect/ui` import anywhere else still fails. Maintainer rules stay off (as in the strict preset).
- To allow only specific unstable modules instead of all, set `unstableApiUsage` back to `"error"` and list modules in the plugin's `allowedUnstableApis` (e.g. `["effect/http", "effect/http-api", "effect/ui"]`). See `references/troubleshooting.md`.

## Changing the defaults

If the user asks for variations, edit the generated project after scaffolding rather than the script: e.g. add packages under `packages/*` (copy `packages/api`'s `package.json`/`tsconfig.json` shape: `exports: { ".": "./src/index.ts" }`, `typecheck: tsc --noEmit -p .`), switch the backend runtime by swapping the platform package and `main.ts`, or relax individual rules in `.oxlintrc.json` / the plugin's `diagnosticSeverity`. Always look up Effect APIs in `repos/effect` (LLMS.md, `ai-docs/src/*`, `packages/*/src`) before writing Effect code — v4 moved many modules (e.g. `effect/http`, `effect/http-api`, `effect/ui`, `Context.Service`).
