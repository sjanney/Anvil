# Anvil codebase map

Where Anvil's own code lives, and what it inherits from Paradev. To add something to training,
read [ADDING_FEATURES.md](ADDING_FEATURES.md).

## Anvil's own code

| Part | Location |
|---|---|
| Run specs, recipes, limits, experiment and team rules | `packages/anvil-core` |
| `anvil audit`: rerun the kept results of an agent loop | `packages/anvil-referee`, with the command in `src/cli/audit-command.ts` |
| `npx anvil-referee`: the same command and the MCP server, as an npm package | `packages/anvil-referee/src/cli/main.ts`, `packages/anvil-referee/npm` |
| `anvil protect`: protected test sets | `packages/anvil-referee/src/protected`, `anvil-runs/protected-data.ts` |
| Referee plugin for Claude Code and Codex: skill, MCP server | `packages/anvil-referee/plugin`, `packages/anvil-referee/src/mcp` |
| Queue, processes, metrics, checkpoints, evals, Hugging Face | `packages/host-service/src/runtime/anvil-runs` |
| SSH machines, rented GPUs and costs | `packages/host-service/src/runtime/anvil-places` |
| Agent teams | `packages/host-service/src/runtime/anvil-teams` |
| Runs, Models, Test, Compute and Teams pages | `apps/desktop/src/renderer/routes/_authenticated/_dashboard/training` |
| Demo mode | `apps/desktop/src/renderer/lib/anvil-demo` |
| `anvil run`, `anvil team` and the MCP server | `packages/cli/src/commands/run`, `packages/cli/src/commands/team` |
| Local API, database and account (`bun run dev:anvil`) | `apps/anvil-local` |
| Skills that agents read | `plugins/paradev/skills/anvil-*` |

### The training runtime

`anvil-runs/anvil-runs.ts` has the class `AnvilRuns`. It makes the parts and starts the queue.
Each part has one job, and callers reach it as `runs.results`, `runs.checkpoints` and so on.

| Change | File in `anvil-runs` |
|---|---|
| How a run is read from and written to the database | `run-store.ts` |
| Limits and the Python that runs use | `training-settings.ts` |
| Checks before a run starts, and its price | `run-checks.ts` |
| Start, resume or rerun a run | `run-launcher.ts` |
| Runs that wait for approval | `run-proposals.ts` |
| Which run starts next, and on which GPU | `run-queue.ts` |
| The process of a run, its limits and its end | `run-supervisor.ts` |
| Runs that were open when the host stopped | `run-recovery.ts` |
| Checkpoints, results, saved code, disk use | `run-checkpoints.ts`, `run-results.ts`, `run-code.ts`, `run-storage.ts` |

Rules that the host, the CLI and the desktop share are in `packages/anvil-core`. Use
`isActiveRun`, `isUnfinishedRun` and `isCancelableRun` from there; do not list statuses again.

### One file for each feature

The host's procedures, the agent tools and the demo host are split by feature, with the same names:

| Part | Folder |
|---|---|
| Procedures of the host | `packages/host-service/src/trpc/router/anvil-runs/procedures` |
| Agent tools | `packages/cli/src/commands/run/mcp/tools` |
| Demo answers | `apps/desktop/src/renderer/lib/anvil-demo/handlers` |
| Recipes | `packages/anvil-core/src/recipes`, with the forms in `NewRunDialog/recipes` |
| GPU providers | `packages/anvil-core/src/providers.ts`, with the clients in `anvil-places/clouds.ts` |

The rest of this page describes what comes from Paradev.

## Shape of the system

Paradev is not only a desktop app. It has three runtime tiers:

| Tier | What it is | Where | Database |
|---|---|---|---|
| Cloud API | Next.js app: auth, orgs, host registry, automations, tasks, pages, billing, MCP endpoint | `apps/api`, routers in `packages/trpc` | Postgres (Neon in prod, Docker locally), schema in `packages/db` |
| Host service | One per machine (and per org). Owns worktrees, terminals, agent launch, git, ports | `packages/host-service` | SQLite per host, schema in `packages/host-service/src/db/schema.ts` |
| Desktop | Electron shell + React renderer. Spawns the host service for this machine | `apps/desktop` | SQLite `@superset/local-db` (app-level UI state) |

Supporting services: `apps/relay` (tunnels clients to host services that are
not on this machine), `apps/realtime` (page storage, live updates),
`apps/web` (web app, sign-in pages), `apps/mobile` (Expo, iOS).

The desktop needs a signed-in session against an API. In Anvil, `apps/anvil-local`
serves it on this machine with an embedded database. Paradev's own development setup
runs it against Docker Postgres (`.paradev/setup.local.sh`).

## Monorepo layout

- Tooling: Bun 1.4, Turborepo, Biome, TypeScript 7, Drizzle ORM, tRPC 11, Lingui.
- `apps/`: `desktop`, `api`, `web`, `relay`, `realtime`, `mobile`, `docs`,
  `marketing`, `storybook`, `gate`, `agent-worker`, `log-intake`,
  `review-host`, `usercontent`.
- `packages/`: about 30 packages. The ones Anvil touches most are listed below.

