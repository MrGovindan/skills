# Coding standards

Judgement calls for review. Anything a linter or the type checker can enforce belongs in `.oxlintrc.json` or `tsconfig.base.json`, not here.

Readability is the primary standard. Every other section in this file serves it. When two standards pull apart, choose the code the reader understands fastest.

## Readability

- **Write for the reader, not the writer.** Correctness is given: the type checker, the linter and the tests settle it. Review asks whether the next reader understands the code in one pass. Code that is correct but slow to read is unfinished.
- **Code reads like prose.** A reader should be able to go through a function top to bottom as a sequence of plain sentences: names are nouns and verbs, each line says one thing, and the steps appear in the order they happen. If you would have to explain a function aloud to someone, rewrite it until you wouldn't.
- **The reader knows Effect.** Write for a competent Effect developer. Use `Effect.gen`, `pipe`, `Schema`, `Layer`, `Option` and `Duration` idiomatically and without explanation, and don't wrap Effect's vocabulary in helpers or comments to protect a reader who doesn't know it. The same audience limit applies the other way: assume Effect and the terms in `GLOSSARY.md`, nothing more. Don't use obscure corners of the library, and don't lean on domain knowledge that isn't written down.
- **Use the idiom the audience recognises.** Reach for the combinator an Effect reader expects (`yield*` for sequential steps, `Option.match`, `Schema.decode`) over a hand-rolled equivalent. Point-free chains are fine when every step is a recognisable name, and a defect when the reader has to work out what flows through them.
- **Name things in the domain's language.** A name says what the thing is or does, in terms a domain reader uses. Functions are verb phrases, values are nouns, and booleans read as questions (`isEmpty`, `hasFailingCheck`). Avoid abbreviations and generic names such as `data`, `result`, `handle`, `process` and `util`.
- **One word per concept.** The same thing gets the same name everywhere, and different things get different names. Take the word from the glossary, and if the glossary lacks it, add it there first.
- **Name the intermediate step.** Bind a condition or intermediate value to a name instead of nesting expressions or writing a compound condition. `const isOverLimit = count > limit` followed by `if (isOverLimit)` reads as a sentence, where the same logic inline has to be decoded.
- **One level of abstraction per function.** A function either orchestrates named steps or does the detail, not both. Extract detail into a function named for its intent. The extraction has to hide something (see Design): a named step earns its place, a function that only forwards a call does not.
- **Order code the way it is read.** Put the high-level flow first and its details below it. Steps appear in the order they happen, and related things sit next to each other. Declare a value near where it is used.
- **The main line is the happy path.** Fail early and keep the success flow unindented. Avoid nested ternaries and `flatMap` pyramids. If the nesting is deeper than a reader can hold in their head, flatten it with `Effect.gen` or a named step.
- **One idea per line.** Break a long chain so each step has its own line. A dense one-liner is not clever, it is slow to read.
- **No surprises.** Code does what its name says and nothing more. A hidden side effect is a defect even when it is correct. Effect puts effects in the type, so don't hide them behind a misleading name.
- **Readability outranks brevity, cleverness and unmeasured performance.** Take the shorter or faster form only when a measurement requires it, and when you do, say why in a comment (see Comments).
- **Don't pass a bare boolean to say which case you mean** (`formatStatus(status, true)`). Name the case in the function's name, or pass a value whose name says it.
- **The cold reader decides.** A teammate who didn't write the code should be able to read it once and explain it. "I had to read this twice" is a valid review comment, and the author fixes it in the code, not in the pull request thread or a comment.
- Always be on the lookout for code that could be made more readable. Out of scope changes for the sake of better readability are always allowed.

## Comments

