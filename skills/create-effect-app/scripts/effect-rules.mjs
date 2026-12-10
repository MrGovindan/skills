#!/usr/bin/env node
// Applies a strict Effect rule set, allowing unstable APIs.
//
// Reads the installed @effect/tsgo so the rule list always matches the version
// in node_modules. Re-run after upgrading @effect/tsgo.
//
// - tsconfig.base.json: Effect LSP plugin with every default-enabled diagnostic
//   promoted to "error" and `unstableApiUsage` turned off. When the oxlint add-on
//   is installed (oxlint-tsgolint in devDependencies), LSP diagnostics are turned
//   off so they are not reported twice; oxlint enforces them instead.
//   With an Effect UI frontend (packages/frontend), a plugin override allows the
//   experimental `effect/ui` APIs in packages/frontend/src only; experimental
//   APIs stay an error everywhere else. Both tsc and oxlint read this override.
// - .oxlintrc.json (add-on only): extends the @effect/tsgo `strict` preset with
//   `effecttsgo/unstable-api-usage` off.
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const root = process.cwd()
const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
const read = (p) => JSON.parse(readFileSync(join(root, p), "utf8"))
const write = (p, v) => writeFileSync(join(root, p), JSON.stringify(v, null, 2) + "\n")

const tsgoDir = "node_modules/@effect/tsgo"
if (!existsSync(join(root, tsgoDir, "schema.json"))) {
  console.error("effect-rules: @effect/tsgo is not installed at the workspace root")
  process.exit(1)
}

// Rules allowed regardless of strictness.
const OFF = { unstableApiUsage: "off" }

const rootPkg = read("package.json")
const addon = Boolean(rootPkg.devDependencies?.["oxlint-tsgolint"])

// --- LSP severities from the schema's defaults
const schema = read(join(tsgoDir, "schema.json"))
const sevDef = schema.definitions?.effectLanguageServicePluginDiagnosticSeverityDefinition?.properties ?? {}
const diagnosticSeverity = {}
for (const [rule, def] of Object.entries(sevDef)) {
  const dflt = def.default ?? "off"
  if (dflt !== "off") diagnosticSeverity[rule] = "error"
}
Object.assign(diagnosticSeverity, OFF)

// Effect UI (effect/ui) is marked @stability experimental since effect 4.2.1.
const UI_INCLUDE = "packages/frontend/src/**/*.ts"
const ui = existsSync(join(root, "packages/frontend"))

const tsconfig = read("tsconfig.base.json")
const previous = (tsconfig.compilerOptions.plugins ?? []).find((p) => p.name === "@effect/language-service")
const overrides = [
  ...(previous?.overrides ?? []).filter((o) => !(o.include?.length === 1 && o.include[0] === UI_INCLUDE)),
  ...(ui ? [{ include: [UI_INCLUDE], options: { allowedExperimentalApis: ["effect/ui"] } }] : []),
]
const plugin = {
  name: "@effect/language-service",
  ...(addon ? { diagnostics: false } : {}),
  ignoreEffectSuggestionsInTscExitCode: false,
  diagnosticSeverity: Object.fromEntries(Object.entries(diagnosticSeverity).toSorted(([a], [b]) => a.localeCompare(b))),
  ...(overrides.length ? { overrides } : {}),
}
tsconfig.compilerOptions.plugins = [
  ...(tsconfig.compilerOptions.plugins ?? []).filter((p) => p.name !== "@effect/language-service"),
  plugin,
]
write("tsconfig.base.json", tsconfig)

// --- Oxlint
if (addon) {
  const current = existsSync(join(root, ".oxlintrc.json")) ? read(".oxlintrc.json") : {}
  const plugins = current.plugins ?? []
  write(".oxlintrc.json", {
    ...current,
    $schema: `./${tsgoDir}/oxlint-schema.json`,
    extends: [`./${tsgoDir}/oxlint-presets/strict.json`],
    plugins: plugins.includes("effecttsgo") ? plugins : [...plugins, "effecttsgo"],
    options: { ...current.options, typeAware: true },
    rules: {
      ...current.rules,
      ...Object.fromEntries(Object.entries(OFF).map(([k, v]) => [`effecttsgo/${kebab(k)}`, v])),
    },
  })
}

const errors = Object.values(diagnosticSeverity).filter((s) => s === "error").length
console.log(
  `effect-rules: ${errors} Effect diagnostics set to error, unstable APIs allowed` +
    (ui ? ", experimental effect/ui allowed in packages/frontend/src" : "") +
    (addon ? " (enforced by oxlint strict preset; LSP diagnostics off)" : " (enforced by tsc via the Effect LSP)"),
)
