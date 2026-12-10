#!/usr/bin/env node
// Scaffolds a full-stack Effect v4 monorepo.
//
//   node scaffold.mjs --dir ./my-app --pm pnpm|bun [--name my-app] [--ui] [--effect-lint]
//                     [--skip-install] [--skip-vendor] [--force]
//
// Runs under Node >= 22.18 or Bun. Order of work:
//   1. resolve exact versions (effect, platform, tooling)
//   2. git init + empty commit, vendor Effect-TS/effect into repos/effect as a squashed subtree
//   3. write files (catalog-pinned workspace deps, strict lint/format config, agent docs)
//   4. install @effect/tsgo, pin typescript/oxlint/oxlint-tsgolint to its supported versions, install the rest
//   5. apply the strict Effect rule set, format the tree
import { execFileSync } from "node:child_process"
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const templates = join(here, "..", "templates")

// ---------------------------------------------------------------- arguments
const argv = process.argv.slice(2)
const flag = (name) => argv.includes(`--${name}`)
const opt = (name) => {
  const i = argv.indexOf(`--${name}`)
  return i === -1 ? undefined : argv[i + 1]
}
const dir = resolve(opt("dir") ?? ".")
const name = (opt("name") ?? basename(dir)).toLowerCase().replace(/[^a-z0-9-]/g, "-")
const pm = opt("pm")
const ui = flag("ui")
const effectLint = flag("effect-lint")
const skipInstall = flag("skip-install")
const skipVendor = flag("skip-vendor")
const force = flag("force")

if (pm !== "pnpm" && pm !== "bun") fail("--pm must be pnpm or bun")
if (existsSync(dir) && readdirSync(dir).filter((f) => f !== ".git").length > 0 && !force) {
  fail(`${dir} is not empty (pass --force to scaffold into it anyway)`)
}

const scope = `@${name}`
const runtime = pm === "bun" ? "bun" : "node"
const run = pm === "bun" ? "bun run" : "pnpm run"
const exec = pm === "bun" ? "bunx" : "pnpm exec"
const recursive = pm === "bun" ? "bun run --filter './packages/*'" : "pnpm -r --filter './packages/*'"
const platform = runtime === "bun" ? "@effect/platform-bun" : "@effect/platform-node"
const serverModule = runtime === "bun" ? "BunHttpServer" : "NodeHttpServer"
const runtimeModule = runtime === "bun" ? "BunRuntime" : "NodeRuntime"
const runtimeTypes = runtime === "bun" ? "@types/bun" : "@types/node"
const prepare = `effect-tsgo patch${effectLint ? " --oxlint" : ""} && husky`

function fail(msg) {
  console.error(`scaffold: ${msg}`)
  process.exit(1)
}
function log(msg) {
  console.log(`\n▸ ${msg}`)
}
function sh(cmd, args, cwd = dir) {
  console.log(`  $ ${cmd} ${args.join(" ")}${cwd === dir ? "" : `   (in ${cwd.slice(dir.length + 1)})`}`)
  execFileSync(cmd, args, { cwd, stdio: "inherit" })
}
function capture(cmd, args, cwd = dir) {
  return execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()
}
function write(path, content) {
  const full = join(dir, path)
  mkdirSync(dirname(full), { recursive: true })
  writeFileSync(full, typeof content === "string" ? content : JSON.stringify(content, null, 2) + "\n")
}
const readJson = (path) => JSON.parse(readFileSync(join(dir, path), "utf8"))
const editJson = (path, f) => write(path, f(readJson(path)))
const template = (file) => readFileSync(join(templates, file), "utf8")

// ---------------------------------------------------------------- 1. versions
log("Resolving versions")
mkdirSync(dir, { recursive: true })
const latest = (pkg) => {
  const out = pm === "bun" ? capture("bun", ["info", pkg, "version"]) : capture("pnpm", ["view", pkg, "version"])
  return out.split("\n").pop().trim()
}
const catalog = {
  effect: latest("effect"),
  [platform]: latest(platform),
  "@effect/vitest": latest("@effect/vitest"),
  vitest: latest("vitest"),
  [runtimeTypes]: latest(runtimeTypes),
  ...(ui ? { vite: latest("vite") } : {}),
}
const tooling = {
  oxfmt: latest("oxfmt"),
  husky: latest("husky"),
  "lint-staged": latest("lint-staged"),
}
console.log(`  ${JSON.stringify({ ...catalog, ...tooling })}`)

