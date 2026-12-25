# Developing Anvil

There are two ways to run the app from source. Most changes need only the first.

| Command | What it starts | Needs |
|:--------|:---------------|:------|
| `bun run dev:anvil` | The desktop app with a local API, database and account | Bun, Git, Python 3 |
| `bun run dev` | Paradev's full stack: API, web app, relay and desktop | Docker, and the setup below |

## Run Anvil

```bash
git clone https://github.com/sjanney/Anvil.git
cd Anvil
bun install --frozen-lockfile
bun run dev:anvil
```

You need [Bun](https://bun.sh/) 1.4.3 or later (pinned in `.bun-version`), Git 2.20 or later, and Python 3. macOS is the primary platform.

The API listens on `127.0.0.1:4791`, and the data is in `~/.anvil/local`. If the port is busy, choose
another with `ANVIL_LOCAL_PORT`. The window uses port 5173, or the next free one.

### Run a separate copy

```bash
bun run verify:anvil start      # its own ports, data and home folder, with two sample runs
bun run verify:anvil flow all   # drives the window and saves screenshots
bun run verify:anvil stop       # ends it and deletes its data
```

Use this to test a change while your own Anvil stays open, and to test with clean data. Agents
are signed out in it. The [`verify-anvil` skill](.agents/skills/verify-anvil/SKILL.md) lists the rest.

Where to look:

| Path | Content |
|:-----|:--------|
| `packages/anvil-core` | Run specs, recipes, limits and experiment rules |
| `packages/host-service/src/runtime/anvil-runs` | The queue, the process supervisor, metrics, checkpoints and evals |
| `apps/desktop/src/renderer/routes/_authenticated/_dashboard/training` | The training pages |
| `packages/cli/src/commands/run` | `anvil run` and the MCP server |
| `plugins/paradev/skills/anvil-*` | The skills that agents read |

`bun run storybook` shows the components with sample data. **Demo mode** in **Settings → General** fills the training pages.

The rest of this guide is Paradev's setup for its full stack.

## The full Paradev stack

| Tool | Install |
|:-----|:--------|
| [Bun](https://bun.sh/) v1.4.3+ (pinned in `.bun-version`) | `curl -fsSL https://bun.sh/install \| bash` |
| [Docker](https://docs.docker.com/get-docker/) | Docker Desktop or OrbStack |
| `jq` | `brew install jq` |
| Git 2.20+ and [`gh`](https://cli.github.com/) | `brew install gh` |

macOS is the primary supported platform. Windows / Linux are untested.

## Run it from a Paradev workspace

```bash
git clone https://github.com/paradevai/paradev.git
```

Add the clone to the installed Paradev app and create a workspace for your
change. Paradev creates that workspace as an isolated git worktree. In the new
workspace terminal, run:

```bash
./.paradev/setup.local.sh
bun run dev
```

Run `setup.local.sh` separately in every new worktree before `bun run dev`. The
setup and workspace-specific app identity allow the development desktop app to
run alongside the installed Paradev app and development apps from other
worktrees.

**You do not need a Neon account, Stripe keys, or any other third-party
credentials.** `.env.local.example` ships fake placeholders that pass env
validation, and `setup.local.sh` runs everything against a local Docker stack.

### What `setup.local.sh` does

1. Copies `.env.local.example` → `.env`
2. Allocates a per-workspace port range so multiple worktrees don't collide
3. Brings up Postgres + neon-proxy + Redis (behind an HTTP shim, for the relay) via `docker compose` (project-scoped to this worktree)
4. Runs `bun install` and `bun run db:migrate`
5. Seeds a `Local Admin` dev account via `bun run db:seed-dev`
6. Writes a gitignored `.paradev/config.local.json` overlay so subsequent worktrees automatically use this setup

Re-run the script any time to refresh the workspace. To tear the local DB stack down:

```bash
./.paradev/teardown.local.sh
```

### Signing in

After `bun run dev`, open the web app and click the **"Sign in as dev"** button on the sign-in page (also available in the desktop sign-in screen). Or use the credentials directly:

- Email: `admin@local.test`
- Password: `supersetdev`

The dev sign-in button and email/password auth are gated on `NODE_ENV=development`. They don't ship in production.

## Manual setup (advanced)

If you need to point at real Neon / third-party services instead of the local Docker stack:

```bash
cp .env.example .env             # fill in real Neon, Stripe, etc. credentials
bun install
bun run dev
```

## Building the desktop app

```bash
bun run build
open apps/desktop/release
```

## Common commands

```bash
bun run dev:anvil      # Start Anvil with a local account
bun dev                # Start the api, web, and desktop dev servers
bun run dev:all        # Start every dev server in the monorepo
bun run verify:anvil   # Start, drive and stop a separate copy
bun run check          # Every check that CI runs. Add --changed for a faster run
bun run lint:fix       # Fix lint + format
bun run check:i18n     # Regenerate and audit translation catalogs
bun run build          # Build the desktop app
```

See [`AGENTS.md`](./AGENTS.md) for repo structure, monorepo conventions, and database/migration workflow.

## Troubleshooting

- **Dev desktop exits while the installed app is running**: launch development
  from a Paradev workspace instead of the repository's main checkout, run
  `./.paradev/setup.local.sh` in that worktree, then run `bun run dev` again.
- **Port collision**: `setup.local.sh` allocates a fresh port window per worktree. If you ran the script before this change landed, re-run it to migrate.
- **DB connection errors after pulling main**: re-run `./.paradev/setup.local.sh`; it's idempotent and will apply any new migrations.
- **Stuck Docker stack**: `./.paradev/teardown.local.sh` then re-run setup.

## Contributing

See [`CONTRIBUTING.md`](./CONTRIBUTING.md) for the PR process and code-of-conduct expectations.
