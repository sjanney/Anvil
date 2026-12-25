# Anvil fork strategy

Anvil is a fork of Paradev (MIT). The goal is to keep taking upstream changes
with small, predictable merges.

## Remotes and branches

- `origin`: the Anvil repo. `upstream`: `ParadevAI/Paradev` (push disabled).
- `main` tracks Anvil. Merge `upstream/main` into a branch
  (`upstream-sync-<date>`) at least every two weeks, fix conflicts there, run
  the checks, then merge into `main`. Do not rebase Anvil history onto upstream.

## Where Anvil code goes

1. **New files first.** Anvil's own code is in these places:
   - `packages/anvil-core`: run specs, recipes, places to train, limits, experiment
     and team rules. It has no dependency on the rest of the repo.
   - `packages/host-service/src/runtime/anvil-runs`, `anvil-places` and
     `anvil-teams`: the queue and the processes, SSH machines and rented GPUs, and
     agent teams.
   - `packages/cli/src/commands/run` and `team`: the commands and the MCP server.
   - `apps/anvil-local`: the local API, database and account.
   - The desktop's `_dashboard/training` routes, and components named `Anvil*`.
   - `plugins/paradev/skills/anvil-*`: the skills that agents read.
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
| Cursor and Gemini hooks | The shared settings run the script of the copy that owns the terminal, so two copies of Anvil do not break each other | `packages/agent-setup/src/anvil-hook-command.ts`, `agent-wrappers-cursor.ts`, `agent-wrappers-gemini.ts` |
| CLI | Shown name `anvil`; `paradev` and `superset` stay as aliases | `cli.config.ts`, `bin-aliases.ts`, `bundled-cli.ts` |
| Icons and mark | Replaced files; SVG sources in `docs/anvil/assets`. The mark is `renderer/components/AnvilMark` | icon files, `SupersetLogo.tsx` |
| Hardcoded names outside the catalogs | "Paradev" changed to "Anvil" in string literals: CLI output, host service errors, agent wrappers, prompts, checkpoint commit author. One-word swaps, not marked line by line | `packages/cli`, `packages/host-service`, `packages/agent-setup`, `packages/shared`, `apps/desktop` |
| Updates | Signed releases download new versions from Anvil's GitHub releases. The feed address is set at build time, never to upstream's, which would replace Anvil with Paradev. Test builds only say that a newer release exists | `auto-updater.ts`, `latest-release.ts`, `scripts/sign-mac-app.ts`, `electron-builder.ts`, `build-desktop.yml` |
| Help links, release notes card, "Submit a prompt" | Removed: they led to Paradev's team | `menu.ts`, `HelpSubMenu.tsx`, `SettingsSidebar.tsx`, `OnboardingHelpLinks.tsx`, `DashboardSidebar.tsx` |
| Automations, Pages, members, invites, new organizations | Not offered: they need Paradev's hosted service. One list holds them, with the hidden settings sections | `renderer/lib/anvil-hosted-only`, `useRailDestinations.tsx`, `OrganizationDropdown.tsx`, `useInviteMember.ts` |
| Repository files | README, contributing, security, issue and PR templates written for Anvil. On a merge, keep Anvil's version | `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `DEVELOPMENT.md`, `CODE_OF_CONDUCT.md`, `.github/` |
| Paradev's workflows | Deleted, with the files that only they used. Anvil keeps `anvil-ci.yml`, `build-desktop.yml` and `release-desktop.yml`. If a merge brings others back, delete them again | `.github/workflows`, `.github/actions`, `.github/templates`, `scripts/deploy-paradev-staging` |
| Tools of the agents that Anvil starts | Claude and Codex get `anvil run mcp`, in chats and terminals. Paradev's cloud tools are hidden | `packages/agent-setup/src/anvil-tools.ts`, `managed-skills.ts`, the Claude and Codex wrappers, `acpAdapter.ts`, `acpLaunch.ts` |
| Skills in the user's home folder | Anvil writes to `~/.claude/skills/anvil`, `~/.agents/skills/anvil-*` and `~/.agents/commands/anvil`, with its own marks. Paradev deletes any folder with its marks that it did not write, so never use them. The bundle keeps Paradev's names, and they change when it is copied | `packages/agent-setup/src/anvil-skill-names.ts`, `managed-skills.ts` |
| Skills that need Paradev's cloud | Seven bundled skills are given to no agent and not listed. The other copies start with a note that says which steps to skip | `packages/shared/src/plugins/anvil-skills.ts`, `anvil-skill-names.ts`, `managed-skills.ts`, `SkillsList.tsx` |
| Instructions and tools for coding agents | Written for Anvil. Paradev's skills and commands for its cloud, mobile app, billing and tickets are deleted, and so are the settings that connected agents to its services. On a merge, keep Anvil's version, and delete what comes back | `AGENTS.md`, `.agents/`, `.claude/settings.json`, `.codex/config.toml`, `.mastracode/mcp.json`, `opencode.json`, `.paradev/config.*` |
| Pages | Need Paradev's cloud storage. Publishing says so, and agents are not sent there instead of an artifact | `page/page.ts`, `page/assets/assets.ts`, `artifact-guard.template.sh` |
| `anvil update`, `anvil hosts add`, `anvil feedback` | The first two would install Paradev's builds, so they stop and say what to do instead. Feedback from a local Anvil points to this repo's issues | `packages/cli/src/lib/anvil-unavailable.ts`, `support/anvil-feedback.ts` |
| Star button, changelog feed, first-open email event | The button stars this repo. The other two contacted paradev.com and Resend, and are off in Anvil | `github-star/index.ts`, `useReleaseNotesCard.tsx`, `activation-events.ts` |
| Dark themes | Nine more are built in, from `packages/shared/src/themes/anvil-dark`. Their ids start with `anvil-`, so imported themes with the same names stay | `themes/built-in/index.ts`, `ThemeSection.tsx` |
| Build and demo files committed by mistake | Deleted. If a merge brings them back, delete them again | `packages/cli/*.bun-build`, `packages/cli/demo` |

