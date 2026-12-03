# effect-skills

Agent skills for building with [Effect](https://effect.website) v4. You install them with the [`skills`](https://github.com/vercel-labs/skills) CLI, which works with Claude Code, Codex, Cursor, OpenCode and other agents.

## Install

```sh
npx skills add MrGovindan/effect-skills
```

To install one skill for one agent:

```sh
npx skills add MrGovindan/effect-skills --skill effect-fullstack-app -a claude-code
```

Add `-g` to install it for every project instead of only the current one.

## Skills

| Skill | What it does |
|---|---|
| [`effect-fullstack-app`](skills/effect-fullstack-app/SKILL.md) | Sets up a new full-stack Effect v4 monorepo with pnpm or bun workspaces. The workspaces are `api` (the shared `HttpApi` contract), `backend` and an optional Effect UI `frontend`. Linting uses oxlint with the strict `@effect/tsgo` rules, but unstable APIs are allowed. Formatting uses oxfmt. Husky and lint-staged run format, lint, type check and tests before each commit. The Effect source is vendored into `repos/effect`, with `AGENTS.md`, `CODING_STANDARDS.md` and `GLOSSARY.md` for agents to follow. |

After installing, ask your agent something like *"set up a new Effect app called acme"*. The agent picks pnpm or bun on its own when only one is installed. It asks whether to add the Effect UI frontend and whether to add the Effect oxlint add-on, which is recommended.

### Requirements

- Node.js 22.18 or later, or Bun
- pnpm or bun
- git
- Network access to npm and GitHub

## Layout

```
skills/
  effect-fullstack-app/
    SKILL.md                  instructions the agent follows
    scripts/scaffold.mjs      generates, installs and vendors everything
    scripts/detect-pm.sh      picks pnpm or bun without asking when it can
    scripts/effect-rules.mjs  applies the strict Effect rule set (copied into each new project)
    templates/                CODING_STANDARDS.md, GLOSSARY.md, update-effect-repo.sh
    references/               troubleshooting
```

CI generates every variant (pnpm or bun, with or without the frontend, with or without the oxlint add-on). It then runs `check` and makes a commit through the pre-commit hook. See `.github/workflows/scaffold.yml`.

## License

MIT
