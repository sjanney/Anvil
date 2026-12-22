# Anvil fork strategy

Anvil is a fork of Paradev (MIT). The goal is to keep taking upstream changes
with small, predictable merges.

## Remotes and branches

- `origin`: the Anvil repo. `upstream`: `ParadevAI/Paradev` (push disabled).
- `main` tracks Anvil. Merge `upstream/main` into a branch
  (`upstream-sync-<date>`) at least every two weeks, fix conflicts there, run
  the checks, then merge into `main`. Do not rebase Anvil history onto upstream.

## Where Anvil code goes

1. **New packages first.** ML features go in `packages/anvil-*`:
   - `anvil-core`: Run model, run specs, budget logic, status machine.
   - `anvil-compute`: `ComputeBackend` interface and the local, ssh, cloud and
     fake adapters, and the per-host GPU queue.
   - `anvil-recipes`: Axolotl and pretraining templates.
   - `anvil-tools`: `run.*`, `checkpoint.*`, `dataset.*`, `eval.*`,
     `playground.*`, `budget.*` as `defineOperation`s (see below).
   Desktop UI goes in new route folders and component folders named `Anvil*`
   or under `.../anvil/`, following the folder rules in AGENTS.md.
2. **Register, do not rewrite.** Upstream code is touched only where Anvil must
   plug in: a router entry, a tab registration, a schema export, a list of
   operations. Each such edit is small.
3. **Mark every upstream edit** with an `ANVIL:` comment on or above the line
   (`// ANVIL:` in code, `# ANVIL:` in YAML/shell). `rg -n "ANVIL"` lists the
   whole surface that a merge can conflict with.
4. **Do not rename upstream internals.** Package scopes (`@superset/*`),
   environment variables (`SUPERSET_*`, `PARADEV_*`), the `.paradev/` project
   config folder and the CLI binary file name stay as they are. Renaming them
   would touch thousands of lines and conflict on every merge.

## Rebrand: what changed and how

| Item | How | Upstream files touched |
|---|---|---|
| Product name in all UI text, all 18 locales | `BRAND.NAME = "Anvil"`; the i18n loader rewrites "Paradev" in each catalog when it loads it (`packages/i18n/src/anvil-brand`). The `.po` files stay identical to upstream | `brand.ts`, `i18n/src/index.ts`, `i18n/src/server.ts` |
| Desktop identity | productName Anvil, app id `dev.anvil.desktop`, Linux package `anvil`, executable `anvil-desktop` | `apps/desktop/package.json`, `electron-builder*.ts`, `env.main.ts`, `app-display-name.ts`, `patch-dev-protocol.ts` |
| Deep links | Schemes `anvil` and `anvil-dev` | `packages/shared/src/constants.ts` |
| App home | `~/.anvil` | `packages/agent-setup/src/paths.ts` |
| No sharing with an installed Paradev | Legacy profile pin and `~/.superset` move turned off | `apps/desktop/src/main/index.ts`, `legacy-home-move.ts` |
| CLI | Shown name `anvil`; `paradev` and `superset` stay as aliases | `cli.config.ts`, `bin-aliases.ts`, `bundled-cli.ts` |
| Icons, mark, wordmark | Replaced files; SVG sources in `docs/anvil/assets`. The mark is `renderer/components/AnvilMark` | icon files, `SupersetLogo.tsx` |
| Hardcoded names outside the catalogs | "Paradev" changed to "Anvil" in string literals: CLI output, host service errors, agent wrappers, prompts, checkpoint commit author. One-word swaps, not marked line by line | `packages/cli`, `packages/host-service`, `packages/agent-setup`, `packages/shared`, `apps/desktop` |
| Updates | Turned off until Anvil has a release feed; upstream's feed would replace Anvil with Paradev | `auto-updater.ts`, `electron-builder*.ts` |
| Help links, release notes card, "Submit a prompt" | Removed: they led to Paradev's team | `menu.ts`, `HelpSubMenu.tsx`, `SettingsSidebar.tsx`, `OnboardingHelpLinks.tsx`, `DashboardSidebar.tsx` |
| Repository files | README, contributing, security, issue and PR templates written for Anvil. On a merge, keep Anvil's version | `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `DEVELOPMENT.md`, `CODE_OF_CONDUCT.md`, `.github/` |
| Paradev's deploy, publish, preview and CLA workflows | Each job runs only in `paradevai/paradev` | `.github/workflows` |

Kept as "Paradev" on purpose: `LICENSE`, the translated READMEs in `readme/`, the terminal
version reply `Paradev (xterm.js)` (agents detect it), `anvil feedback` (it sends
to the Paradev team), hosted service URLs, and old app names used to find
existing data.

Not rebranded yet (follow-up, low risk): marketing site, docs site, mobile app,
email templates, the `COMPANY` URLs (they still point at paradev.com /
superset.sh; in-page "Learn more" links still use them), lowercase `paradev`
command names inside UI strings, the `.paradev/` project config folder.

## Decisions taken in Phase 0

- **Runs live in the host-service SQLite**, with migrations in
  `packages/host-service/drizzle`. A run executes on one host, the host
  service owns the GPU queue for that host, and the desktop, CLI and MCP all
  reach the host service already. A cloud mirror (for team views and the
  Models page) can come later as a Postgres table.
- **Tools are `defineOperation`s** in `packages/anvil-tools`, added to the
  `OPERATIONS` list. One definition gives both the MCP tool (`run_launch`) and
  the CLI command (`anvil run launch`). `check:tool-parity` already enforces
  that both exist.
- **SSH compute reuses remote hosts.** `anvil hosts add user@gpu-box`
  already installs and runs the host service on the box. The SSH backend is
  the host service on that box running jobs detached (tmux or systemd-run), not
  a second SSH client in the desktop.
- **ML triggers extend automations.** New trigger kinds (run finished, run
  failed, diverged, eval regressed, budget 80%/100%) join
  `automation-triggers.ts`.

## Open questions for the owner

1. **The cloud API.** The desktop needs a signed-in session against an API.
   Upstream users sign in to Paradev's hosted API. Anvil can (a) ask users to
   self-host `apps/api` + Postgres, (b) add a local-only mode with no sign-in,
   backed by the host service, or (c) host an Anvil API. This changes the
   Phase 1 scope a lot, so it is not decided here.
2. **The Pro gate.** Automations and remote hosts check the org's billing
   plan. Anvil has no plans, so the plan check should report "pro" for every
   org. This is one marked edit in `organizationPlan`, but it should wait for
   the answer to question 1.