Kept as "Paradev" on purpose: `LICENSE`, the translated READMEs in `readme/`, the terminal
version reply `Paradev (xterm.js)` (agents detect it), hosted service URLs, and
old app names used to find existing data.

Not rebranded yet (follow-up, low risk): marketing site, docs site, mobile app,
email templates, the `COMPANY` URLs (they still point at paradev.com /
superset.sh; in-page "Learn more" links still use them), lowercase `paradev`
command names inside UI strings, the `.paradev/` project config folder.

## Merging from Paradev

1. `git fetch upstream` and make a branch `upstream-sync-<date>` from `main`.
2. `git merge upstream/main`. Most conflicts are in the translation catalogs: take
   Paradev's side of `packages/i18n/locales`, then run `bun run check:i18n` and
   fill in what it lists.
3. In other files, keep the `ANVIL:` edits. For the files in the table above, keep
   Anvil's version.
4. Delete every workflow except the three in the table above. An unexpected one can run
   with this repo's token.
5. Run `bun install`, the checks in [CONTRIBUTING.md](../../CONTRIBUTING.md), and one
   real training run with `bun run dev:anvil`. Then open a pull request.

## Decisions

- **Runs live in the host service's SQLite**, with migrations in
  `packages/host-service/drizzle`. A run belongs to one host, and the desktop, CLI
  and MCP server all reach that host.
- **There is no cloud API.** `apps/anvil-local` serves Paradev's API routes on this
  machine with an embedded Postgres (PGlite) and one local account.
- **There are no paid plans.** Every organization counts as Pro, so nothing is
  locked.
- **Other machines are reached over plain SSH.** Anvil copies the code, starts the
  run detached and brings the results back. The machine needs no Anvil install.
- **Agents start free runs directly.** A run that costs money is a proposal until a
  person approves it.