## Where things live

| Concern | Location | Notes |
|---|---|---|
| Desktop main process | `apps/desktop/src/main` | `index.ts` boot; `lib/host-service-coordinator` spawns the host service; `pty-daemon` keeps terminals alive |
| Desktop renderer | `apps/desktop/src/renderer` | TanStack Router, routes under `routes/_authenticated/...`; workspace view under `_dashboard/workspace/$workspaceId` |
| UI components | `packages/ui` (shadcn), `packages/panes` (pane layout), `packages/chat-ui` | Storybook in `apps/storybook` |
| Desktop IPC | `apps/desktop/src/lib/trpc` | tRPC over Electron IPC (`electronTrpc`); routers in `lib/trpc/routers` |
| Renderer → host service | HTTP tRPC to the host service port; router in `packages/host-service/src/trpc/router` | `agents`, `agentJobs`, `filesystem`, `git`, `panes`, `ports`, `project`, ... |
| Workspaces / worktrees | `packages/host-service/src/workspaces`, `runtime/git`, `runtime/setup`, `runtime/teardown` | Workspace rows in the host SQLite; cloud mirror in `v2_workspaces` |
| Terminals | `packages/host-service/src/terminal`, `packages/pty-daemon` | PTYs survive app restarts through the daemon |
| Agent launching | `packages/shared/src/agent-launch*.ts`, `builtin-terminal-agents.ts`, `agent-catalog.ts`; `packages/host-service/src/terminal-agents` | Agents are CLIs run in terminals; a binding row ties an agent to a terminal |
| Agent setup (hooks, MCP config, skills, wrappers) | `packages/agent-setup` | Writes per-agent hooks and wrappers for Claude Code, Codex, OpenCode, Gemini, Cursor, Copilot, Amp, ... |
| Project config | `.paradev/config.toml` in each repo; `packages/shared/src/project-config` | setup/teardown scripts, ports |
| Remote hosts | `packages/cli/src/commands/hosts` (`hosts add user@box`), `apps/relay`, `packages/host-service/src/tunnel`, `packages/trpc/src/router/host` | `hosts add` installs the CLI on an SSH box, signs it in and runs the host service as a systemd user service or LaunchAgent. Clients reach it through the relay |
| Automations | Schema `automations`, `automation_triggers`, `automation_events`, `automation_runs` in `packages/db/src/schema/schema.ts`; router `packages/trpc/src/router/automation`; dispatch `apps/api/src/app/api/automations`; trigger kinds `packages/shared/src/automation-triggers.ts` | Schedule and webhook triggers (Linear, Slack, Sentry, GitHub, ...). Dispatch reaches the target host through the relay and launches an agent session |
| Tool layer (one definition, two transports) | `packages/tools/src/operations` | Each `defineOperation` has an MCP name (`agents_create`) and a CLI path (`["agents","create"]`). `check:tool-parity` keeps both in step |
| MCP server | `packages/mcp` (server, `registerTools` over `OPERATIONS`); served at `apps/api/src/app/mcp/route.ts` | The MCP endpoint is on the cloud API |
| CLI | `packages/cli` (built on `packages/cli-framework`) | Commands in `src/commands/<group>/<verb>/command.ts`; binary bundled into the desktop app and installed as shims in `<app home>/bin` |
| SDK | `packages/sdk` | Typed client for the public API |
| Settings | Desktop: `local-db` `settings` table and `apps/desktop/src/lib/trpc/routers/settings`; host: `host_settings`; user: `packages/db/src/schema/user-settings.ts` | CLI: `paradev settings` |
| Secrets | Desktop `safeStorage` (`auth-token.enc`); `agent_credentials` table; environment secrets for cloud | Use these for user API keys, not new storage |
| i18n | `packages/i18n`, catalogs in `locales/<locale>/messages.po` | English text is the message id |

## Data model (short)

- Cloud Postgres (`packages/db`): users, organizations, members; `v2_hosts`,
  `v2_clients`, `v2_users_hosts`; `v2_projects`, `v2_workspaces`; tasks;
  automations and runs; chat sessions; pages; plugins; billing (Autumn); cloud
  workspaces and environments. Migrations: `packages/db/drizzle` (227 so far).
- Host SQLite (`packages/host-service/src/db/schema.ts`): `projects`,
  `workspaces`, `terminal_sessions`, `terminal_agent_bindings`,
  `host_agent_configs`, `host_settings`, `pull_requests`, tags. Migrations:
  `packages/host-service/drizzle`.
- Desktop SQLite (`packages/local-db`): app UI state, browser history,
  downloads, legacy v1 rows.

## Good to know

- Agent terminals set `ELECTRON_RUN_AS_NODE=1`. `bun run dev:anvil` clears it. For
  Paradev's full stack, start with `env -u ELECTRON_RUN_AS_NODE bun run dev`.
- Tests that run inside a Paradev or Anvil terminal inherit `SUPERSET_*` and
  `PARADEV_*` variables, and a few fail for that reason only. `bun run check` removes them.
- `bun run verify:anvil start` runs a second copy with its own home folder. A copy that
  shares yours changes the Cursor and Gemini hooks there to its own.
