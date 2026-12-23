<div align="center">

<img src="docs/anvil/assets/icon.svg" alt="" width="88" />

<h1>Anvil</h1>

**Train open models with Claude Code, Codex, and any coding agent.**<br />
Open source. On your own machine.

[**Get started**](#get-started) &nbsp;&bull;&nbsp; [Training guide](docs/anvil/training.md) &nbsp;&bull;&nbsp; [Roadmap](#roadmap) &nbsp;&bull;&nbsp; [Contributing](CONTRIBUTING.md)

[![GitHub stars](https://img.shields.io/github/stars/sjanney/Anvil?style=flat&logo=github&color=f26b2b&labelColor=171512)](https://github.com/sjanney/Anvil/stargazers)
[![CI](https://img.shields.io/github/actions/workflow/status/sjanney/Anvil/anvil-ci.yml?branch=main&style=flat&label=CI&labelColor=171512)](https://github.com/sjanney/Anvil/actions/workflows/anvil-ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-f26b2b?style=flat&labelColor=171512)](LICENSE.md)
[![Platforms: macOS and Linux](https://img.shields.io/badge/platform-macOS%20%7C%20Linux-f26b2b?style=flat&labelColor=171512)](#get-started)

<a href="docs/anvil/training.md"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/anvil/assets/readme/hero.png" /><img src="docs/anvil/assets/readme/hero.avif" alt="Train your own AI model with Anvil: pick an open model and your data, watch the loss fall, and see whether the result is proven. After 16 seconds of training, the model sends a support ticket to billing with high priority, while the model it came from cannot answer." width="100%" /></picture></a>

<sub>A real run on an M4 Pro. The waiting time is cut.</sub>

</div>

## Why Anvil

You say what you want to improve. You or your agent does the runs, and Anvil keeps the results honest.

- **From idea to a tested model in one app.** Pick a model and data, train, then try the result next to the model it came from.
- **Agents do the work.** They start runs, read the metrics, and repeat what worked, inside limits that you set.
- **Results you can trust.** Anvil records the code, data and packages of each run, and does not call a lucky seed a win.
- **Your machine, your data.** Train on a Mac or your own NVIDIA GPUs. Runs and checkpoints stay on your disk.
- **Bring your own script.** Anvil runs any command, and reads the logs of Hugging Face Trainer and ordinary training loops.

## Get started

You run Anvil from source for now. An installer is [on the way](https://github.com/sjanney/Anvil/issues/8).

**1. Install the tools.** You need [Bun](https://bun.sh/) 1.4.3 or later, [Git](https://git-scm.com/), Python 3, and a C++ compiler (on a Mac: `xcode-select --install`).

**2. Start the app.** It opens with a local account, and needs no sign-in, Docker or cloud service.

```bash
git clone --depth 1 https://github.com/sjanney/Anvil.git
cd Anvil
bun install --frozen-lockfile
bun run dev:anvil
```

**3. Train your first model.** Choose **Train a tiny model from scratch** and send the prompt. It needs only Python and takes a few seconds.

**4. Fine-tune a real one.** Install the training packages (up to 5 GB), then open **Runs** and choose **+ → New run**.

```bash
python3 -m pip install mlx-lm datasets torch transformers    # Apple chips
python3 -m pip install torch transformers peft datasets      # NVIDIA GPU or processor
```

Using a virtual environment? Select its Python in **Compute → Limits**. The [training guide](docs/anvil/training.md) has the rest.

> [!TIP]
> Just looking? Turn on **Demo mode** in **Settings → General** to fill every page with sample data.

## Features

### Know when a result is real

Set a goal, a metric, and a budget of runs and minutes. Anvil groups the runs that differ only by seed, and calls a setup better only when every seed agrees. If a win can be luck, it says so. [Docs →](docs/anvil/training.md#experiments)

<a href="docs/anvil/training.md#experiments"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/anvil/assets/readme/experiment.png" /><img src="docs/anvil/assets/readme/experiment.avif" alt="An experiment with three adapter sizes and two seeds each. Anvil says that rank 16 is better than the baseline with every seed, and shows the curves, each seed and the budget that is left." width="100%" /></picture></a>

### Let an agent run the training

Ask Claude Code or Codex in a chat. It starts runs, reads their logs and metrics, and tells you what to try next. Anvil messages the agent when a run ends, so work goes on while you are away. Prefer to look first? Ask it to propose the run, and nothing starts until you approve it. [Docs →](docs/anvil/training.md#let-an-agent-run-it)

<a href="docs/anvil/training.md#let-an-agent-run-it"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/anvil/assets/readme/agent-chat.png" /><img src="docs/anvil/assets/readme/agent-chat.avif" alt="A chat with an agent. Its reply holds live cards of an eval and a training run, and it answers how to benchmark the model." width="100%" /></picture></a>

### See all your compute in one place

Your GPUs, memory, disk and queue are on one page. Add another machine over SSH, or rent a GPU from Runpod with a limit for each run and each month. Paid runs are off until you set those limits, and an agent can only propose one. SSH and Runpod are new, so [start small](docs/anvil/training.md#other-machines). [Docs →](docs/anvil/training.md#other-machines)

<a href="docs/anvil/training.md#other-machines"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/anvil/assets/readme/compute.png" /><img src="docs/anvil/assets/readme/compute.avif" alt="The Compute page: two GPUs with their usage, a timeline of who used what, a machine over SSH, Runpod prices, and the costs of the month." width="100%" /></picture></a>

### More in the app

<table>
<tr>
<td width="42%" valign="middle">

### Fine-tune with LoRA

Pick an open model and a dataset, and start. Anvil holds back part of your data and measures the model before and after. It uses MLX on Apple chips, and PEFT on NVIDIA GPUs or the processor.

[Docs →](docs/anvil/training.md#fine-tune-a-model)

</td>
<td width="58%">
<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/anvil/assets/readme/fine-tune.png" /><img src="docs/anvil/assets/readme/fine-tune.avif" alt="A LoRA fine-tune of SmolLM2-135M starts from a dialog, and its loss falls live" width="100%" /></picture>
</td>
</tr>
<tr>
<td width="42%" valign="middle">

### Compare runs

Select runs to put their curves, results and settings side by side. You see only the settings that changed.

[Docs →](docs/anvil/training.md#compare-runs)

</td>
<td width="58%">
<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/anvil/assets/readme/compare.png" /><img src="docs/anvil/assets/readme/compare.avif" alt="Three runs are selected and compared, with their loss curves, results and the one setting that changed" width="100%" /></picture>
</td>
</tr>
<tr>
<td width="42%" valign="middle">

### Playground and evals

Ask your checkpoint and its base model the same question. Then score both on up to 1,000 of your own examples, and read every answer they got wrong.

[Docs →](docs/anvil/training.md#test-a-model)

</td>
<td width="58%">
<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/anvil/assets/readme/playground.png" /><img src="docs/anvil/assets/readme/playground.avif" alt="A fine-tuned model answers a support ticket in the trained format, next to its base model" width="100%" /></picture>
</td>
</tr>
<tr>
<td width="42%" valign="middle">

### Models and datasets

Browse Hugging Face and see what fits your machine: whether you can run a model, fine-tune it, or train every weight.

[Docs →](docs/anvil/training.md#models-and-datasets)

</td>
<td width="58%">
<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/anvil/assets/readme/models.png" /><img src="docs/anvil/assets/readme/models.avif" alt="The Models page shows how much memory each open model needs on this machine" width="100%" /></picture>
</td>
</tr>
<tr>
<td width="42%" valign="middle">

### Agent teams

For a large job, one agent leads and gives tasks to others. Each worker gets its own workspace and branch, and you follow all of them.

[Docs →](docs/anvil/training.md#agent-teams)

</td>
<td width="58%">
<img src="docs/anvil/assets/readme/teams.png" alt="A team with four tasks: one is done, one is in work, one is blocked and one waits" width="100%" />
</td>
</tr>
<tr>
<td width="42%" valign="middle">

### Runs that look after themselves

Anvil stops a run that diverges, hangs or fills your disk, and says why. Cancel a run and it can save a checkpoint first, then resume it later. Repeat a run with its exact code.

[Docs →](docs/anvil/training.md#limits)

</td>
<td width="58%">

```bash
# The same from a shell, or over MCP
anvil run fine-tune --model MODEL --dataset data.jsonl
anvil run list
anvil run logs RUN_ID
anvil run again RUN_ID --seed 2
anvil run resume RUN_ID
anvil run compare RUN_ID RUN_ID
anvil run mcp
```

</td>
</tr>
</table>

<sub>The videos of training, experiments, comparison, models and the Playground show the real app with real runs of SmolLM2-135M on an M4 Pro. The chat, Compute and Teams pictures use the demo data that comes with the app.</sub>

Anvil also has what Paradev offers on your own machine: a Git worktree for each task, agents in parallel as a chat or in a terminal, a diff viewer, an in-app browser, themes, and 18 languages.

## Supported agents

Use the agent plans and API keys you already have. These agents are built in, and you can add any other CLI agent. The training skills come with the app.

<img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/amp.svg" />&nbsp;[Amp Code](https://ampcode.com/) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/antigravity.svg" />&nbsp;[Antigravity CLI](https://antigravity.google/) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/claude.svg" />&nbsp;[Claude Code](https://github.com/anthropics/claude-code) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/codex-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/codex.svg" /></picture>&nbsp;[OpenAI Codex CLI](https://github.com/openai/codex) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/cursor.svg" />&nbsp;[Cursor Agent](https://docs.cursor.com/agent) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/droid-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/droid.svg" /></picture>&nbsp;[Droid](https://www.factory.ai/) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/fx-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/fx.svg" /></picture>&nbsp;[fx](https://fx.sh/) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/gemini.svg" />&nbsp;[Gemini CLI](https://github.com/google-gemini/gemini-cli) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/copilot-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/copilot.svg" /></picture>&nbsp;[GitHub Copilot](https://github.com/features/copilot) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/grok-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/grok.svg" /></picture>&nbsp;[Grok](https://x.ai/) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/hermes-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/hermes.svg" /></picture>&nbsp;[Hermes](https://github.com/NousResearch/hermes-agent) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/muse-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/muse.svg" /></picture>&nbsp;[Muse Code](https://developer.meta.com/ai/products/muse-code/) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/devin-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/devin.svg" /></picture>&nbsp;[Devin](https://devin.ai/cli) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/kimi-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/kimi.svg" /></picture>&nbsp;[Kimi Code](https://www.kimi.com/) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/kiro.svg" />&nbsp;[Kiro](https://kiro.dev/cli/) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/mastracode-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/mastracode.svg" /></picture>&nbsp;[Mastra Code](https://mastra.ai/) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/vibe.svg" />&nbsp;[Mistral Vibe](https://mistral.ai/) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/pi-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/pi.svg" /></picture>&nbsp;[Oh My Pi](https://github.com/can1357/oh-my-pi) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/opencode-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/opencode.svg" /></picture>&nbsp;[OpenCode](https://github.com/opencode-ai/opencode) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/pi-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/pi.svg" /></picture>&nbsp;[Pi](https://github.com/badlogic/pi-mono/tree/main/packages/coding-agent) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/polygraph-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/polygraph.svg" /></picture>&nbsp;[Polygraph](https://trypolygraph.com/)

## FAQ

<details>
<summary>What is Anvil?</summary>
<br />

Anvil is a desktop app for training, fine-tuning and testing open models with coding agents. Training runs on your own machine, and your data, runs and checkpoints stay there.

</details>

<details>
<summary>How is Anvil related to Paradev?</summary>
<br />

Anvil is a fork of [Paradev](https://github.com/paradevai/paradev), the open-source workspace for coding agents (MIT). Anvil adds the training side and keeps the rest: parallel workspaces, chats, terminals, diffs, and the browser. It is a separate project and is not made or supported by the Paradev team.

</details>

<details>
<summary>Do I need a GPU?</summary>
<br />

No. The starter model trains on any processor in a few seconds, and small LoRA runs work on an Apple chip. For larger models you need an NVIDIA GPU on Linux or a Mac with enough memory. The Models page can show only what fits your machine.

</details>

<details>
<summary>Which platforms does it run on?</summary>
<br />

macOS is the main platform. Training runs also work on a Linux host, and NVIDIA GPUs need Linux. Windows is not supported.

</details>

<details>
<summary>What data can I fine-tune on?</summary>
<br />

A JSONL, CSV or Parquet file in your project, or a dataset on Hugging Face. Each row needs a prompt and an answer, a list of messages, or plain text.

</details>

<details>
<summary>Can I use my own training script?</summary>
<br />

Yes. Anvil runs any command from your project and reads `metrics.json`, `metrics.jsonl` and `checkpoints/` from the run folder. It also picks up Hugging Face Trainer logs and lines such as `step 10 loss 0.5`. See [custom scripts](docs/anvil/training.md#your-own-script).

</details>

<details>
<summary>Does an agent need my approval to start training?</summary>
<br />

No, an agent starts a run directly when you ask for one. If you want to check it first, ask the agent to propose the run. Limits on time, disk space and queued runs apply to every run. A run that costs money always needs your approval.

</details>

<details>
<summary>What happens to a run when I quit?</summary>
<br />

A run on this machine stops, and Anvil warns you before you quit. The script gets 30 seconds to save a checkpoint, and you can resume the run from it later. A run on an SSH machine or a rented GPU goes on without the app.

</details>

<details>
<summary>Can I reproduce an old run?</summary>
<br />

Anvil saves the code of a Git project at launch, with uncommitted changes, and records the packages and a fingerprint of the data. **Run again** reports what changed since then. Packages and data are recorded, not copied.

</details>

<details>
<summary>Does Anvil send my data anywhere?</summary>
<br />

Not your training data, and there are no analytics or crash reports when you start it with `bun run dev:anvil`. These connections are part of what the app does:

- **Hugging Face**, when you search for or download a model or dataset.
- **Your coding agent** sends what it reads to its own provider.
- **GitHub**, for the pull requests of your projects, if you use the `gh` command.
- **Your SSH machines and Runpod**, only if you add them. A run there gets a copy of the code and data that it needs.

To make this better, see [issue #13](https://github.com/sjanney/Anvil/issues/13).

</details>

## Roadmap

Anvil is young and changes quickly. The plan is public, in three milestones:

| Milestone | What it brings |
|:--|:--|
| [Trust](https://github.com/sjanney/Anvil/milestone/1) | Correct, repeatable training, safe checkpoints, and fair verdicts |
| [Daily use](https://github.com/sjanney/Anvil/milestone/2) | An easy first run, work that survives the night, and better charts |
| [Big features](https://github.com/sjanney/Anvil/milestone/3) | Overnight research, preference training, and export to Ollama and LM Studio |

[Tell us what you need](https://github.com/sjanney/Anvil/issues/new/choose) if it is not there.

## Contributing

Bug reports, ideas and pull requests are welcome. Start the app with `bun run dev:anvil`, and read [CONTRIBUTING.md](CONTRIBUTING.md) for the checks to run and how to open a pull request. The [codebase map](docs/anvil/CODEBASE_MAP.md) shows where things live, and the [fork strategy](docs/anvil/FORK_STRATEGY.md) explains how Anvil keeps up with Paradev.

<a href="https://github.com/sjanney/Anvil/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=sjanney/Anvil&max=48" alt="Contributors to Anvil and Paradev" />
</a>

## Community

- **[Star this repo](https://github.com/sjanney/Anvil)** if Anvil is useful to you. It helps others find it
- **[GitHub Issues](https://github.com/sjanney/Anvil/issues)**: report bugs, request features, and ask questions
- **[Security policy](SECURITY.md)**: report a vulnerability privately

## License

Anvil is open source under the [MIT License](LICENSE.md). You can use, modify and share it.

It is built on [Paradev](https://github.com/paradevai/paradev), © Superset Inc., also under the MIT License. Thank you to everyone who made it. "Paradev" and the names of the agents and models above belong to their owners.
