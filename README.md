<div align="center">

<a href="https://anvil-ide.vercel.app"><img src="docs/anvil/assets/readme/banner.png" alt="Anvil: train open models with Claude Code, Codex, and any coding agent. The app shows a list of runs, and an open run with its loss curves that is better than every earlier run, but not proven yet." width="100%" /></a>

[**Website**](https://anvil-ide.vercel.app) &nbsp;&bull;&nbsp; [Get started](#get-started) &nbsp;&bull;&nbsp; [Training guide](docs/anvil/training.md) &nbsp;&bull;&nbsp; [Roadmap](#roadmap) &nbsp;&bull;&nbsp; [Contributing](CONTRIBUTING.md)

[![GitHub stars](https://img.shields.io/github/stars/sjanney/Anvil?style=flat&logo=github&color=f26b2b&labelColor=171512)](https://github.com/sjanney/Anvil/stargazers)
[![CI](https://img.shields.io/github/actions/workflow/status/sjanney/Anvil/anvil-ci.yml?branch=main&style=flat&label=CI&labelColor=171512)](https://github.com/sjanney/Anvil/actions/workflows/anvil-ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-f26b2b?style=flat&labelColor=171512)](LICENSE.md)
[![Platforms: macOS and Linux](https://img.shields.io/badge/platform-macOS%20%7C%20Linux-f26b2b?style=flat&labelColor=171512)](#get-started)

</div>

## Why Anvil

Anvil is a desktop app for training open models, with a coding agent doing as much of the work as you like. You pick a model and some data, train, and then try the result next to the model you started from. An agent can start runs, read the metrics and repeat what worked, within limits you set.

Training runs on a Mac or on your own NVIDIA GPUs, and runs and checkpoints stay on your disk. For each run, Anvil records the code, data and packages. It also won't call a lucky seed a win.

You can use your own training script too. Anvil runs any command and can read the logs from Hugging Face Trainer and ordinary training loops.

## Get started

### Download the app

Get the installer from the [latest release](https://github.com/sjanney/Anvil/releases/latest). Training also needs [Git](https://git-scm.com/) and Python 3.

- **Mac:** open `Anvil-arm64.dmg` (Apple chips) or `Anvil-x64.dmg` (Intel) and drag Anvil into **Applications**.
- **Linux:** use `Anvil-x86_64.AppImage` or the `.deb` package.

The first time you open Anvil on a Mac, macOS says that Apple could not verify it, because Anvil isn't notarized by Apple. Click **Done**, open **System Settings → Privacy & Security**, and choose **Open Anyway** next to the message about Anvil. You only do this once.

### Run from source

**1. Install the tools.** You need [Bun](https://bun.sh/) 1.4.3 or later, [Git](https://git-scm.com/), Python 3, and a C++ compiler (on a Mac: `xcode-select --install`).

**2. Start the app.** It opens with a local account, so there's no sign-in, Docker or cloud service to set up.

```bash
git clone --depth 1 https://github.com/sjanney/Anvil.git
cd Anvil
bun install --frozen-lockfile
bun run dev:anvil
```

**3. Train your first model.** Choose **Train a tiny model from scratch** and send the prompt. All it needs is Python, and it takes a few seconds.

**4. Fine-tune a real one.** Install the training packages (up to 6 GB), then open **Runs** and choose **+ → New run**.

```bash
python3 -m pip install mlx-lm datasets torch transformers    # Apple chips
python3 -m pip install torch transformers peft datasets      # NVIDIA GPU or processor
```

If you use a virtual environment, select its Python in **Compute → Limits**. The [training guide](docs/anvil/training.md) has the rest.

> [!TIP]
> If you just want to look around, turn on **Demo mode** in **Settings → General** to fill every page with sample data.

## Features

### Fine-tune a model and watch it learn

Pick an open model and a dataset and hit start. You can watch the loss curve as it trains. Anvil holds back some of your data so it can measure the model before and after. The run below, on a 135M model, took 16 seconds. Under the hood it's MLX on Apple chips and PEFT on NVIDIA GPUs or the CPU. [Docs →](docs/anvil/training.md#fine-tune-a-model)

<a href="docs/anvil/training.md#fine-tune-a-model"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/anvil/assets/readme/fine-tune.png" /><img src="docs/anvil/assets/readme/fine-tune.avif" alt="A LoRA fine-tune of SmolLM2-135M starts from the New run dialog, its loss falls live, and Anvil says that the result is better but not proven yet" width="100%" /></picture></a>

### Know when a result is real

Set a goal, a metric, and a budget of runs and minutes. Anvil groups runs that differ only by seed, and only calls a setup better if the gap is larger than the seeds can explain. If a win could be luck, it tells you, and says how many more seeds to run. [Docs →](docs/anvil/training.md#experiments)

<a href="docs/anvil/training.md#experiments"><img src="docs/anvil/assets/readme/experiment.png" alt="An experiment with three adapter sizes and two seeds each. Anvil says that rank 16 is better than the baseline with every seed, and shows the curves, each seed and the budget that is left." width="100%" /></a>

### Check any agent loop

Loops such as [autoresearch](https://github.com/karpathy/autoresearch) try a change, run it once and keep it if the score went up. But one run can get lucky. The referee runs the kept changes again with new seeds and tells you which ones hold up. It shows you the plan and asks before it runs your code. [Docs →](docs/anvil/audit.md)

```bash
anvil audit results.tsv --dry-run            # show the plan, run nothing
anvil audit results.tsv --report audit.md    # ask, run, and write a report
```

Don't want the app? There's a [plugin for Claude Code and Codex](docs/anvil/referee-plugin.md), so an agent can check its own results before it reports them. All it needs is git and Node.js 20.

### Let an agent run the training

Ask Claude Code or Codex in a chat. It starts runs, reads the logs and metrics, and suggests what to try next. Anvil messages the agent when a run ends, so it can keep working while you're away. If you'd rather check a run first, ask the agent to propose it, and nothing starts until you approve. [Docs →](docs/anvil/training.md#let-an-agent-run-it)

<a href="docs/anvil/training.md#let-an-agent-run-it"><img src="docs/anvil/assets/readme/agent-chat.png" alt="A chat with an agent. Its reply holds live cards: an eval that went from 64% to 82%, and a training run with its loss curve." width="100%" /></a>

### See all your compute in one place

One page shows your GPUs, memory, disk and queue. You can add another machine over SSH, or rent a GPU from Runpod or Baseten. Paid runs stay off until you set a limit per run and per month, and an agent can only propose one. Support for them is new, so [start small](docs/anvil/training.md#other-machines). [Docs →](docs/anvil/training.md#other-machines)

<a href="docs/anvil/training.md#other-machines"><img src="docs/anvil/assets/readme/compute.png" alt="The Compute page: two GPUs with their usage, a timeline of who used what, machines over SSH, and Runpod." width="100%" /></a>

### More in the app

<table>
<tr>
<td width="42%" valign="middle">

### Compare runs

Select a few runs to see their curves and results side by side, along with the settings that differ.

[Docs →](docs/anvil/training.md#compare-runs)

</td>
<td width="58%">
<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/anvil/assets/readme/compare.png" /><img src="docs/anvil/assets/readme/compare.avif" alt="Three runs are selected and compared, with their loss curves, results and the one setting that changed" width="100%" /></picture>
</td>
</tr>
<tr>
<td width="42%" valign="middle">

### Playground and evals

Ask your checkpoint and its base model the same question. You can also score both on up to 1,000 of your own examples and read every answer they got wrong.

[Docs →](docs/anvil/training.md#test-a-model)

</td>
<td width="58%">
<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/anvil/assets/readme/playground.png" /><img src="docs/anvil/assets/readme/playground.avif" alt="A fine-tuned model answers a support ticket in the trained format, next to its base model" width="100%" /></picture>
</td>
</tr>
<tr>
<td width="42%" valign="middle">

### Models and datasets

Browse Hugging Face and see whether your machine can run a model, fine-tune it, or train every weight.

[Docs →](docs/anvil/training.md#models-and-datasets)

</td>
<td width="58%">
<img src="docs/anvil/assets/readme/models.png" alt="The Models page shows how much memory each open model needs on this machine" width="100%" />
</td>
</tr>
<tr>
<td width="42%" valign="middle">

### Agent teams

For big jobs, one agent can lead and hand out tasks to others. Each worker gets its own workspace and branch, and you can follow all of them.

[Docs →](docs/anvil/training.md#agent-teams)

</td>
<td width="58%">
<img src="docs/anvil/assets/readme/teams.png" alt="A team with four tasks: one is done, one is in work, one is blocked and one waits" width="100%" />
</td>
</tr>
<tr>
<td width="42%" valign="middle">

### Run safety and reruns

Anvil stops runs that diverge, hang or fill your disk, and says why. A cancelled run can save a checkpoint first so you can resume it later. You can also repeat a run with its exact code.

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
anvil run evaluate --model MODEL --examples test.jsonl --name "Test"
anvil run mcp
```

</td>
</tr>
</table>

<sub>Fine-tuning, the experiment, the comparison, the Playground and the Models page show real runs of SmolLM2-135M on an M4 Pro, with the waiting time cut. The banner, chat, Compute and Teams pictures use the app's demo data.</sub>

You also get what Paradev does locally: a Git worktree per task, parallel agents in chats or terminals, a diff viewer, an in-app browser, themes, and 18 languages.

## Supported agents

Bring the agent plans and API keys you already have. These are built in, you can add any other CLI agent, and the training skills ship with the app.

<img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/amp.svg" />&nbsp;[Amp Code](https://ampcode.com/) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/antigravity.svg" />&nbsp;[Antigravity CLI](https://antigravity.google/) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/claude.svg" />&nbsp;[Claude Code](https://github.com/anthropics/claude-code) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/codex-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/codex.svg" /></picture>&nbsp;[OpenAI Codex CLI](https://github.com/openai/codex) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/cursor.svg" />&nbsp;[Cursor Agent](https://docs.cursor.com/agent) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/droid-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/droid.svg" /></picture>&nbsp;[Droid](https://www.factory.ai/) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/fx-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/fx.svg" /></picture>&nbsp;[fx](https://fx.sh/) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/gemini.svg" />&nbsp;[Gemini CLI](https://github.com/google-gemini/gemini-cli) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/copilot-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/copilot.svg" /></picture>&nbsp;[GitHub Copilot](https://github.com/features/copilot) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/grok-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/grok.svg" /></picture>&nbsp;[Grok](https://x.ai/) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/hermes-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/hermes.svg" /></picture>&nbsp;[Hermes](https://github.com/NousResearch/hermes-agent) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/muse-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/muse.svg" /></picture>&nbsp;[Muse Code](https://developer.meta.com/ai/products/muse-code/) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/devin-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/devin.svg" /></picture>&nbsp;[Devin](https://devin.ai/cli) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/kimi-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/kimi.svg" /></picture>&nbsp;[Kimi Code](https://www.kimi.com/) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/kiro.svg" />&nbsp;[Kiro](https://kiro.dev/cli/) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/mastracode-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/mastracode.svg" /></picture>&nbsp;[Mastra Code](https://mastra.ai/) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/vibe.svg" />&nbsp;[Mistral Vibe](https://mistral.ai/) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/pi-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/pi.svg" /></picture>&nbsp;[Oh My Pi](https://github.com/can1357/oh-my-pi) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/opencode-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/opencode.svg" /></picture>&nbsp;[OpenCode](https://github.com/opencode-ai/opencode) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/pi-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/pi.svg" /></picture>&nbsp;[Pi](https://github.com/badlogic/pi-mono/tree/main/packages/coding-agent) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/polygraph-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/polygraph.svg" /></picture>&nbsp;[Polygraph](https://trypolygraph.com/)

## FAQ

<details>
<summary>What is Anvil?</summary>
<br />

It's a desktop app for training, fine-tuning and testing open models with your coding agent. Training happens on your own machine, and that's where your data, runs and checkpoints stay.

</details>

<details>
<summary>How is Anvil related to Paradev?</summary>
<br />

Anvil started as a fork of [Paradev](https://github.com/paradevai/paradev), the open-source workspace for coding agents (MIT). We added training and kept the rest: parallel workspaces, chats, terminals, diffs and the browser. It's a separate project, and the Paradev team doesn't make or support it.

</details>

<details>
<summary>Do I need a GPU?</summary>
<br />

Not to get started. The starter model trains on any CPU in a few seconds, and small LoRA runs work fine on Apple chips. For bigger models you'll want an NVIDIA GPU on Linux, or a Mac with enough memory. Not sure what fits? The Models page can show you only the ones that do.

</details>

<details>
<summary>Which platforms does it run on?</summary>
<br />

Mainly macOS. It also runs on Linux, and that's what you need for NVIDIA GPUs. Windows isn't supported yet, but it's planned. You can follow along in [issue #41](https://github.com/sjanney/Anvil/issues/41).

</details>

<details>
<summary>What data can I fine-tune on?</summary>
<br />

A JSONL, CSV or Parquet file in your project, or a dataset on Hugging Face. Each row needs a prompt and an answer, a list of messages, or plain text.

</details>

<details>
<summary>Can I use my own training script?</summary>
<br />

Yes, please do. Anvil runs any command from your project and reads `metrics.json`, `metrics.jsonl` and `checkpoints/` from the run folder. It also picks up Hugging Face Trainer logs and lines such as `step 10 loss 0.5`. See [custom scripts](docs/anvil/training.md#your-own-script).

</details>

<details>
<summary>Does an agent need my approval to start training?</summary>
<br />

Not for free runs on your own machine. If you'd rather check a run first, ask the agent to propose it. Every run has limits on time, disk space and queueing, and anything that costs money always needs your approval.

</details>

<details>
<summary>What happens to a run when I quit?</summary>
<br />

If it's on your computer, it stops. Anvil warns you first, and the script gets 30 seconds to save a checkpoint, so you can pick it up later. Runs on an SSH machine or a rented GPU keep going without the app.

</details>

<details>
<summary>Can I reproduce an old run?</summary>
<br />

If your project uses Git, yes. Anvil saves the code when the run starts, including changes you haven't committed. It also writes down your packages and a fingerprint of your data, though it doesn't copy those. **Run again** then tells you what's changed since.

</details>

<details>
<summary>Does Anvil send my data anywhere?</summary>
<br />

Not your training data, unless you train on another machine or upload a result yourself. There are also no analytics or crash reports when you start it with `bun run dev:anvil`. It does connect to a few things, and here's the whole list as far as we know:

- **Hugging Face**, when you search for or download a model or dataset.
- **models.dev**, to download a public list of AI models and their limits.
- **Your coding agent** sends what it reads to its own provider.
- **The provider of each agent that you are signed in to**, such as Anthropic or OpenAI, every few minutes to show how much of your plan is left. Anvil uses the agent's own login for this.
- **ChatGPT**, when you dictate a message and Codex is signed in to ChatGPT. It gets the recording. Without that sign-in, your Mac turns the speech into text itself, and the recording stays on it.
- **GitHub**, to look for and download new versions of Anvil when you use the installed app, for the pull requests of your projects if you use the `gh` command, and for the picture of a project's owner.
- **The Git server of your project**, to see if its main branch has changed. This only downloads.
- **The website behind a link in a chat**, when you point at the link, to show a preview.
- **Your SSH machines, Runpod and Baseten**, only if you add them. A run there gets a copy of the code and data that it needs.

The website is separate from the app. It counts its visitors with Vercel Web Analytics.

Improvements are tracked in [issue #13](https://github.com/sjanney/Anvil/issues/13).

</details>

## Roadmap

Anvil is young and changing fast. The plan is split into three milestones:

| Milestone | What it brings |
|:--|:--|
| [Trust](https://github.com/sjanney/Anvil/milestone/1) | Correct, repeatable training, safe checkpoints, and fair verdicts |
| [Daily use](https://github.com/sjanney/Anvil/milestone/2) | An easy first run, work that survives the night, and better charts |
| [Big features](https://github.com/sjanney/Anvil/milestone/3) | Overnight research, preference training, and export to Ollama and LM Studio |

Missing something? [Tell us](https://github.com/sjanney/Anvil/issues/new/choose).

## Contributing

Bug reports, ideas and pull requests are all welcome. Start the app with `bun run dev:anvil`, and read [CONTRIBUTING.md](CONTRIBUTING.md) for the checks to run and how to open a pull request. The [codebase map](docs/anvil/CODEBASE_MAP.md) shows where things live, and the [fork strategy](docs/anvil/FORK_STRATEGY.md) explains how Anvil keeps up with Paradev.

<a href="https://github.com/sjanney/Anvil/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=sjanney/Anvil&max=48" alt="Contributors to Anvil and Paradev" />
</a>

## Community

- **[Star this repo](https://github.com/sjanney/Anvil)** if you find Anvil useful. It helps other people find it.
- **[GitHub Issues](https://github.com/sjanney/Anvil/issues)**: report bugs, request features, and ask questions
- **[Security policy](SECURITY.md)**: report a vulnerability privately

## License

Anvil is [MIT licensed](LICENSE.md), so you can use, modify and share it.

It's built on [Paradev](https://github.com/paradevai/paradev), © Superset Inc., also under the MIT License. Thanks to everyone who made it. "Paradev" and the names of the agents and models above belong to their owners.
