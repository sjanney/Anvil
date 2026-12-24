---
name: verify-anvil
description: Prove a change to Anvil in the real app. Starts a separate copy from this checkout with its own ports, data and home folder, drives its window, CLI and agent tools, and saves evidence. Use before a PR that changes behaviour, and when asked to run, reproduce, screenshot or verify something in Anvil.
---

# Verify Anvil

The user often has their own Anvil open, with real runs in it. Never drive that one. Use
the copy that this skill starts.

```bash
bun run verify:anvil start          # about 30 s; two seed runs are ready
bun run verify:anvil flow all       # every saved flow, about 10 s
bun run verify:anvil stop           # ends the copy and deletes its data
```

## Launch

`start` builds the CLI, picks free ports, and waits until the window has drawn. It is safe
to repeat: a copy that runs is reused. `--empty` leaves out the seed runs, to test the first
use. Each checkout has one copy, and copies of several checkouts can run side by side.

The window reloads by itself when you edit the renderer, and the app restarts when you edit
the main process or the host service. After an edit to the CLI or the MCP server, run `stop`
and `start`.

## Doctor

`doctor` checks the process, the local API, the window and the host service, and prints
the ports, the data folder and the log. Run it first when something looks wrong.

## Drive

| Surface | Command |
| --- | --- |
| Window | `bun run verify:anvil flow <name>`, or a path to a JSON file with steps |
| CLI | `bun run verify:anvil cli run list --json`, signed in to the API of the copy |
| Agent tools | `bun run verify:anvil tool` lists them. `bun run verify:anvil tool run_get '{"id":"…"}'` calls one over MCP, as an agent does, and prints the size of the answer |

Steps and targets of a flow are in the `cdp-verification` skill, with the rules for good
evidence. Write a new flow in `plans/local/`. Move it to `flows/` here when it covers a
feature that others will change again.

[features/README.md](features/README.md) says which flow covers which feature. When your
change touches a feature in it, run that flow and also check the entry points it lists.

## Evidence

Each flow saves its screenshots in `plans/local/verify-anvil/<flow>/`, which `stop` keeps.
CI runs `flow all` on each pull request and keeps the pictures in `app-screenshots`.
Look at the pictures: a flow can pass on a broken layout. For a bug, show the failure before
the fix and the same steps passing after it. Report which surfaces you did not check.

## Limits

- Agents are signed out in the copy, because it has its own home folder. Set
  `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` before `start` to test
  one that answers. It then spends real usage, so ask first.
- Models and datasets download again, for the same reason.
- LoRA needs the Python packages in `docs/anvil/training.md`. The seed runs need only Python 3.
- The copy is a development build. For a packaged app, use `scripts/smoke-app.ts`, which each
  release runs. Updates and signing need a real release.
- It was checked on macOS only.