// ---------------------------------------------------------------- 2. git + vendored effect
log(`Scaffolding ${name} (${pm}, ${runtime} runtime${ui ? ", Effect UI" : ""}${effectLint ? ", Effect oxlint add-on" : ""})`)
if (!existsSync(join(dir, ".git"))) sh("git", ["init", "-q", "-b", "main"])
const hasCommit = (() => {
  try {
    capture("git", ["rev-parse", "HEAD"])
    return true
  } catch {
    return false
  }
})()
if (!hasCommit) sh("git", ["commit", "-q", "--allow-empty", "--no-verify", "-m", "chore: init"])

if (!skipVendor && !existsSync(join(dir, "repos/effect"))) {
  log(`Vendoring Effect-TS/effect@${catalog.effect} into repos/effect (squashed subtree)`)
  const tag = `effect@${catalog.effect}`
  sh("git", ["fetch", "-q", "--depth", "1", "--no-tags", "https://github.com/Effect-TS/effect.git", `refs/tags/${tag}`])
  sh("git", ["subtree", "add", "--prefix", "repos/effect", "FETCH_HEAD", "--squash", "-m", `chore: vendor ${tag} into repos/effect`])
}

// ---------------------------------------------------------------- 3. root files
const rootPkg = {
  name,
  private: true,
  type: "module",
  packageManager: `${pm}@${capture(pm, ["--version"])}`,
  ...(pm === "bun" ? { workspaces: { packages: ["packages/*"], catalog } } : {}),
  scripts: {
    dev: pm === "bun" ? "bun run --parallel --filter './packages/*' dev" : "pnpm -r --parallel --filter './packages/*' dev",
    build: `${recursive} build`,
    test: `${recursive} test`,
    lint: "oxlint --deny-warnings --disable-nested-config",
    "lint:fix": "oxlint --fix --deny-warnings --disable-nested-config",
    format: "oxfmt",
    "format:check": "oxfmt --check",
    typecheck: `${recursive} typecheck`,
    check: `${run} format:check && ${run} lint && ${run} typecheck && ${run} test`,
    "effect:rules": `${runtime} scripts/effect-rules.mjs`,
    "effect:vendor": "sh scripts/update-effect-repo.sh",
  },
}
write("package.json", rootPkg)
if (pm === "pnpm") {
  write(
    "pnpm-workspace.yaml",
    `packages:\n  - packages/*\n\ncatalog:\n${Object.entries(catalog)
      .map(([k, v]) => `  "${k}": ${v}`)
      .join("\n")}\n`,
  )
}

write(".gitignore", ["node_modules", "dist", "*.tsbuildinfo", ".env", ".env.*", "!.env.example", ".DS_Store", "coverage", ""].join("\n"))

write("tsconfig.base.json", {
  $schema: "./node_modules/@effect/tsgo/schema.json",
  compilerOptions: {
    target: "ESNext",
    lib: ["ESNext"],
    module: "Preserve",
    moduleResolution: "bundler",
    moduleDetection: "force",
    allowImportingTsExtensions: true,
    verbatimModuleSyntax: true,
    erasableSyntaxOnly: true,
    noEmit: true,
    strict: true,
    exactOptionalPropertyTypes: true,
    noUncheckedIndexedAccess: true,
    noImplicitOverride: true,
    noImplicitReturns: true,
    noFallthroughCasesInSwitch: true,
    noUnusedLocals: true,
    noUnusedParameters: true,
    skipLibCheck: true,
    types: [],
    plugins: [{ name: "@effect/language-service" }],
  },
})

