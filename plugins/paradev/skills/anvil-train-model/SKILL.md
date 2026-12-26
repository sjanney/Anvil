---
name: anvil-train-model
description: Train or fine-tune a model in Anvil, from data checks and a smoke run through launch, monitoring, resume, and diagnosis of failed runs. Use when a user asks to start, plan, repeat, resume, or troubleshoot an Anvil training run.
---

# Train a model in Anvil

Use the Anvil MCP tools when you have them. Anvil gives them to Claude and Codex when it starts them. Otherwise use the CLI. Both control the same runs.

| Task | Tool | CLI |
| --- | --- | --- |
| Check Python, GPUs, disk, queue, limits | `compute_status` | `anvil run limits` for limits only |
| Fine-tune with LoRA | `run_fine_tune` | `anvil run fine-tune --model ID --dataset FILE` |
| Start a run | `run_launch` | `anvil run launch -` with the spec on stdin |
| Ask for approval first | `run_propose` | `anvil run propose -` |
| Look at a dataset on the Hub | `dataset_preview` | |
| Find runs | `run_list` | `anvil run list --status failed` |
| Read a run | `run_get`, `run_logs` | `anvil run get ID`, `anvil run logs ID` |
| Wait for a run | end your turn | `anvil run wait ID` |
| Repeat a run | `run_again` | `anvil run again ID --seed 2` |
| Continue from a checkpoint | `run_resume` | `anvil run resume ID` |
| Compare runs | `runs_compare`, `run_code_diff` | `anvil run compare ID ID` |
| Score a model | `run_evaluate`, `run_answers` | `anvil run evaluate --examples FILE` |
| Rename, tag, pin or archive a run | `run_label` | `anvil run label ID --tags "support,rank 16"` |
| Save what you learned | `run_note` | `anvil run note ID --conclusion "..."` |

For "make this better" or any other goal that needs several runs, use the `anvil-run-experiments` skill. To judge a trained model, use `anvil-evaluate-model`.

## First model

If the user only wants to see training work, run `anvil run starter`. It trains a tiny character model from scratch in one short CPU run, with only Python 3. It starts immediately. Add `--review` if the user wants to approve it first. Do not present this model as useful: it shows the workflow.

## Fine-tune with the built-in recipe

Anvil has a LoRA recipe for language models. It uses MLX on Apple chips, and PEFT on NVIDIA GPUs or the CPU, and it measures the validation loss before and after training. It fits when the data is a JSONL, CSV or Parquet file, or a Hugging Face dataset, with a prompt and an answer, messages, or text in each row.

Check the data first. Do a smoke run with 10 to 20 steps, then start the full run with `run_fine_tune`. It takes the model, dataset, steps, examples, rank, learning rate, batch size, longest row and seed. If Python packages are missing, the error gives the install command: ask the user before you run it. If the user wants to review the run first, set `propose`. Set `maxMinutes` for a run that could take long. Write your own script only if the task needs another method.

## Custom training

1. **Learn the task.** Find the expected output, the data, the metric, and which direction is better. Ask only for what the project and the request do not tell you.
2. **Check the machine.** Call `compute_status`. Choose a model that fits the free GPU memory. Use the project's own Python environment, for example `.venv/bin/python`.
3. **Read the data.** Look at real rows, not only the schema. Count rows, empty values, duplicates, and labels. Print one example exactly as the model will see it, after tokenization and the chat template.
4. **Split before you process.** Keep a validation set that training never reads. Remove duplicates across the splits. Keep rows from one user, document, or time period in one split.
5. **Set a baseline.** Know the score of a trivial answer or of the unmodified base model. Without it, a loss has no meaning.
6. **Write the script.** Follow [references/training-script.md](references/training-script.md) and copy [scripts/anvil_run.py](scripts/anvil_run.py) into the project. Pass each hyperparameter as an argument, so the spec records it.
7. **Do a smoke run.** Use a few steps, a few rows, and `maxMinutes` of 5. Check that the loss falls, that `metrics.json` and a checkpoint exist, and that `run_resume` continues at the correct step. For a new model or loss, also check that it can overfit one batch.
8. **Launch the full run.** Tell the user the data, model, device, steps, time limit, and expected files first. Mark each estimate as an estimate. Base the time on the speed of the smoke run.

If a launch fails or times out and you do not know if it started, repeat it with the same `requestId`. Anvil then starts it only once.

