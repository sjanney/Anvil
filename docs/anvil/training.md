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

The host runs the executable and argument list from the project root. A run spec
uses `version: 1`, `name`, `command`, and optionally `args` and `gpuIds`. Only
run specs and scripts you trust. Put secrets in your training environment instead
of the spec, which is saved in run history.

Anvil queues one run at a time per local host service. For a CUDA script, set
`"gpuIds": [0]` to pass a device selection to CUDA. The remaining runs wait in
the local queue. The host records final status, exit code, and up to 65,536
log characters. A run active during host shutdown is marked interrupted. Queued
runs can start again when the host restarts.

Anvil supplies `ANVIL_RUN_DIR` to each training process. The example writes a
model checkpoint in `checkpoints/` and a JSON object of numeric validation
metrics in `metrics.json` under that directory. Both appear in the run details.

Use `--ssh user@host` on the run commands to target another machine through
your existing SSH configuration. Anvil's CLI must be on PATH on that machine,
its local host service must be running, and the project and training script
must be present there. When launching over SSH, Anvil forwards the JSON spec
from your machine. The run, logs, and artifacts stay on the remote host.