// Effect rules are layered on by scripts/effect-rules.mjs.
write(".oxlintrc.json", {
  $schema: "./node_modules/oxlint/configuration_schema.json",
  plugins: ["eslint", "typescript", "unicorn", "oxc", "import", "promise", "node"],
  categories: { correctness: "error", suspicious: "error", pedantic: "error", perf: "error" },
  rules: {
    "eslint/max-classes-per-file": "off",
    "eslint/no-redeclare": "off",
    "eslint/require-yield": "off",
    // Effect's framework callbacks (HttpApi handlers, Effect UI \`$\` and \`h\`) take mutable types you can't change.
    "typescript/prefer-readonly-parameter-types": "off",
  },
  overrides: effectLint ? effectOverrides() : [],
  env: { builtin: true },
  ignorePatterns: ["repos/**", "**/dist/**", "**/node_modules/**", "scripts/**/*.mjs"],
})
write(".oxfmtrc.json", {
  $schema: "./node_modules/oxfmt/configuration_schema.json",
  printWidth: 120,
  semi: false,
  singleQuote: true,
  ignorePatterns: ["repos/**", "**/dist/**", "pnpm-lock.yaml", "bun.lock"],
})

write(
  "lint-staged.config.ts",
  `// The type check and tests take no file arguments: a staged change can break an unstaged file that imports it.
export default {
  '*.{ts,mts,cts,js,mjs,cjs}': [
    'oxfmt --no-error-on-unmatched-pattern',
    'oxlint --fix --deny-warnings --disable-nested-config --no-error-on-unmatched-pattern',
    () => '${run} typecheck',
    () => '${run} test',
  ],
  '*.{json,jsonc,md,yml,yaml,css,html,toml}': 'oxfmt --no-error-on-unmatched-pattern',
}
`,
)
write(".husky/pre-commit", `${exec} lint-staged\n`)
chmodSync(join(dir, ".husky/pre-commit"), 0o755)

write("scripts/effect-rules.mjs", readFileSync(join(here, "effect-rules.mjs"), "utf8"))
write("scripts/update-effect-repo.sh", template("update-effect-repo.sh"))
chmodSync(join(dir, "scripts/update-effect-repo.sh"), 0o755)

write(".vscode/settings.json", {
  "typescript.tsdk": "node_modules/typescript/lib",
  "typescript.enablePromptUseWorkspaceTsdk": true,
  "js/ts.experimental.useTsgo": true,
  "editor.defaultFormatter": "oxc.oxc-vscode",
  "editor.formatOnSave": true,
  "oxc.typeAware": effectLint,
})
write(".vscode/extensions.json", {
  recommendations: ["oxc.oxc-vscode", "effectful-tech.effect-vscode", "typescriptteam.native-preview"],
})

// ---------------------------------------------------------------- packages
const pkgJson = (short, extra) => ({ name: `${scope}/${short}`, version: "0.0.0", private: true, type: "module", ...extra })
const pkgTsconfig = (extra = {}) => ({
  extends: "../../tsconfig.base.json",
  include: ["src", "test", ...(extra.include ?? [])],
  compilerOptions: extra.compilerOptions ?? {},
})
const testScript = "vitest run --passWithNoTests"
const testDeps = { "@effect/vitest": "catalog:", vitest: "catalog:" }

write(
  "packages/api/package.json",
  pkgJson("api", {
    exports: { ".": "./src/index.ts" },
    scripts: { typecheck: "tsc --noEmit -p .", test: testScript },
    dependencies: { effect: "catalog:" },
    devDependencies: testDeps,
  }),
)
write("packages/api/tsconfig.json", pkgTsconfig())
write("packages/api/src/index.ts", `export * from "./Api.ts"\nexport * from "./Greeting.ts"\n`)
write(
  "packages/api/src/Greeting.ts",
  `import { Schema } from "effect"

export const Greeting = Schema.Struct({
  message: Schema.String,
})
export type Greeting = typeof Greeting.Type
`,
)
write(
  "packages/api/src/Api.ts",
  `import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api"
import { Greeting } from "./Greeting.ts"

export class SystemApi extends HttpApiGroup.make("system", { topLevel: true })
  .add(HttpApiEndpoint.get("health", "/health", { success: HttpApiSchema.NoContent }))
  .prefix("/api") {}

export class GreetingApi extends HttpApiGroup.make("greeting")
  .add(
    HttpApiEndpoint.get("greet", "/greeting/:name", {
      params: { name: Schema.String },
      success: Greeting,
    }),
  )
  .prefix("/api") {}

export class Api extends HttpApi.make("api").add(SystemApi).add(GreetingApi) {}
`,
)