- **Comments are rare, and names come first.** Code should read clearly without comments. Before you write one, try a better name, a smaller function or a named constant. If a function's name needs a comment to say what it does, rename the function.
- **Don't comment what code does or how it works.** A comment that repeats the code, walks through its steps or explains how it works is a defect: it says the same thing as the code and stops being true when the code changes. If the code is hard to follow, rewrite it.
- **A rule for the caller belongs in the type, not a comment.** A comment such as "Call it only after the config is loaded" is a promise that nothing checks. Make the function require what it depends on: a service in its requirements, or a parameter that only the earlier step can produce. Then delete the comment. Keep it only when the type can't express the rule.
- **Comment a why only when you have reasoned it through.** Write a why comment when a reader would otherwise "fix" the code and break it. Typical reasons are a constraint from outside the code, a workaround, or a consequence that isn't obvious. Before you write it, check two things: that no name could say the same thing, and that the comment will stay true as the code around it changes.

## Config

- **Where things live comes from the environment; how the app behaves is code.** Endpoints, credentials and ports are per-environment, so they are read with `Config` (secrets with `Config.Redacted`). Behaviour that no deployment needs to change is a named constant.
- **No key has a default unless every environment wants the same value.** A default hides a missing setting.
- **Group config by domain concept, not by consumer.** When a second key arrives, keep one `Config.all` object per concept, with the app and then the concept as the env-var prefix (`APP_DATABASE_*`), and have each service destructure the fields it reads.

## Errors

- **New error classes extend `Schema.TaggedError`**, named for what went wrong in the domain's language (`MonitorNotFound`, `UnreachableEndpoint`).
- **Errors stay typed until the entry point.** Code below `main.ts` fails with a tagged error and never prints, exits or catches everything. The entry point alone maps the outcome to a process exit or an HTTP response.

## Data types

- **Time is `Duration` or `DateTime.Utc`**, never a number of milliseconds or a `Date`, in signatures, state and options alike.
- **Absence is `Option.none()`**, never a zero-filled sentinel or `undefined`. A state that may not exist yet is `Option<State>`, not a `State` with an `initial` value.
- **A domain value is a branded schema named for its glossary term**, not a primitive named for its representation: `MonitorName`, not `NonEmptyString`. A constraint that holds only where the value is used gets its own branded refinement, and the base type stays as broad as the glossary defines it. Brand a value when a mix-up is plausible, not every string.
- **A resource is a `Model.Class`** (`import { Model } from "effect/schema"`), declared once in `packages/api`. Its variants are the shapes each boundary uses: `Monitor`, `Monitor.insert` and `Monitor.update` for persistence, `Monitor.json` for responses, and `Monitor.jsonCreate` and `Monitor.jsonUpdate` for what a user supplies. Mark fields the user doesn't supply with the field helpers (`Model.GeneratedByApp`, `Model.GeneratedByDb`, `Model.DateTimeInsert`, `Model.DateTimeUpdate`, `Model.Sensitive`) rather than declaring a second schema without them.
- **Prefer effect's data types to bespoke unions.** An outcome that succeeds or fails is a `Result`, and absence is an `Option`, not a hand-rolled `Found | Missing` union.

## Data, calculations and actions

Borrow Eric Normand's framing (_Grokking Simplicity_): **data** is inert facts, **calculations** are pure functions of their inputs, and **actions** depend on when and where they run (side effects). Effect UI mirrors this: the Model is data, `update` and `view` are calculations, and Commands and Subscriptions are actions. Keep the boundaries honest: never perform an action inside a calculation, and keep data plain.

## Boundaries

- **`packages/api` is the contract.** It holds schemas and the `HttpApi` definition, and nothing that only the server or only the browser can run. Both sides import it; neither restates it.
- **Dependencies are services, supplied once at the program's root.** Anything that lives longer than one call (a repository, an HTTP client, the clock) is a `Context.Service` built in a Layer. It is wired in once at the entry point (`main.ts`, or a component's `Component.provide` for UI domain layers), and call sites `yield*` it. Code that builds or provides a dependency for a single call is a defect.
- **Entry modules wire, they don't define.** `main.ts` provides platform layers and launches; it declares no handlers, components or services.

## Effect idioms

