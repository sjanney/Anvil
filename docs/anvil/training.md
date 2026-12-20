# Local training runs

Start the desktop with `bun run dev:anvil` and add a project. For the example
below, add this Anvil checkout as the project. The example uses Python 3 and
trains a two-parameter model on a tiny synthetic dataset.

- In the desktop sidebar, open **Training runs**. Select the project, paste the
  [example run spec](starter/linear-regression.json), and select **Run**.
- In a terminal, run `anvil run launch docs/anvil/starter/linear-regression.json --project Furlong`.
  Use the project name from your desktop. Use `anvil run list`, `anvil run get <id>`,
  `anvil run logs <id>`, and `anvil run cancel <id>` to manage runs.
  If you launched with `ANVIL_LOCAL_DATA_DIR`, set it in the terminal too or pass
  `--data-dir`.

## GPUs and queueing

The host runs each command and its arguments from the project root. A CPU run
uses the host's CPU lane. On Linux, `anvil run devices` lists the NVIDIA GPUs
visible to Anvil. In a run spec, use `"gpuCount": 1` for the scheduler to choose
one or `"gpuIds": [0]` to request a particular device. When omitted, CUDA
devices are hidden from the run. Anvil reserves GPU UUIDs across Anvil host
services under the same OS account and can run jobs concurrently on disjoint
devices. A queued GPU request waits for enough devices before newer GPU jobs
start. These reservations coordinate Anvil jobs.

The host records final status, exit code, and up to 65,536 log characters.
A run active during host shutdown is marked interrupted. Queued runs can
start again when the host restarts. Put secrets in your training environment
instead of the spec, which is saved in run history.

## Checkpoints and evaluation

Anvil supplies `ANVIL_RUN_DIR` to each training process. Write model checkpoints
under `checkpoints/` and a JSON object of numeric evaluation metrics in
`metrics.json`. Anvil saves the metrics when the process exits successfully.

Select **Resume** beside a checkpoint, or use
`anvil run resume <run-id> <checkpoint-name>`. Anvil queues a new run with the
same spec and sets `ANVIL_RESUME_CHECKPOINT` to the checkpoint path. The training
script must load it. The [starter training script](starter/linear_regression.py)
restores the model weights and epoch counter and writes new artifacts to the
new run directory.

Choose a baseline in the run details or run
`anvil run compare <baseline-id> <candidate-id>` to compare completed runs in
the same project. The reported difference is candidate minus baseline.

## Training automation events

The **Activity** panel and `anvil run events --after 0 --json` show persisted
`run.completed`, `run.failed`, and `eval.regressed` events. Use the highest ID
you processed as `--after` on the next read. Results with a cursor are ordered
oldest first. Failed runs include jobs interrupted by a host shutdown.

Set a regression check and optional desktop notifications in a run spec:

```json
{
  "regression": {
    "baselineRunId": "<completed run UUID>",
    "metric": "validation_loss",
    "direction": "lower",
    "tolerance": 0.01
  },
  "notifyOn": ["run.failed", "eval.regressed"]
}
```

Use `lower` for loss and `higher` for accuracy. Anvil captures the baseline
value when the candidate is queued. A regression is recorded when the
candidate's metric worsens by more than the absolute tolerance. Notifications
appear on the desktop connected to the host. Scripts can consume the event
feed locally or through the CLI's SSH transport.

Use `--ssh user@host` on the run commands to target another machine through
your existing SSH configuration. Anvil's CLI must be on PATH on that machine,
its local host service must be running, and the project and training script
must be present there. When launching over SSH, Anvil forwards the JSON spec
from your machine. The run, logs, and artifacts stay on the remote host.