write(
  "packages/backend/package.json",
  pkgJson("backend", {
    scripts: {
      dev: runtime === "bun" ? "bun --watch src/main.ts" : "node --watch src/main.ts",
      start: runtime === "bun" ? "bun src/main.ts" : "node src/main.ts",
      typecheck: "tsc --noEmit -p .",
      test: testScript,
    },
    dependencies: { [`${scope}/api`]: "workspace:*", effect: "catalog:", [platform]: "catalog:" },
    devDependencies: { ...testDeps, [runtimeTypes]: "catalog:" },
  }),
)
write("packages/backend/tsconfig.json", pkgTsconfig({ compilerOptions: { types: [runtime] } }))
write(
  "packages/backend/src/Greeting.ts",
  `import { Api } from "${scope}/api"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

export const SystemHandlers = HttpApiBuilder.group(Api, "system", (handlers) =>
  handlers.handle("health", () => Effect.void),
)

export const GreetingHandlers = HttpApiBuilder.group(Api, "greeting", (handlers) =>
  handlers.handle("greet", ({ params }) => Effect.succeed({ message: \`Hello, \${params.name}!\` })),
)
`,
)
write(
  "packages/backend/src/Server.ts",
  `import { Api } from "${scope}/api"
import { Layer } from "effect"
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api"
import { GreetingHandlers, SystemHandlers } from "./Greeting.ts"

export const ApiRoutes = HttpApiBuilder.layer(Api, { openapiPath: "/api/openapi.json" }).pipe(
  Layer.provide([SystemHandlers, GreetingHandlers]),
)

export const AllRoutes = Layer.mergeAll(ApiRoutes, HttpApiScalar.layer(Api, { path: "/api/docs" }))
`,
)
write(
  "packages/backend/src/main.ts",
  runtime === "bun"
    ? `import { BunHttpServer, BunRuntime } from "@effect/platform-bun"
import { Config, Layer } from "effect"
import { HttpRouter } from "effect/http"
import { AllRoutes } from "./Server.ts"

const ServerConfig = {
  port: Config.Port("PORT").pipe(Config.withDefault(3000)),
  hostname: Config.String("HOST").pipe(Config.withDefault("0.0.0.0")),
}

const HttpLive = HttpRouter.serve(AllRoutes).pipe(Layer.provide(BunHttpServer.layerConfig(ServerConfig)))

BunRuntime.runMain(Layer.launch(HttpLive))
`
    : `import { NodeHttpServer, NodeRuntime } from "@effect/platform-node"
import { Config, Layer } from "effect"
import { HttpRouter } from "effect/http"
import { createServer } from "node:http"
import { AllRoutes } from "./Server.ts"

const ServerConfig = {
  port: Config.Port("PORT").pipe(Config.withDefault(3000)),
}

const HttpLive = HttpRouter.serve(AllRoutes).pipe(Layer.provide(NodeHttpServer.layerConfig(createServer, ServerConfig)))

NodeRuntime.runMain(Layer.launch(HttpLive))
`,
)
write(
  "packages/backend/test/Greeting.test.ts",
  `import { assert, layer } from "@effect/vitest"
import { Api } from "${scope}/api"
import { Effect, Layer } from "effect"
import { HttpServer } from "effect/http"
import { HttpApiTest } from "effect/http-api"
import { GreetingHandlers } from "../src/Greeting.ts"

const makeClient = HttpApiTest.groups(Api, ["greeting"])

layer(Layer.mergeAll(GreetingHandlers, HttpServer.layerServices))("greeting", (it) => {
  it.effect("a name is greeted by name", () =>
    Effect.gen(function* () {
      const client = yield* makeClient
      const greeting = yield* client.greeting.greet({ params: { name: "Effect" } })
      assert.strictEqual(greeting.message, "Hello, Effect!")
    }),
  )
})
`,
)

