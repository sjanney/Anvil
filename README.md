<div align="center">

<a href="docs/anvil/training.md"><img width="100%" alt="Train your own AI model with Anvil: pick an open model and your data, watch the loss fall, and try the result. After 13 seconds of training, the model routes a support ticket to billing with high priority, while the model it came from cannot answer." src="docs/anvil/assets/readme/hero.gif" /></a>

### Anvil

The open-source workspace for training open models with Claude Code, Codex, and any coding agent.

[**Get started**](#get-started) &nbsp;&bull;&nbsp; [Documentation](docs/anvil/training.md) &nbsp;&bull;&nbsp; [Contributing](CONTRIBUTING.md) &nbsp;&bull;&nbsp; [Issues](https://github.com/sjanney/Anvil/issues)

[![GitHub stars](https://img.shields.io/github/stars/sjanney/Anvil?style=flat&logo=github)](https://github.com/sjanney/Anvil/stargazers)
[![License](https://img.shields.io/badge/license-MIT-blue?style=flat)](LICENSE.md)

</div>

## Why Anvil

Anvil is the workspace for training open models. You say what you want to improve, and you or your agent does the runs.

- **From idea to a tested model in one app.** Pick a model and data, train, then try the result next to the model it came from.
- **Agents can do the work.** They launch runs, read the metrics, and repeat what worked, inside limits that you set.
- **Results you can trust.** Anvil records the code, data and packages of each run, and does not call a lucky seed a win.
- **Your machine, your data.** Train on a Mac or your own NVIDIA GPUs. Runs and checkpoints stay on your disk.
- **Bring your own script.** Anvil runs any command, and reads the logs of Hugging Face Trainer and ordinary training loops.
- **Use the agents you already have.** Claude Code, Codex, OpenCode, Gemini and any other CLI agent, on your own plans and API keys.

## Get started

There is no packaged download yet, so you run Anvil from source.

1. **Install the tools.** You need [Bun](https://bun.sh/) 1.4.3 or later, [Git](https://git-scm.com/), and Python 3.
2. **Start the app.**
   ```bash
   git clone https://github.com/sjanney/Anvil.git
   cd Anvil
   bun install --frozen-lockfile
   bun run dev:anvil
   ```
   It opens with a local account, and needs no sign-in, Docker or cloud service.
3. **Train your first model.** Choose **Train a tiny model from scratch** and send the prompt. It needs only Python and takes a few seconds.
4. **Fine-tune a real one.** Install the training packages, then open **Runs → New run**.
   ```bash
   python3 -m pip install mlx-lm datasets torch transformers    # Apple chips
   python3 -m pip install torch transformers peft datasets      # NVIDIA GPU or processor
   ```
   Using a virtual environment? Select its Python in **Compute**.
5. **Test it.** Click **Try it** or **Evaluate** on any checkpoint.

The [training guide](docs/anvil/training.md) has the details. Anvil keeps its data in `~/.anvil/local`.

## Features

<table>
<tr>
<td width="50%" valign="middle">

### Fine-tune with LoRA

Pick an open model and a dataset, check the settings, and start. Anvil holds back part of your data and measures the model before and after, so you can see what the training changed. It uses MLX on Apple chips, and PEFT on NVIDIA GPUs or the processor.

[Docs →](docs/anvil/training.md#fine-tune-a-model)

</td>
<td width="50%">
<a href="docs/anvil/training.md#fine-tune-a-model"><img src="docs/anvil/assets/readme/fine-tune.gif" alt="A LoRA fine-tune of SmolLM2-135M starts from a dialog, its loss falls live, and the new checkpoint answers a support ticket next to its base model" width="100%" /></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Agents that run training

Ask Claude Code or Codex in a chat. It can start runs, read their logs and metrics, and tell you what to try next. Anvil messages the agent when a run ends. Prefer to look first? Ask it to propose the run, and nothing starts until you approve it.

For a large job, an agent can lead a [team](docs/anvil/training.md#agent-teams): each worker gets its own workspace, and you follow all of them in **Teams**.

[Docs →](docs/anvil/training.md#let-an-agent-run-it)

</td>
<td width="50%">
<a href="docs/anvil/training.md#let-an-agent-run-it"><img src="docs/anvil/assets/readme/agent-chat.gif" alt="Asking an agent how to benchmark a model; it reads two training runs and answers" width="100%" /></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Live runs

Follow every run while it trains: loss curves, results, checkpoints and logs. Anvil stops a run that diverges, hangs or fills your disk, and says why. Cancel a run and it can save a checkpoint first, then resume it later.

[Docs →](docs/anvil/training.md#limits)

</td>
<td width="50%">
<a href="docs/anvil/training.md#limits"><img src="docs/anvil/assets/readme/home.png" alt="Anvil's Home page with a failed run to fix, a model that is training with its loss curve, a queued run, and the latest results" width="100%" /></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Experiments with a budget

Set a goal, a metric, and a limit on runs and minutes. Anvil groups runs that differ only by seed, and calls a setup better only when every seed agrees.

[Docs →](docs/anvil/training.md#experiments)

</td>
<td width="50%">
<a href="docs/anvil/training.md#experiments"><img src="docs/anvil/assets/readme/experiment.png" alt="An experiment that compares three LoRA ranks with two seeds each and names the best one" width="100%" /></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Compare runs

Put the curves, results and settings of several runs side by side, with only the settings that changed. Anvil tells you when the difference is too close to call.

[Docs →](docs/anvil/training.md#compare-runs)

</td>
<td width="50%">
<a href="docs/anvil/training.md#compare-runs"><img src="docs/anvil/assets/readme/compare.png" alt="Two LoRA runs compared, with overlaid loss curves and a note to repeat them with more seeds" width="100%" /></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Playground and evals

Ask your checkpoint and its base model the same question. Then score both on up to 1,000 of your own examples, and read every answer they got wrong.

[Docs →](docs/anvil/training.md#test-a-model)

</td>
<td width="50%">
<a href="docs/anvil/training.md#test-a-model"><img src="docs/anvil/assets/readme/playground.gif" alt="A fine-tuned model answers a support ticket in the trained format, next to its base model" width="100%" /></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Models and datasets

Browse Hugging Face from the app. Filter to models that fit your machine, preview a dataset before you use it, and see what the models on your disk take up.

[Docs →](docs/anvil/training.md#models-and-datasets)

</td>
<td width="50%">
<a href="docs/anvil/training.md#models-and-datasets"><img src="docs/anvil/assets/readme/models.png" alt="The Models page with providers and a list of open models that fit this machine" width="100%" /></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Your own compute

See your GPUs, memory, disk and queue in one place. GPU runs start side by side when their GPUs are free. Reach another machine over SSH.

[Docs →](docs/anvil/training.md#other-machines)

</td>
<td width="50%">
<a href="docs/anvil/training.md#other-machines"><img src="docs/anvil/assets/readme/compute.png" alt="The Compute page with two GPUs, the run queue, training settings and storage" width="100%" /></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### CLI and MCP server

Do the same from a shell, or give any agent the training tools over MCP. The `anvil` command is ready in the app's terminals.

[Docs →](docs/anvil/training.md#from-the-command-line)

</td>
<td width="50%">

```bash
anvil run starter
anvil run fine-tune --model MODEL --dataset data.jsonl
anvil run list
anvil run logs RUN_ID
anvil run again RUN_ID --seed 2
anvil run compare RUN_ID RUN_ID
anvil run mcp
```

</td>
</tr>
</table>

The videos of fine-tuning and the Playground, and the experiment, show real runs of a small model (SmolLM2-135M) on an M4 Pro. The videos are sped up. The others use the demo data that comes with the app. To see it, turn on **Demo mode** in **Settings → General**.

Anvil also has what Paradev offers on your own machine: a Git worktree for each task, agents in parallel as a chat or in a terminal, a diff viewer, an in-app browser, themes, and 18 languages.

## Supported agents

Use the agent plans and API keys you already have. These agents are built in, and you can add any other CLI agent. The training skills come with the app.

<img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/amp.svg" />&nbsp;[Amp Code](https://ampcode.com/) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/antigravity.svg" />&nbsp;[Antigravity CLI](https://antigravity.google/) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/claude.svg" />&nbsp;[Claude Code](https://github.com/anthropics/claude-code) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/codex-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/codex.svg" /></picture>&nbsp;[OpenAI Codex CLI](https://github.com/openai/codex) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/cursor.svg" />&nbsp;[Cursor Agent](https://docs.cursor.com/agent) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/droid-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/droid.svg" /></picture>&nbsp;[Droid](https://www.factory.ai/) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/fx-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/fx.svg" /></picture>&nbsp;[fx](https://fx.sh/) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/gemini.svg" />&nbsp;[Gemini CLI](https://github.com/google-gemini/gemini-cli) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/copilot-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/copilot.svg" /></picture>&nbsp;[GitHub Copilot](https://github.com/features/copilot) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/grok-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/grok.svg" /></picture>&nbsp;[Grok](https://x.ai/) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/hermes-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/hermes.svg" /></picture>&nbsp;[Hermes](https://github.com/NousResearch/hermes-agent) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/muse-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/muse.svg" /></picture>&nbsp;[Muse Code](https://developer.meta.com/ai/products/muse-code/) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/devin-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/devin.svg" /></picture>&nbsp;[Devin](https://devin.ai/cli) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/kimi-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/kimi.svg" /></picture>&nbsp;[Kimi Code](https://www.kimi.com/) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/kiro.svg" />&nbsp;[Kiro](https://kiro.dev/cli/) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/mastracode-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/mastracode.svg" /></picture>&nbsp;[Mastra Code](https://mastra.ai/) &nbsp;·&nbsp; <img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/vibe.svg" />&nbsp;[Mistral Vibe](https://mistral.ai/) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/pi-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/pi.svg" /></picture>&nbsp;[Oh My Pi](https://github.com/can1357/oh-my-pi) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/opencode-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/opencode.svg" /></picture>&nbsp;[OpenCode](https://github.com/opencode-ai/opencode) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/pi-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/pi.svg" /></picture>&nbsp;[Pi](https://github.com/badlogic/pi-mono/tree/main/packages/coding-agent) &nbsp;·&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="packages/ui/src/assets/icons/preset-icons/polygraph-white.svg" /><img height="16" valign="middle" alt="" src="packages/ui/src/assets/icons/preset-icons/polygraph.svg" /></picture>&nbsp;[Polygraph](https://trypolygraph.com/)

<details>
<summary><strong>FAQ</strong></summary>
<br />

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

No, an agent starts a run directly when you ask for one. If you want to check it first, ask the agent to propose the run. Limits on time, disk space and queued runs apply to every run.

</details>

<details>
<summary>What happens to a run when I quit?</summary>
<br />

Training stops, and Anvil warns you before you quit. The script gets 30 seconds to save a checkpoint, and you can resume the run from it later.

</details>

<details>
<summary>Can I reproduce an old run?</summary>
<br />

Anvil saves the code of a Git project at launch, with uncommitted changes, and records the packages and a fingerprint of the data. **Run again** reports what changed since then. Packages and data are recorded, not copied.

</details>

<details>
<summary>Does Anvil send my data anywhere?</summary>
<br />

Training, evals and the Playground run on your machine. Anvil contacts Hugging Face when you search or download, and your coding agent sends what it reads to its own provider.

</details>

</details>

## Contributing

Bug reports, ideas and pull requests are welcome. Start the app with `bun run dev:anvil`, and read [CONTRIBUTING.md](CONTRIBUTING.md) for the checks to run and how to open a pull request. The [codebase map](docs/anvil/CODEBASE_MAP.md) shows where things live, and the [fork strategy](docs/anvil/FORK_STRATEGY.md) explains how Anvil keeps up with Paradev.

<a href="https://github.com/sjanney/Anvil/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=sjanney/Anvil&max=48" alt="Contributors to Anvil and Paradev" />
</a>

## Community

- **[Star this repo](https://github.com/sjanney/Anvil)** to follow along
- **[GitHub Issues](https://github.com/sjanney/Anvil/issues)**: report bugs, request features, and ask questions
- **[Security policy](SECURITY.md)**: report a vulnerability privately

## License

Anvil is open source under the [MIT License](LICENSE.md). You can use, modify and share it.

It is built on [Paradev](https://github.com/paradevai/paradev), © Superset Inc., also under the MIT License. Thank you to everyone who made it. "Paradev" and the names of the agents and models above belong to their owners.
