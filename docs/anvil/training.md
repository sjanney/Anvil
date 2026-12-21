# Local training runs

Start the desktop with `bun run dev:anvil`.

For a first run, open **New chat** and expand **Training setup**. Sign in to
Claude Code or Codex through its own sign-in flow and select the agent. Anvil
checks for Python 3 and shows whether the local host reports CUDA devices.
Choose **Train a tiny model from scratch** and send the prepared prompt. The
bundled Anvil training and evaluation skills are available to supported local
agents automatically. The training skill uses `anvil run starter` to propose a
60-step CPU run on sample text. It reuses or creates a local starter project if
no project is selected. Review the proposal and select **Start run** to queue it.
Open the completed run's checkpoint in **Playground** or select **Run eval**
to score its outputs on your examples. This starter uses only Python 3.

For a run with your own code or data, add a project.

- Open **Training runs → New run**. Choose **Linear regression** for a built-in
  CPU smoke run that needs Python 3. Choose **Project script** to run an
  executable in your project. Enter one argument per line and review the run
  before starting it. Scripts receive the optional model and dataset references
  as `ANVIL_MODEL` and `ANVIL_DATASET`.
- Open **Models** to search Hugging Face models and datasets. **Download**
  pulls a model into the host user's Hugging Face cache using Python 3 and
  `huggingface_hub`. For gated models, accept access on the Hub and sign in on the
  host with `hf auth login`. Selecting a model supplies its repository ID to the
  recipe. Project scripts decide how to load it.
- Open **Compute** to check Python, disk space, the queue, and CUDA devices
  reported by `nvidia-smi`. Enter a virtual environment's absolute Python
  executable path to use it for the built-in recipe, model downloads, and
  inference. Clear the field to return to `python3`.
- **Playground** compares one or two downloaded Safetensors text models with the
  same prompt. **Evals** queues an exact-match evaluation of a downloaded model
  against up to 16 prompt and answer examples. Both run locally on CPU with
  PyTorch and Transformers and load from the Hugging Face cache. Use a Python
  environment with compatible versions of the libraries.
- **Write a run spec** opens the JSON editor. For the
  [example](starter/linear-regression.json), use the Anvil checkout as your
  project. The CLI also accepts it via
  `anvil run launch docs/anvil/starter/linear-regression.json --project <name>`.
  Use `anvil run list`, `anvil run get <id>`, `anvil run logs <id>`, and
  `anvil run cancel <id>` to manage runs. If you launched with
  `ANVIL_LOCAL_DATA_DIR`, set it in the terminal too or pass `--data-dir`.

An agent can send an inline spec to `anvil run propose`, or pipe JSON into
`anvil run propose -`. Review the proposal in Training runs or chat. Editing
the spec and selecting **Start run** queues the approved version. A declined
proposal never starts. To expose the same approval flow as MCP, configure a
local stdio server with command `anvil` and arguments `["run", "mcp"]`.
It exposes `run_launch` along with run, checkpoint, model, dataset, and compute queries. The existing direct CLI launch remains
available for interactive or scripted use.

The host runs the executable and argument list from the project checkout or originating workspace. The host records the
checkout's Git commit and dirty state at submission when available. A run spec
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
For live charts, append newline-terminated JSON objects to `metrics.jsonl`.
Each row needs a nonnegative integer `step` and can include numeric metrics,
for example `{"step":20,"loss":0.42}`. Anvil reads a bounded tail of that file
and keeps the last complete row for each step.

Use `--ssh user@host` on the run commands to target another machine through
your existing SSH configuration. Anvil's CLI must be on PATH on that machine,
its local host service must be running, and the project and training script
must be present there. When launching over SSH, Anvil forwards the JSON spec
from your machine. The run, logs, and artifacts stay on the remote host.
