# skills

My agent skills. You install them with the [`skills`](https://github.com/vercel-labs/skills) CLI, which works with Claude Code, Codex, Cursor, OpenCode and other agents.

## Install

```sh
npx skills add MrGovindan/skills
```

To install one skill for one agent:

```sh
npx skills add MrGovindan/skills --skill create-effect-app -a claude-code
```

Add `-g` to install it for every project instead of only the current one.

## Skills

| Skill | What it does |
|---|---|
| [`checkme`](skills/checkme/SKILL.md) | Checks your mental model of recent code changes. You explain how you think the change works, and the agent compares that with the actual code, then asks you questions about it. It doesn't edit files. |
| [`create-effect-app`](skills/create-effect-app/SKILL.md) | Sets up a new full-stack [Effect](https://effect.website) v4 monorepo with pnpm or bun workspaces. The workspaces are `api` (the shared `HttpApi` contract), `backend` and an optional Effect UI `frontend`. Linting uses oxlint with the strict `@effect/tsgo` rules, but unstable APIs are allowed. Formatting uses oxfmt. Husky and lint-staged run format, lint, type check and tests before each commit. The Effect source is vendored into `repos/effect`, with `AGENTS.md`, `CODING_STANDARDS.md` and `GLOSSARY.md` for agents to follow. |

## checkme

Run it in Claude Code after a change, with or without an explanation:

```
/checkme
/checkme I think the retry logic now lives in the client
```

It looks at your uncommitted changes, or at the last commit if there are none. In Claude Code it only runs when you call it.

## create-effect-app

After installing, ask your agent something like *"set up a new Effect app called acme"*. The agent picks pnpm or bun on its own when only one is installed. It asks whether to add the Effect UI frontend and whether to add the Effect oxlint add-on, which is recommended.

### Requirements

- Node.js 22.18 or later, or Bun
- pnpm or bun
- git
- Network access to npm and GitHub

## Layout

```
skills/
  checkme/
    SKILL.md                  instructions the agent follows
  create-effect-app/
    SKILL.md                  instructions the agent follows
    scripts/scaffold.mjs      generates, installs and vendors everything
    scripts/detect-pm.sh      picks pnpm or bun without asking when it can
    scripts/effect-rules.mjs  applies the strict Effect rule set (copied into each new project)
    templates/                CODING_STANDARDS.md, GLOSSARY.md, update-effect-repo.sh
    references/               troubleshooting
```

CI generates every variant of `create-effect-app` (pnpm or bun, with or without the frontend, with or without the oxlint add-on). It then runs `check` and makes a commit through the pre-commit hook. See `.github/workflows/scaffold.yml`.

## License

MIT