- **Match with `Match`, not `switch`.** A union is matched with Effect's `Match`, and a `switch` is a defect.
- **Arrays are accessed with Effect's `Array`.** Use `Array.get`, `Array.head` and the like rather than index access, except on a `NonEmptyArray`.
- **No `T | undefined` in a signature.** A value that may be absent is an `Option`.

## Design

- **Every layer earns its place by hiding something.** A function whose only job is to call one other function is shallow: fold it into its caller. A layer whose only caller is a unit test is test-induced (see Testing).
- **Curry a function only when a caller applies it partially.** A function earns its curry when it is passed as a callback, such as `Effect.forEach(monitors, checkMonitor(policy), { concurrency })`. A function that every caller applies in full takes all its arguments at once.
- **Pass the domain value, not a part of it.** A function takes the domain value and derives what it needs inside. A caller that unpacks a field to call you is a sign the signature takes the wrong thing.

## Single source of truth

- **Define a shared value once and derive the rest.** A schema, constant, limit or message used by more than one module (or by the code and its tests) is exported from the module that owns it, and the others import it. The API, persistence layer and UI all reuse that one definition. A UI that re-implements a server check will eventually disagree with it. A second copy is a defect even when the values match today.
- **Derive through the schema.** When a value can only be derived through a schema, drive the derivation from the schema rather than a parallel hand-rolled calculation, and export the constant beside the schema when it cannot be introspected directly.

## Testing

- **Integration tests first.** Test behaviour through the real seams: HTTP endpoints through `HttpApiTest` or a test server, UI through Effect UI's Story/Scene/Play tests. A unit test needs a stated reason: the code is hard to reach through an integration test, or covering it there would multiply the cases. Code shaped only so a unit test can call it is a defect.
- **`HttpApi` contracts are locked down by integration tests**: status codes, response bodies and default error shapes.
- **Fake only what crosses the process boundary** (third-party APIs, the network, the clock when it matters). Everything else runs for real.
- **Commands that only delegate need no test of their own.** When a command does real work (HTTP calls, encoding/decoding, retries), test its Effect directly with a fake layer for that service.
- **A test reads as a user's run.** Name it for the situation (`an unknown monitor returns 404`), give the inputs a user would give, and assert on what they would see.

## Naming

- **Use the glossary's terms** (`GLOSSARY.md`).
- **A domain value's schema and its type share one name, with no `Schema` suffix.** Write `export const MonitorName = Schema.NonEmptyString.pipe(...)` and `export type MonitorName = typeof MonitorName.Type`. Wire shapes and failure unions keep the suffix, and so does a schema whose plain name would shadow a global (`DateSchema`).
- **Prefix `Option`-typed values with `maybe`** (`const maybeMonitor = yield* findMonitor(id)`). This covers variables, parameters and fields; functions and Effects that return an `Option` keep plain names (`findMonitor`). Names fixed by a wire format keep that format's name.
- **Resources are singular**, and endpoints match tables (`POST /monitor`, `GET /monitor`, table `monitor`).
- **A resource's user-supplied shapes are its Model variants**, `Monitor.jsonCreate` and `Monitor.jsonUpdate`; don't name them separately. A hand-written `<Entity>Definition`, `Create<Entity>Request` or `<Entity>Configuration` restates the Model and drifts from it. When a variant is wrong for an endpoint, fix the field in the Model.

## Deviations

- **A deviation you find becomes an issue.** If exploration or implementation turns up code that breaks a standard in this file, file an issue for it. Don't fix it silently in an unrelated change, and don't leave it unmentioned.
- **Fix it in the same change only when you are already editing that code.** A deviation in a line or function you are touching is fixed there. Anything outside the change you are making gets an issue, so the diff stays about one thing.
- **An issue names the place, the standard and the fix.** Give the file and symbol, the standard it breaks (quote the bold lead sentence), and what the compliant code looks like.
- **No `TODO` comments.** A `TODO` is a comment that goes stale (see Comments), and an issue is where the work gets tracked.
- **If the standard is wrong, the issue is about the standard.** When following a rule would make the code harder to read, say so in an issue against this file instead of working around it, so the standards keep serving readability.
