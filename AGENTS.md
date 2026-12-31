# Anvil

Anvil is a desktop app to train, evaluate and compare open models with coding agents. It is a
fork of [Paradev](https://github.com/paradevai/paradev), so most of this repository is
Paradev's: a Turborepo monorepo with deployed apps in `apps/` and packages in `packages/`.
Anvil runs on one machine, with a local API and database. It has no cloud service.

`docs/anvil/CODEBASE_MAP.md` says where everything is. Read it before you search.
`docs/anvil/ADDING_FEATURES.md` gives the steps for a new recipe, GPU provider, host procedure,
agent tool or command.

| Work on | Look in |
| --- | --- |
| Run specs, recipes, limits | `packages/anvil-core` |
| `anvil audit` of an agent loop's log | `packages/anvil-referee` |
| Queue, processes, metrics, checkpoints, evals | `packages/host-service/src/runtime/anvil-runs` |
| SSH machines and rented GPUs, agent teams | `packages/host-service/src/runtime/anvil-places`, `anvil-teams` |
| Training pages | `apps/desktop/src/renderer/routes/_authenticated/_dashboard/training` |
| `anvil run`, `anvil team`, the MCP server | `packages/cli/src/commands/run`, `team` |
| Local API, database and account | `apps/anvil-local` |
| Skills that Anvil gives to agents | `plugins/paradev/skills/anvil-*` |

## Commands

```bash
bun install --frozen-lockfile
bun run verify:anvil start       # a separate copy of the app, safe beside the user's own
bun run verify:anvil flow all    # drive it and save screenshots
bun run check --changed          # checks, with types and tests only for changed packages
bun run check                    # everything that CI runs
bun run lint:fix                 # format and lint
```

- The user's own Anvil is often open, with real runs in it. Do not drive it, stop it, or write
  to `~/.anvil`. Use the `verify-anvil` skill to run the app.
- `gh` can pick Paradev's repository. Set it once with `gh repo set-default sjanney/Anvil`, or
  add `-R sjanney/Anvil`. Never push, or open an issue or PR, on Paradev's.
- `bun run dev` starts Paradev's full cloud stack. You do not need it.

## A change, from start to end

1. Read the code that the change touches, and its tests.
2. Make the change with a test for the behaviour.
3. Run `bun run check --changed`.
4. If the behaviour changed, prove it in the real app with the `verify-anvil` skill. For a bug,
   show the failure first.
5. Use `/create-pr`. It asks for the evidence.

Say plainly what you did not run or check. Never claim that a check passed unless it did.

[pstack](https://github.com/cursor/plugins) is turned on for Claude Code in this repository. Use
`/poteto-mode` for work with several parts, `/how` to learn a subsystem, and `/interrogate` to
challenge a risky diff.

## Fork rules

Small differences from Paradev keep its updates easy to merge. Details:
`docs/anvil/FORK_STRATEGY.md`.

- Put Anvil code in new files, in the places in the table above.
- Keep an edit to one of Paradev's files small, and mark it with an `ANVIL:` comment.
- Do not rename Paradev's packages (`@superset/*`), variables (`SUPERSET_*`, `PARADEV_*`),
  `.paradev/`, or the CLI binary.
- Paradev's cloud, mobile, web, docs and marketing code stays for merges, but Anvil does not run
  it. Some of its docs name skills that Anvil removed.

## Rules for training

- An agent can start and cancel free local runs without approval. A run that costs money is a
  proposal until a person approves it.
- A failed or cancelled run must leave no process behind, and must keep its last good checkpoint.
- The desktop, CLI and MCP server reach the same runs through the host service. When you add a
  capability to one, check the other two.

## Code

- **One folder for each component**: `Name/Name.tsx` and `index.ts`, one component in each file.
  Tests, hooks, utils, constants and stories sit beside the file that uses them.
- **Place by use.** Used once: in the parent's `components/`, `hooks/` or `utils/`. Used more
  often: in the same folder of the nearest shared parent.
- `components/ui/` and `components/ai-elements/` are shadcn files: kebab-case, one file each.
- **Comments**: only for what the code cannot say, such as an outside constraint or a trap. One
  or two lines. Reasons go in the commit message and the PR.
- Write comments, docs and UI text in short sentences with simple words.
- **UI**: use the existing components and tokens. No gradients. Dense panes, not report-style
  pages.

## tRPC and the CLI

Released apps and CLIs still call old procedures. Add; do not rename or remove. Read
`packages/trpc/AGENTS.md` and the `trpc-compat` skill before you change a procedure in
`packages/trpc` or `packages/host-service`.

## Database

Runs are in the host service's SQLite. Change `packages/host-service/src/db/schema.ts`, then run
`bun run --cwd packages/host-service generate`. Never edit a `drizzle/` folder by hand. Do not
change `packages/db`: it is Paradev's cloud schema, and a merge replaces it.

## Text and translations

User-facing text uses Lingui, with the English text as the id: `<Trans>` or `useLingui()`'s
`t({ message })` in React, `i18n._(msg({ message }))` outside it. Give a `context` to the same
English with two meanings. Numbers, dates and relative times go through `@superset/i18n/format`.

- After you change text, run `bun run check:i18n`. It regenerates the catalogs and lists what is
  missing. Write those translations into each `packages/i18n/locales/<locale>/messages.po`, and
  commit them. All locales must be complete. An edit to English text needs new translations, so
  settle the wording first.
- `errorMessage()` is for display only. Logs and error checks use `rawErrorMessage()`.
- `bun test` runs code that the Lingui macro has not compiled. Mock `i18n` with a Proxy, never a
  spread.

More: `packages/i18n/README.md` and `packages/i18n/glossary.md`.

## Tests

- **No real waiting.** Pass in the delay, clock or retry count. Do not raise the 5 s timeout.
- **One test for each behaviour.** No stress or fuzz suites.
- **Any order, clean checkout.** No root `.env`. Do not `mock.module` something that other files
  import for real; give the code its input instead.
- **A flaky test is a broken test.** Fix the cause or delete it. No retries.
- Suites that need Node (real terminals) are `*.node-test.ts` files.
- In an Anvil or Paradev terminal, some tests fail because of its `SUPERSET_*` variables.
  `bun run check` removes them. For one file, use `env -u` on the variable that it reads.

## Animations

An animation that loops or follows the scroll may only change `transform`, `opacity`,
`translate`, `rotate`, `scale` or `filter`. Do not loop one on an `<svg>`: wrap it, as
`SpinningIcon` does. No `setInterval` under 1000 ms that sets React state. A test in
`apps/desktop/src/renderer/lib/animation-guard/` checks this. To accept a cost, put
`animation-guard-allow <rule>: <reason>` in a comment above the code.

## Storybook

A story sits beside its component. Add or update one when you change a component in a shared
package, or a desktop component with three or more visual states. `bun run storybook` opens
them, and `bun run test:stories` tests them. Read `docs/storybook.md` first.

## Plugins

A plugin in `plugins/<name>/` is a manifest and skills. After a change, run
`paradev plugins publish <name> --bump patch`, which writes the generated manifests, and
`bun run check:plugins`. Never edit `packages/shared/src/plugins/manifests.generated.ts` by hand.
Details: `docs/plugins.md`.

## Privacy

This repository is public. Keep plans, notes, helper scripts and screenshots in `plans/local/`,
which git ignores, and do not point to them from code, docs or PRs. Keep security problems out of
issues, commits and PRs: see `SECURITY.md`.

## Releases and the website

Each release shows its new features on the website: the releases page, the landing page and the
roadmap. Add the version to `apps/anvil-site/releases.ts` before you release it. Details:
`scripts/release/README.md`.

## Other agents

- Use a new workspace for parallel work: `paradev ws create --local --name NAME --branch BRANCH
  --agent claude --prompt "..."`. `paradev schema` prints every command as JSON.
- Post a reply to a reviewer only when the user asks for it.

## More to read

- `apps/desktop/AGENTS.md`: persisted renderer state, failure screens.
- `docs/anvil/training.md`: how runs, places, checkpoints and the MCP tools behave.
- `docs/agent-tooling.md`: where commands, skills and the settings of each agent live.
- `docs/environment-variables.md`: read before you add a variable.