if (ui) {
  write(
    "packages/frontend/package.json",
    pkgJson("frontend", {
      scripts: {
        dev: "vite",
        build: "vite build",
        preview: "vite preview",
        typecheck: "tsc --noEmit -p .",
        test: testScript,
      },
      dependencies: { [`${scope}/api`]: "workspace:*", effect: "catalog:" },
      devDependencies: { ...testDeps, vite: "catalog:" },
    }),
  )
  write(
    "packages/frontend/tsconfig.json",
    pkgTsconfig({
      include: ["vite.config.ts"],
      compilerOptions: { lib: ["ESNext", "DOM", "DOM.Iterable"], types: ["vite/client"] },
    }),
  )
  write(
    "packages/frontend/vite.config.ts",
    `import { defineConfig } from "vite"

export default defineConfig({
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:3000" },
  },
})
`,
  )
  write(
    "packages/frontend/index.html",
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${name}</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`,
  )
  write(
    "packages/frontend/src/ApiClient.ts",
    `import { Api } from "${scope}/api"
import { Context, Effect, Layer } from "effect"
import { HttpApiClient } from "effect/http-api"

export class ApiClient extends Context.Service<ApiClient, HttpApiClient.ForApi<typeof Api>>()("frontend/ApiClient") {
  static readonly layer = Layer.effect(
    ApiClient,
    Effect.suspend(() => HttpApiClient.make(Api, { baseUrl: globalThis.location.origin })),
  )
}
`,
  )
  write(
    "packages/frontend/src/Greeter.ts",
    `import { Effect, Option, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ApiClient } from "./ApiClient.ts"

const GreeterMessage = UiSchema.TaggedEnum({
  UpdatedName: { name: Schema.String },
  SubmittedForm: {},
  SucceededGreet: { message: Schema.String },
  FailedGreet: { reason: Schema.String },
})

class Greet extends Command.Service<Greet>()("frontend/Greet", {
  args: { name: Schema.String },
  success: GreeterMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient
      return ({ name }) =>
        api.greeting.greet({ params: { name } }).pipe(
          Effect.match({
            onSuccess: ({ message }) => GreeterMessage.SucceededGreet({ message }),
            onFailure: (error) => GreeterMessage.FailedGreet({ reason: String(error) }),
          }),
        )
    }),
  )
}

