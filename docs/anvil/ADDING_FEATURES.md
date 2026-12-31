# How to add a feature to training

Each kind of feature has one place. Add it there, and the lists, checks and menus that need it
read it from that place. When a step is missing, the type check or a test fails and names it.

The desktop, the CLI and the agent tools all call the host. So start with the host, then add the
parts that people and agents see.

## A recipe

A recipe turns a few settings into a run.

1. Add `packages/anvil-core/src/recipes/<name>.ts` with `defineRecipe`: the schema of its settings,
   what it needs, and the run spec that it makes.
2. Add it to `recipes` in `recipes/index.ts`. The host now accepts it, checks the machine for it,
   and installs its packages on a rented GPU.
3. Add its form to `NewRunDialog/recipes/` in the desktop, and to `recipeForms` there: the name,
   the empty form, the fields, and how the fields become settings.

For an agent tool or a command that starts it, follow the next sections. `run_fine_tune` and
`anvil run fine-tune` are examples.

## A GPU provider

1. Add it to `providers` in `packages/anvil-core/src/providers.ts`: the name and the page where a
   person makes a key.
2. Add its client to `packages/host-service/src/runtime/anvil-places/`, as `runpod.ts` does, and to
   `clients` in `clouds.ts`.
3. Add its logo to `ProviderLogo`, and sample GPUs to `DEMO_GPUS` in the demo host.

## Something new that the host can do

1. Put the work in the part of `anvil-runs` that has the job. `CODEBASE_MAP.md` lists the parts.
   For a new job, add a file and make it in the class `AnvilRuns`.
2. Add a procedure to the file of its feature in
   `packages/host-service/src/trpc/router/anvil-runs/procedures/`. For a new file, add a line to
   `anvil-runs.ts`. Released apps call these names, so do not rename or remove one.
3. If a page calls it, add the demo answer to the file with the same name in
   `apps/desktop/src/renderer/lib/anvil-demo/handlers/`.

## An agent tool and its command

1. Add the tool to the file of its feature in `packages/cli/src/commands/run/mcp/tools/`. For a new
   file, add a line to `training-server.ts`.
2. Add the command as `packages/cli/src/commands/run/<verb>/command.ts`.
3. Give both the same name: `run fine-tune` is `run_fine_tune`, and `run experiment start` is
   `experiment_start`. `tool-parity.test.ts` checks this. An exception goes in its lists, with the
   reason.
4. If the result of the tool can hold text from outside, such as a log or a dataset, add the tool to
   `OUTSIDE_TEXT_TOOLS` in `outside-text.ts`.

## What fails when you forget a step

| Forgotten | What fails |
| --- | --- |
| The form of a recipe | Type check of `apps/desktop` |
| The client of a provider | Type check of `packages/host-service` |
| The logo or demo GPUs of a provider | Type check of `apps/desktop` |
| A procedure file that the router does not use | `procedures/procedures.test.ts` |
| A command without a tool, or a tool without a command | `mcp/tool-parity.test.ts` |
| A demo answer with a wrong name or input | Type check of `apps/desktop` |

A page that calls a procedure with no demo answer shows an error in demo mode only. No check finds
that, so open the page in the demo.
