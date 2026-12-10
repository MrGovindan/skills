# Troubleshooting

## `effect-tsgo patch` refuses / "unsupported version"
`@effect/tsgo` only patches the TypeScript, oxlint and oxlint-tsgolint versions listed in its README
("Supported Package Versions"). The scaffold pins to that table, but a later `<pm> update` can break it.
Fix: read `node_modules/@effect/tsgo/README.md`, then pin exact versions:
`pnpm add -w -D -E typescript@<v> oxlint@<v> oxlint-tsgolint@<v>` (bun: `bun add -d -E ...`), then `<pm> install`.

## Patching isn't possible (pnpm global virtual store, Yarn PnP, Nix, read-only node_modules)
Use the unpatched runners instead of `patch`:
- typecheck: `effect-tsgo tsc --noEmit -p .`
- lint: `effect-tsgo oxlint --type-aware --disable-nested-config`
Update the package scripts and lint-staged commands accordingly and drop `effect-tsgo patch` from `prepare`.

## oxlint: "Failed to load JS plugin: @effect/oxc/oxlint" (or other errors under `repos/`)
oxlint picked up the vendored repo's own `.oxlintrc.json`. Always run oxlint with `--disable-nested-config`
(the generated scripts and lint-staged config already do).

## No Effect diagnostics in the editor
- Select the workspace TypeScript version ("TypeScript: Select TypeScript Version" → "Use Workspace Version").
- With the oxlint add-on, LSP diagnostics are intentionally off (`diagnostics: false`); they appear through the
  oxc extension (`oxc.typeAware: true` in `.vscode/settings.json`).
- Re-run `<pm> install` so `prepare` re-applies the patch after dependency changes.

## Husky hooks don't run
`git config core.hooksPath` must print `.husky/_`. Run `<pm> run prepare`. Don't set `HUSKY=0` during install.

## A new version breaks the pin
Catalog and tooling versions are exact. Bump them deliberately: edit the catalog (`pnpm-workspace.yaml` or `workspaces.catalog`),
`<pm> install`, `<pm> run check`, and move `repos/effect` in the same change when `effect` changes.

## Bun server: `EAFNOSUPPORT ... listen`
IPv6 unavailable. The template defaults `HOST` to `0.0.0.0`; set `HOST=127.0.0.1` if needed.
Note `Config.Wrap` fields must be `Config` values (`Config.succeed("x")`), not plain strings — a plain string
causes a stack overflow in `Config.unwrap`.

## `experimental-api-usage` / `experimentalApiUsage` errors on `effect/ui`
Since `effect` 4.2.1, Effect UI is marked `@stability experimental`, and the strict rules reject experimental APIs.
The scaffold allows it in the frontend only, through the Effect plugin options in `tsconfig.base.json`:
```json
"overrides": [{ "include": ["packages/frontend/src/**/*.ts"], "options": { "allowedExperimentalApis": ["effect/ui"] } }]
```
Both `tsc` and oxlint read it. If a project scaffolded earlier fails on this, run `<pm> run effect:rules` (after
copying the new `scripts/effect-rules.mjs`) or add the entry by hand. Prefer this over turning
`effecttsgo/experimental-api-usage` off for the package, which would also allow other experimental APIs.

## Allow only some unstable APIs
In `tsconfig.base.json` plugin options:
```json
"diagnosticSeverity": { "unstableApiUsage": "error", ... },
"allowedUnstableApis": ["effect/http", "effect/http-api", "effect/ui", "@effect/platform-node"]
```
An entry permits that module subtree; `module#export` permits a single export. In `.oxlintrc.json` set
`"effecttsgo/unstable-api-usage": "error"`. Rerunning `effect:rules` turns it back off — edit
`OFF` in `scripts/effect-rules.mjs` if this should stick.

## Updating the vendored repo
`repos/effect` is a squashed `git subtree`. `<pm> run effect:vendor <version>` (`scripts/update-effect-repo.sh`) shallow-fetches the
previous split commit and the new tag, then `git subtree merge --squash`es. It needs a clean working tree. If the
shallow fetch is refused, fall back to `git subtree pull --prefix repos/effect https://github.com/Effect-TS/effect.git effect@<v> --squash`.

## Effect API doesn't exist / wrong import path
v4 moved modules: HTTP is `effect/http`, HttpApi is `effect/http-api`, UI is `effect/ui` + `effect/ui/html`,
services use `Context.Service`. Search `repos/effect/ai-docs/src` and `repos/effect/packages/effect/src` rather than guessing.
