---
name: anvil-train-model
description: Train a model from scratch or fine-tune a model in Anvil, from choosing a recipe through approval and checkpoint creation. Use when a user asks to start, plan, or troubleshoot an Anvil training run.
---

# Train a model in Anvil

For a first from-scratch run, offer the built-in tiny character model. It uses Python 3, sample text, and CPU. It initializes its own weights and produces validation loss and a checkpoint in one bounded run. Ask whether the user wants the sample or their own data if their request does not say. For the sample, run `anvil run starter`. Use `--project` when the user has chosen a project. Otherwise Anvil creates or reuses its own starter project.

For custom training, identify the expected output, dataset, and hardware constraints. Reserve a held-out validation split and record the seed. For from-scratch training choose an architecture and tokenizer that fit the hardware. For fine-tuning, confirm the base model, dataset format, and access. Keep downloads and dependency installation explicit when they are required. Never put credentials in training specs, logs, or prompts.

Show the plan in chat before proposing it. Include the dataset and validation split, model or architecture, execution device, maximum steps or time, and the checkpoints and metrics the user should expect. Identify any runtime or cost estimate as an estimate. Use existing Anvil MCP tools when available. Otherwise use `anvil run propose -` with a version-1 JSON spec on stdin, with an explicit project when the current workspace does not identify one. Direct launch bypasses the approval card. Use the proposal flow for training requested through chat.

The proposal ID is also the run ID after approval. Wait for approval in Anvil before starting training. Start with a short smoke run when a custom pipeline has not been tested. Only continue with the workload the user approved. Propose a new run if the next step changes the compute target, budget, or training duration.

Write numeric step metrics to `$ANVIL_RUN_DIR/metrics.jsonl`, final validation metrics to `$ANVIL_RUN_DIR/metrics.json`, and checkpoints under `$ANVIL_RUN_DIR/checkpoints`. Read the run through `anvil run get` and use `anvil run logs` for failures. Report what actually finished, validation results, and the checkpoint’s next action. Use the Anvil evaluation skill when the user wants to compare experiments.