A launch starts without approval, so launch only what the user asked for. If the user asks to review it, propose it instead. Ask before you increase the time, move to other hardware, or download large files.

## Run spec

```json
{
  "version": 1,
  "name": "Small classifier, lr 3e-4",
  "command": ".venv/bin/python",
  "args": ["train.py", "--lr", "3e-4", "--steps", "2000"],
  "gpuCount": 1,
  "seed": 1,
  "data": ["data/train.jsonl", "data/validation.jsonl"],
  "limits": { "maxMinutes": 90, "stallMinutes": 20 }
}
```

- `command` runs without a shell from the project folder. Pipes, `&&`, and `$VARS` do not work.
- `gpuCount` takes any free GPUs. `gpuIds` takes specific ones, for example `[0]`. Use one of them, not both. Without them the run uses the CPU, also when the machine has an NVIDIA GPU. A script can always use the GPU of a Mac, so leave both out there.
- `limits.minFreeDiskGiB` lets a small run start with less free disk than the host's limit, which is 10 GiB. Set it to what the run writes, with some room.
- List each local data file in `data`. Anvil then reports if the data changed between two runs. It refuses a run whose data does not exist. Git-ignored files are not in a new workspace: the error gives the full path in the main project folder.
- Anvil hides nothing in a spec. Never put a token or password in it, in the log, or in a message.
- Set `stopOnDivergence` to `false` in `limits` only if a rising loss is normal, for example in reinforcement learning.

Anvil runs one CPU job at a time. GPU jobs run side by side when their GPUs are free. A queued run uses the code that exists when it starts, so do not edit the training code while runs wait. If that happened, `provenance.changedSinceLaunch` is true.

## While it runs

When a run ends, Anvil sends a message to your session if `willNotify` was true in the answer to the launch. If it was false, `notifyReason` says why: use `anvil run wait ID` in the background. This includes runs that are canceled or interrupted, and proposals that the user declines or changes. Do not start a canceled run or a declined proposal again unless the user asks. Finish your turn and tell the user what is running. Do not poll in a loop. For a long run, ask for one message on the way with `run_alert` or `anvil run alert ID`, for example when the loss is above a value, or when no new metrics arrive for 30 minutes. If no message arrives, read the run when the user returns.

## When it stops

Read `status`, `stopReason`, and the last log lines before you change anything. The first error in the log is usually the cause.

| What you see | Likely cause | Next step |
| --- | --- | --- |
| `diverged` | Learning rate too high, bad rows, or mixed precision overflow | Find the step where the loss jumped. Check that batch, then lower the learning rate, add warmup, or clip gradients. Do not resume from a checkpoint after the jump |
| `stalled` | Deadlock in the data loader, a slow download, or no logging | Test with zero loader workers. Log during long steps |
| `time_limit` | The job is longer than its limit | If the loss still improves, `run_resume`. Ask the user before you exceed the time they agreed to |
| `disk_low` | Too many checkpoints or caches | Keep fewer checkpoints. Ask before you delete anything |
| `budget` | The experiment has no time left | Report the results so far |
| Exit code 137, or "killed by SIGKILL" | The system had no memory left | Reduce the batch size or loader workers |
| CUDA out of memory | The batch or sequence is too large | Halve the batch and double gradient accumulation (`batchSize` and `accumulate` of `run_fine_tune`). Then try gradient checkpointing |
| Loss does not move | Frozen weights, wrong labels, or learning rate too low | Overfit one batch to find out which |
| Training loss falls, validation loss rises | Overfitting | Keep the best checkpoint, not the last one |

`interrupted` means that Anvil closed during the run. Resume it if it saved a checkpoint.

A run that stays `queued` waits for the run before it, for a GPU, or for disk space. `compute_status` shows which one in `queue.waiting`.

Change one thing for each retry, and say what you expect it to do. After two failures with the same cause, stop and show the user the evidence.

## Repeat a run

`run_again` reports what changed since the original: code, packages, and data. Read that report before you compare the two results. Set `exact` to use the saved code of the original. Packages and data are not saved, so an exact repeat still uses the current ones. The same seed can give slightly different numbers on a GPU.

## Report

Give the run ID, the final status, the validation metric beside the baseline, the checkpoint to use, and what is still unknown. Take each number from the run, not from memory. Say so if a run stopped early or if no validation data was used.