export const Greeter = Html.component({
  name: "Greeter",
  model: Schema.Struct({
    name: Schema.String,
    maybeGreeting: Schema.Option(Schema.String),
    maybeError: Schema.Option(Schema.String),
  }),
  message: GreeterMessage,
}).make({
  init: () => ({ name: "Effect", maybeGreeting: Option.none(), maybeError: Option.none() }),
  update: {
    UpdatedName: ($, { name }) => $.evolve({ name }),
    SubmittedForm: ($) => $.evolve({ maybeError: Option.none() }).run(Greet.make({ name: $.model.name })),
    SucceededGreet: ($, { message }) => $.evolve({ maybeGreeting: Option.some(message) }),
    FailedGreet: ($, { reason }) => $.evolve({ maybeError: Option.some(reason) }),
  },
  view: (h, model) =>
    h.main.children(
      h.h1.children("${name}"),
      h.form.on("submit", GreeterMessage.SubmittedForm()).children(
        h.input.value(model.name).on("input", ({ value }) => GreeterMessage.UpdatedName({ name: value })),
        h.button.disabled(h.isRunning(Greet)).children("Greet"),
      ),
      Option.getOrNull(Option.map(model.maybeGreeting, (greeting) => h.p.children(greeting))),
      Option.getOrNull(Option.map(model.maybeError, (error) => h.p.attr("role", "alert").children(error))),
    ),
}).pipe(Component.provide(Greet.layer))
`,
  )
  write(
    "packages/frontend/src/main.ts",
    `import { Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { BrowserHost } from "effect/ui/html"
import { ApiClient } from "./ApiClient.ts"
import { Greeter } from "./Greeter.ts"

export const Main = Layer.suspend(() => BrowserHost.mount(Greeter, {}, document.querySelector<HTMLElement>("#app")!)).pipe(
  Layer.provide(ApiClient.layer),
  Layer.provide(FetchHttpClient.layer),
)

Layer.launch(Main).pipe(Effect.runFork)
`,
  )
}

// ---------------------------------------------------------------- agent docs
write("AGENTS.md", agentsMd())
write("CLAUDE.md", "@AGENTS.md\n")
write("CODING_STANDARDS.md", template("CODING_STANDARDS.md"))
write("GLOSSARY.md", template("GLOSSARY.md"))
write("README.md", readmeMd())

// ---------------------------------------------------------------- 4. install
if (skipInstall) {
  editJson("package.json", (p) => ({ ...p, scripts: { prepare, ...p.scripts } }))
} else {
  const addRootExact = (deps) =>
    pm === "bun" ? sh("bun", ["add", "-d", "--exact", ...deps]) : sh("pnpm", ["add", "-w", "-D", "-E", ...deps])

  log("Installing @effect/tsgo to read its supported tool versions")
  addRootExact([`@effect/tsgo@${latest("@effect/tsgo")}`])
  const supported = supportedVersions()
  console.log(`  supported: ${JSON.stringify(supported)}`)

  log("Installing root tooling and workspace dependencies")
  addRootExact([
    `typescript@${supported.typescript ?? latest("typescript")}`,
    `oxlint@${supported.oxlint ?? latest("oxlint")}`,
    ...(effectLint ? [`oxlint-tsgolint@${supported["oxlint-tsgolint"] ?? latest("oxlint-tsgolint")}`] : []),
    ...Object.entries(tooling).map(([k, v]) => `${k}@${v}`),
  ])

  log("Wiring prepare script (Effect patch + husky)")
  editJson("package.json", (p) => ({ ...p, scripts: { prepare, ...p.scripts } }))
  sh(pm, ["install"])

  // ---------------------------------------------------------------- 5. rules + format
  sh(runtime, ["scripts/effect-rules.mjs"])
  log("Formatting")
  sh(pm === "bun" ? "bunx" : "pnpm", pm === "bun" ? ["oxfmt"] : ["exec", "oxfmt"])
}

log("Done")
console.log(`  cd ${dir} && ${run} check`)

// ---------------------------------------------------------------- helpers
function supportedVersions() {
  const readme = readFileSync(join(dir, "node_modules/@effect/tsgo/README.md"), "utf8")
  const out = {}
  const byVersion = (a, b) => {
    const pa = a.split(".").map(Number)
    const pb = b.split(".").map(Number)
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0)
    return 0
  }
  for (const [component, key] of [
    ["TypeScript", "typescript"],
    ["Oxlint", "oxlint"],
    ["oxlint-tsgolint", "oxlint-tsgolint"],
  ]) {
    const row = readme.split("\n").find((l) => l.startsWith(`| ${component} |`))
    if (!row) continue
    const stable = [...row.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((v) => !v.includes("-"))
    stable.sort(byVersion)
    if (stable.length) out[key] = stable[stable.length - 1]
  }
  return out
}

function effectOverrides() {
  return [
    {
      files: ["**/*.test.ts"],
      rules: {
        "effecttsgo/strict-effect-provide": "off",
        "effecttsgo/schema-sync": "off",
        "effecttsgo/global-random": "off",
        "effecttsgo/missing-pipeable-signature": "off",
      },
    },
    ...(ui ? [{ files: ["packages/frontend/src/**/*.ts"], rules: { "effecttsgo/missing-pipeable-signature": "off" } }] : []),
    {
      files: ["scripts/**", "**/vite.config.ts", "**/vitest.config.ts", "lint-staged.config.ts"],
      rules: {
        "effecttsgo/async-function": "off",
        "effecttsgo/global-console": "off",
        "effecttsgo/global-date": "off",
        "effecttsgo/node-builtin-import": "off",
        "effecttsgo/process-env": "off",
      },
    },
  ]
}

function agentsMd() {
  return `# ${name}

Full-stack Effect v4 monorepo: ${pm} workspaces, ${runtime} runtime${ui ? ", Effect UI frontend" : ""}.

Read \`CODING_STANDARDS.md\` before writing or reviewing code, and use the terms in \`GLOSSARY.md\`.

## Commands

\`${run} check\` runs oxfmt check, oxlint (with the Effect rules), type check and tests. A change is done when it passes.

| | |
|---|---|
| \`${run} dev\` | backend${ui ? " (:3000) and frontend (:5173, proxies \`/api\`)" : " on :3000"} in watch mode |
| \`${run} test\` | vitest in every package |
| \`${run} lint:fix\` / \`${run} format\` | auto-fix |
| \`${run} effect:rules\` | reapply the strict Effect rules after upgrading \`@effect/tsgo\` |
| \`${run} effect:vendor [version]\` | move \`repos/effect\` to the installed (or given) \`effect\` version |

Format with oxfmt and nothing else. The pre-commit hook (husky + lint-staged) runs format, lint, type check and tests; don't bypass it with \`--no-verify\`.

## Layout

- \`packages/api\` (\`${scope}/api\`): schemas and the \`HttpApi\` contract. No server or browser code; both sides import it.
- \`packages/backend\` (\`${scope}/backend\`): \`HttpApiBuilder\` handlers served by \`${platform}\`.${ui ? `
- \`packages/frontend\` (\`${scope}/frontend\`): Effect UI (\`effect/ui\`, \`effect/ui/html\`) on Vite, calling the backend through a typed \`HttpApiClient\`.` : ""}

