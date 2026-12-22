# Write a training script for Anvil

Copy `scripts/anvil_run.py` from this skill into the project, next to the training script. It needs only Python. It handles the seed, live metrics, safe checkpoints, a clean stop, and resume.

## What Anvil gives the script

| Variable | Meaning |
| --- | --- |
| `ANVIL_RUN_DIR` | Folder for all output of this run |
| `ANVIL_PROJECT_DIR` | The project checkout. In an exact repeat, the code runs from a copy, so read data from here |
| `ANVIL_SEED` | The seed in the spec. Not set if the spec has none |
| `ANVIL_RESUME_FROM` | Path of the checkpoint to continue from. Empty for a new run |
| `CUDA_VISIBLE_DEVICES` | The GPUs that Anvil reserved for the run. Empty means CPU |

## What the script writes

| File | Content |
| --- | --- |
| `metrics.jsonl` | One JSON object per line with an integer `step` and numbers, for example `{"step": 20, "loss": 0.42}`. Name the training loss `loss` or `train_loss`, because the divergence check reads those names |
| `metrics.json` | One flat object of final numbers. Write it once, at the end |
| `checkpoints/` | One file or folder per checkpoint |

Anvil stops a run that writes no output, metric, or checkpoint for 30 minutes (the host's `stallMinutes`). Log during long evaluations and downloads.

## PyTorch

```python
import torch
from anvil_run import AnvilRun

run = AnvilRun()
torch.manual_seed(run.seed)
model, start = build_model(), 1
optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr)
if run.resume_from:
    state = torch.load(run.resume_from, map_location="cpu", weights_only=True)
    model.load_state_dict(state["model"])
    optimizer.load_state_dict(state["optimizer"])
    torch.set_rng_state(state["rng"])
    start = state["step"] + 1

for step in range(start, args.steps + 1):
    loss = train_step(model, optimizer, batch_at(step, run.seed))
    if step % 20 == 0:
        run.log(step, loss=loss)
    if step % args.save_every == 0 or step == args.steps or run.should_stop:
        state = {
            "model": model.state_dict(),
            "optimizer": optimizer.state_dict(),
            "rng": torch.get_rng_state(),
            "step": step,
        }
        run.save(f"step-{step:07d}.pt", lambda path: torch.save(state, path))
    if run.should_stop:
        break

if not run.should_stop:
    run.finish(validation_loss=evaluate(model))
```

- Save the scheduler, gradient scaler, and CUDA random state too if the script has them.
- Choose each batch from the step and the seed. A resumed run then continues in the data and does not see the first batches again.
- `--steps` is the end of the whole job, not extra steps after a resume.

## Hugging Face Trainer and TRL

`SFTTrainer` accepts the same callback and the same `train()` call.

```python
from transformers import TrainerCallback
from anvil_run import AnvilRun

run = AnvilRun()

class AnvilCallback(TrainerCallback):
    def on_log(self, args, state, control, logs=None, **kwargs):
        if not state.is_world_process_zero:
            return
        numbers = {k: v for k, v in (logs or {}).items() if isinstance(v, (int, float))}
        if numbers:
            run.log(state.global_step, **numbers)

    def on_step_end(self, args, state, control, **kwargs):
        if run.should_stop:
            control.should_save = True
            control.should_training_stop = True
        return control

# In TrainingArguments or SFTConfig:
#   output_dir=str(run.checkpoints), seed=run.seed, save_total_limit=3
trainer.add_callback(AnvilCallback())
trainer.train(resume_from_checkpoint=str(run.resume_from) if run.resume_from else None)
if not run.should_stop:
    run.finish(eval_loss=trainer.evaluate()["eval_loss"])
```

- TRL accepts rows with `text`, `messages`, or `prompt` and `completion`. With `prompt` and `completion`, it computes loss on the completion only.
- The option names change between versions. Read the documentation for the installed version. For example, current TRL uses `max_length` and `processing_class`.
- Set `logging_nan_inf_filter=False`. The default hides NaN losses from the log, so Anvil cannot see a divergence.
- Pin `revision` to a commit for each Hub model and dataset. A branch name can point to different files tomorrow.

## Several GPUs

Anvil runs one command. Use the launcher as a Python module, so Anvil can also record the package versions:

```json
{ "command": ".venv/bin/python", "args": ["-m", "torch.distributed.run", "--nproc-per-node=2", "train.py"], "gpuCount": 2 }
```

Only rank 0 writes metrics and checkpoints. All ranks must agree to stop: share `should_stop` between ranks before you act on it.