Workspace packages export \`src/*.ts\` directly; nothing is built between them. Shared dependency versions live in the workspace catalog (${pm === "bun" ? "\`workspaces.catalog\` in \`package.json\`" : "\`pnpm-workspace.yaml\`"}); packages reference them as \`catalog:\`.

## Effect

Load the \`effect\` skill if one is available. For API lookups, read \`repos/effect\` (the source, tests, \`LLMS.md\` and \`ai-docs/src/\`) and trust it over what you remember from v3. Useful entry points:

- \`LLMS.md\`: house style (\`Effect.gen\`, \`Effect.fn\`, services, layers, errors)
- \`ai-docs/src/01_effect\` core · \`09_testing\` \`@effect/vitest\` · \`50_http-client\` · \`51_http-server\` HttpApi${ui ? " · `90_ui` Effect UI" : ""}
- \`packages/effect/src/\` and \`packages/platform/${runtime}/src/\` for signatures

Lint is strict: every default-on Effect diagnostic is an error${effectLint ? " (oxlint, @effect/tsgo strict preset)" : " (reported by \`tsc\` through the Effect language service)"}. \`unstableApiUsage\` is off on purpose: Effect v4 marks most of its public API unstable, and this project builds on it.${ui ? " Effect UI is marked experimental, so \`tsconfig.base.json\` allows \`effect/ui\` (\`allowedExperimentalApis\`) in \`packages/frontend/src\` only; other experimental APIs stay errors." : ""} Fix diagnostics rather than silencing them; a per-file override in \`.oxlintrc.json\` needs a reason the reviewer would accept.

## Vendored source

\`repos/effect\` is a squashed \`git subtree\` of https://github.com/Effect-TS/effect, vendored for reading only: never import from it. It sits outside lint, format, type check and tests. It follows the \`effect\` version in the catalog, so a bump moves the subtree in the same change: \`${run} effect:vendor <version>\`.

## Deviations

When you find code that breaks \`CODING_STANDARDS.md\`, or a gap or deliberate skip you did not fix (including ones subagents and reviewers report), file an issue for it without asking, as the Deviations section there describes. If the repo is on GitHub, use the \`gh\` CLI. Give the place, the standard and the fix. Label it \`ready-for-agent\` when the fix is clear and needs no decision, and \`needs-triage\` when a human has to decide first. File clear fixes and open decisions as separate issues, check open issues first to avoid duplicates, and don't file one for anything you fixed in the same change. List the issue numbers in your final summary.
`
}

function readmeMd() {
  return `# ${name}

Full-stack [Effect](https://effect.website) app.

\`\`\`sh
${pm} install
${run} dev        # backend on :3000${ui ? ", frontend on :5173" : ""}
${run} check
\`\`\`

\`repos/effect\` is a read-only copy of the Effect source for coding agents (see AGENTS.md).

**Editor:** use the workspace TypeScript version (VS Code: "TypeScript: Select TypeScript Version" → "Use Workspace Version") so the Effect language service loads. Recommended extensions are in \`.vscode/extensions.json\`.
`
}
