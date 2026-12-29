# Training with Anvil

Start the desktop with `bun run dev:anvil`. Training needs macOS or Linux and
Python 3.

## Train a first model

The first launch of a new install opens a short tour of the main pages. To see it
again, open the account menu and choose **Help → Tour of Anvil**.

### 1. Sign in to your agent

Open **New chat**. If the selected agent is not signed in, a strip above the
composer says so: sign in to Claude Code or Codex through its own flow, or select
**I use an API key**. **Compute** shows which Python and GPU Anvil found.

![The New chat page. A strip above the message box says that Claude Code needs a sign-in. Below are three templates and the recent runs.](../../apps/anvil-site/assets/docs/new-chat.webp "New chat, with templates to start from and your recent runs.")

### 2. Train a tiny model

Choose **Train a tiny model from scratch** and send the prompt. The agent starts a
60-step run on sample text with `anvil run starter`, in a local starter project if you
selected none. It uses only Python 3. Add `--review` to approve the run first.

### 3. Follow the run

Open **Runs** and choose the run. The page says how the run does in one sentence, and
draws the loss while the model trains. **Checkpoints** has the saved versions of the
model, **Code** shows what changed since an earlier run, and **Output** is the log.

![A fine-tune that still runs. The page says that the loss is 0.613 at step 80, and draws the training loss and the validation loss.](../../apps/anvil-site/assets/docs/training.webp "A fine-tune after 80 of 200 steps. The dashed line is the validation loss.")

### 4. Go on with your own data

[Fine-tune a model](#fine-tune-a-model) on your own examples, then
[test it](#test-a-model) beside the model that it came from.

## Fine-tune a model

**Runs → New run** starts with the LoRA recipe. It trains a small adapter on top
of an open model.

1. Enter a base model from Hugging Face, or choose one with **Browse**.
2. Enter a dataset: a JSONL, CSV or Parquet file in the project, or a dataset on
   Hugging Face. Add `:config` to the name to choose a configuration.
3. Change the steps, the number of examples, the adapter size (rank) or the
   learning rate if you want to.
4. Review the run and start it.

![The New run form. It has a project, a base model, a dataset and the training settings.](../../apps/anvil-site/assets/docs/form.webp "The New run form with a small model and a file of support tickets.")

### The format of your data

Each row of the data needs one of these:

| Columns | Example |
| --- | --- |
| A question and an answer | `prompt` or `instruction` or `question`, with `completion` or `response` or `output` or `answer` |
| A conversation | `messages` or `conversations` |
| Plain text | `text` |

A conversation teaches each assistant turn. User turns at the end are dropped.

### Rows for the validation loss

Anvil keeps about 10% of the rows, from 2 to 100 different rows, to measure the
validation loss before and after training. The content of a row decides its
side, so the seed and the number of examples do not change these rows. The
number of examples limits the training rows only, and the seed decides which
rows those are. For a dataset on Hugging Face, Anvil reads the first 10,000 rows,
or 1.25 times the number of examples if that is more. The held-out rows come from
the first 10,000.

A broken or empty row is left out, and so is a row with no answer within 512
tokens. The page of the run shows how many rows were used, held out and left
out. Training stops with an error if a loss is not a number.

The recipe records the version of the model and the dataset on Hugging Face. A
repeat or a resumed run uses the same versions.

### Check the data

Before a run on a file starts, **Review** shows a check of the data: how many rows the
recipe can read, copies, empty or broken rows, long rows, email addresses, API keys, card
numbers, and one answer that most rows share. The check uses the code of the recipe. It does
not stop you from starting the run.

![The review step of a new run. The data check says that training can use 600 of 600 rows and that Anvil found no problems.](../../apps/anvil-site/assets/docs/review.webp "The review step, with the data check at the end.")

### The result

The page of a finished run starts with its validation loss, and says how it compares with
the earlier runs of the same model and data.

![A finished fine-tune. Its validation loss is 0.003896 after 200 steps, and a line below the chart says that there is no sign of overfitting.](../../apps/anvil-site/assets/docs/finished.webp "This run took 6 minutes on a processor, with no GPU. The support tickets are made up, and many are alike, so the loss gets very low.")

Each checkpoint keeps the optimizer, the step and the history. `resume` goes on
to the number of steps of the first run. A checkpoint from an older Anvil keeps
only the weights, so its step count starts again.

### Packages

The recipe uses MLX on Apple chips, and PEFT on NVIDIA GPUs or the processor.
Both need Python packages. **Set up training** in **New run** or **Compute → Limits**
installs them, and so does `anvil run setup`. Anvil puts them in its own Python, in the
folder `training-python` beside its runs, and then uses that one. It needs Python 3.10 or
newer on your computer, and up to 6 GB of disk space.

To use your own Python instead, install the packages there:

```bash
python3 -m pip install mlx-lm datasets torch transformers    # Apple chips
python3 -m pip install torch transformers peft datasets      # NVIDIA GPU or processor
```

If a package is missing, Anvil tells you before the run starts. To
use a virtual environment, enter the absolute path of its Python in **Compute**.
Clear the field to return to `python3`.

## Test a model

A checkpoint has **Try it** and **Evaluate** on the page of its run.

### Playground

**Playground** asks one or two models the same question. It selects the base model of
your checkpoint for you. The text appears while the model writes it.

![The Playground. The fine-tuned model and its base model answer two questions in a row about a help desk.](../../apps/anvil-site/assets/docs/playground.webp "The fine-tuned model on the left knows the answers of this help desk. Its base model on the right does not.")

- **Follow-up questions.** The next question continues the conversation, and each model
  sees its own earlier answers. **Start over** clears them, and so does another choice of
  models. When a conversation is too long for a model, Anvil leaves out the oldest
  questions and says so.
- **Options** sets a system prompt, the temperature and the longest answer.
- **Speed.** A small model stays loaded, so the next answer starts sooner. Anvil closes
  it after 5 minutes, or when a run starts on this machine.

### Evals

**Evals** scores a model on up to 1,000 prompts with an expected answer. Open a JSONL
file, or paste JSON lines into a prompt. Anvil can score the base model in the same step.

![The Evals form with a checkpoint, a way to score it, and a saved test set of 16 examples.](../../apps/anvil-site/assets/docs/evals.webp "An eval of a checkpoint and its base model, with a saved test set.")

Choose when an answer is correct:

| Scoring | An answer is correct if it |
| --- | --- |
| Exact | Is exactly the expected answer |
| Contains | Has the expected answer in it, as whole words or numbers: 14 does not contain 4 |
| Number | Ends with the same number: 1,250.0 is the same as 1250. For a model that explains its steps |
| Pattern | Matches the expected answer, which is a Python regular expression |

The page of the eval shows each answer. Compare two evals to see which examples only one
of the models got right. Agents do this with `answers_compare`.

![Two evals compared. The fine-tuned model got 15 examples right that its base model got wrong.](../../apps/anvil-site/assets/docs/answers.webp "The fine-tuned model got 16 of 16 right, and its base model got 1. These questions are close to the training rows, so real data gives lower scores.")

An answer can have 64 tokens, or more if the expected answer is long. When you score by
number or by regular expression, it can have 512. For a model that explains its steps, set
**Longest answer**. Answers that stopped at the limit are marked. The starter model never
stops by itself, so the setting does not change its answers.

### Test sets

**Test sets** keep examples, the scoring and the longest answer under a name. Choose
**Save as a test set** in Evals. The same name again makes a new version, and an old
version never changes, so its scores stay comparable. The run shows which version it used,
such as `math@2`. Agents and the CLI use the same sets.

Use examples that the model did not see in training. Both pages open LoRA
adapters, downloaded Safetensors text models, and the starter model. They load
adapters from the MLX recipe with `mlx-lm`, and other models with `torch` and
`transformers`.

A saved test set does not stop a run from training on its rows. For a file, protect it with
`anvil protect add`. Runs whose `data` holds its rows are refused. Read
[Protected test sets](protected-sets.md).

## Models and datasets

### Models

**Models** searches Hugging Face. It shows models that fit your machine first.
The memory figure is only for loading the weights, and training needs more.
Anvil asks before a large download. Downloads run one after another, and a failed one
says why. For a gated model, accept access on the Hub
and sign in on the host with `hf auth login`.

![The Models page with GPT-2 open. It fits on this machine, and a table says that you can run it, fine-tune it and train every weight.](../../apps/anvil-site/assets/docs/models.webp "The Models page. A machine with 16 GB of memory has room to train every weight of GPT-2.")

### Datasets

**Datasets** starts with a short list that works with the LoRA recipe. Preview
the first rows, or choose **Use this dataset** to open a new run with it.

![The list of datasets. It starts with data from your own runs, then has six datasets that are good for a first fine-tune.](../../apps/anvil-site/assets/docs/datasets.webp "Data from your own runs comes first, then six datasets for a first fine-tune.")

### Disk space

**On this machine** lists the models in your Hugging Face cache and removes them.

**Compute → Storage** shows the disk space that each run uses. It also counts your
workspaces, and the code that Anvil saved for runs. You can delete a run
there, or one checkpoint on the page of its run.

![The Storage page. Downloaded models use 272 MB and runs use 1.11 MB, and each one has a delete button.](../../apps/anvil-site/assets/docs/storage.webp "Storage in Compute. Tick several runs or models to delete them together.")

## Let an agent run it

The Anvil training, experiment and evaluation skills are available to supported
local agents. An agent can start and cancel runs without an approval step. Ask it
to propose a run if you want to review it first. The proposal appears in **Runs**
and in the chat. You can edit it, and it starts only when you select **Start
run**.

![A chat with an agent. Its reply holds live cards for an eval and a training run.](../../apps/anvil-site/assets/agent-chat.webp "The runs that an agent starts are live cards in its chat. This picture shows sample data.")

![A run that waits for approval, with its command, model, data and the reason that the agent gave.](../../apps/anvil-site/assets/approve.webp "A run that an agent proposed. It starts only when you approve it. This picture shows sample data.")

### Lessons

Ask "teach me what overfitting is" and the agent gives a short lesson. It trains tiny
networks for a few seconds each, and asks what you expect before it shows the result.
There are lessons on learning rate, overfitting, data and seeds. They need only
Python 3.

### Fine-tunes and messages

Ask for a fine-tune and the agent starts the built-in LoRA recipe with
`run_fine_tune`. It needs no script.

Anvil messages the agent when its run ends, also if you cancel the run, decline
or change the proposal, or quit Anvil during the run. A message waits up to 7 days for the
agent to finish its turn or for you to open its chat again.

### The tools

Claude and Codex get Anvil's tools when they start in Anvil, in chats and in
terminals. There is nothing to set up. For another agent, add a local stdio MCP
server with the command `anvil` and the arguments `["run", "mcp"]`. The tools reach
only the host on the same machine.

| Tools | Do |
| --- | --- |
| `run_launch`, `run_fine_tune`, `run_propose`, `run_again`, `run_resume`, `run_cancel` | Start, repeat and stop runs |
| `run_list`, `run_get`, `run_logs`, `checkpoints_list`, `run_note`, `run_label`, `run_branch` | Read runs, save notes, rename and tag runs, make a branch |
| `run_evaluate`, `test_sets_list`, `test_set_save`, `run_answers`, `model_ask`, `runs_compare`, `run_code_diff` | Judge models and runs |
| `dataset_check` | Find problems in a dataset |
| `models_search`, `datasets_search`, `dataset_preview`, `projects_list`, `places_list`, `compute_status` | Find models, data and machines |
| `training_setup` | Install the packages for fine-tuning |
| `experiment_*`, `team_*`, `task_*` | Experiments and agent teams |

Answers are short by default. `run_get` with `full` gives everything.

Logs, dataset rows, model answers and code can hold text that looks like an instruction. The
tools that return them say that it is data. This lowers the risk, but an agent can still be misled.

- **Messages.** The answer to a start says if Anvil will message the agent
  (`willNotify`), and why not. `anvil run wait <id>` waits for a run in a script.
- **Retries.** A start with the same `requestId` starts one run, so an agent can
  safely repeat a call that failed. In an experiment, Anvil also refuses a run of
  an agent when one with the same setup, code, data and seed still waits or runs.
- **Experiments.** A run that an agent starts joins the active experiment of its
  workspace, and uses its budget. The experiment `none` leaves a run out of it.
- **Data.** Anvil refuses a run on this machine if a file in `data` does not exist.
  If Git ignores the file and it is only in the main project folder, the error gives
  its full path.

## Agent teams

For a large job, ask an agent to use a team. It becomes the lead: it splits the
job into tasks, and Anvil starts a worker agent for each one. Open **Teams** to
follow them, open a worker, or stop one.

![A team with four tasks: one is done, one is in work, one is blocked and one waits.](../../apps/anvil-site/assets/teams.webp "A lead and its workers. This picture shows sample data.")

- **Workspaces.** Each worker gets its own workspace and branch, from the last
  commit of the lead's branch. A task that only reads can share the lead's
  checkout.
- **Order.** A task starts when the tasks it depends on are done. Its worker gets
  their results.
- **Reports.** A worker reports a summary, the changed files, its checks and its
  training runs. Anvil refuses a report if the work is not committed or a run
  does not exist. It does not check that the summary is true: the lead does that.
- **Messages.** Anvil messages the lead when a task is done, blocked or failed. If
  a worker stops without a report, Anvil asks it for one, and then tells the lead.
- **Limits.** The lead sets how many workers run at the same time: 3 if it does not
  say, and 8 at most. All teams together run up to 8. A new workspace waits until
  10 GB of disk is free, and more while other new workspaces install their packages.

The lead starts workers without approval. If you want to see the plan first, say so
in your request. Anvil never merges the branches or deletes the workspaces of a
team. Teams run on one machine and continue after you restart Anvil.

`anvil team --help` lists the commands.

## Your own script

Choose **Run a project script** in **New run**, and enter one argument per line.
The script receives the optional model and dataset as `ANVIL_MODEL` and
`ANVIL_DATASET`. **Write a run spec** opens the JSON editor. A run spec uses
`version: 1`, `name`, `command`, and optionally `args`, `gpuCount`, `gpuIds`,
`seed`, `data` and `limits`. See the
[example](starter/linear-regression.json).

Anvil runs the command from the project checkout or the originating workspace.
Only run specs and scripts you trust. Put secrets in your training environment
instead of the spec, which is saved in the run history.

A run that uses the files of a workspace keeps them until it ends. If you archive
that workspace, Anvil asks whether to stop the run or let it finish. Its files,
terminals and chats then stay until the run ends. If you delete the workspace, its
runs are canceled first and keep their saved checkpoints.

Write results to the folder in `ANVIL_RUN_DIR`:

| File | Content |
| --- | --- |
| `metrics.json` | One JSON object with the final numbers |
| `metrics.jsonl` | One JSON object for each step, for example `{"step":20,"loss":0.42}`. Anvil draws the live chart from it |
| `checkpoints/` | One file or folder for each checkpoint |

Text in these files is ignored, and the numbers beside it count. The chart covers
the whole run. For a long run it shows a few hundred points, and keeps the first,
the last, and the highest and lowest of each part.

If the script writes no metrics files, Anvil reads its output instead. It knows
the logs of Hugging Face Trainer, lines such as `step 10 loss 0.5`, JSON lines
such as `{"step": 10, "loss": 0.5}`, and the values beside a `tqdm` progress bar.
It also finds checkpoints that Trainer saves in the project.

### Charts

**By time** draws a chart over the time that the run was active, so you can see
which of two runs learns faster. Anvil notes the step of a run every 15 seconds
and shares out the time between, so no script has to write it. Older runs have no
times.

**By tokens** draws it over the tokens that the run trained on. It is fair when two
runs have rows of different length or another batch size. The built-in fine-tune
counts them, without padding. Your own script can write `trained_tokens` in each
line, as a total. Hugging Face's `num_input_tokens_seen` works too.

The result of a fine-tune has `trained_tokens_per_second`. It counts only the time
of the training steps, not of validation or saving.

Drag across a chart to zoom into those steps. **Reset zoom** shows the whole run
again. If you drag past the right edge of a run that still trains, new steps are
added as they arrive.

### Checkpoints

Anvil copies the checkpoints of a script into the folder of its run, with their
subfolders. It does not follow symbolic links. If two runs used the same folder
when a checkpoint was written, Anvil does not guess which one saved it. The
output of the run says where the files are.

![The Checkpoints tab with four checkpoints. The one at step 200 is marked as the best.](../../apps/anvil-site/assets/docs/checkpoints.webp "Each checkpoint can be tried, scored or resumed.")

Checkpoints are in order of their training step: from `anvil_checkpoint.json`,
then `trainer_state.json`, then the number in the name. **Best** is the lowest
validation loss, or the best value of the metric of an experiment. If the
checkpoints do not have that metric, or have several validation losses and none
is called `validation_loss`, `eval_loss` or `val_loss`, no checkpoint is best.

Anvil keeps every checkpoint. To remove old ones, set **Last checkpoints to
keep** under **Compute**, **Limits**. When a run ends, Anvil then keeps the best
checkpoint and that many of the last ones. It also keeps every checkpoint that
you chose to **Always keep**, that another run needs, or that has no score.

**Remove old checkpoints** in **Compute → Storage** does this for all ended runs at
once: each keeps its best and its last checkpoint. Checkpoints that you kept, that
another run needs, or that have no score also stay.

Without `gpuCount` or `gpuIds`, CUDA devices are hidden and the script runs on
the CPU. A script can always use the GPU of a Mac.

## Find a run

The search above the list finds runs by name and tag. The buttons next to it sort and filter
the list. Select two runs with `X` to [compare them](#compare-runs).

### Names, tags and pins

The menu of a run has **Name and tags**, **Pin** and
**Archive**. The filter shows the runs of one tag.
A pinned run stays at the top, however old it is. An archived run is hidden until
you choose **Archived** in the filter. Its files stay, and its experiment still
counts it. Agents use the same names and tags.

![The menu of a run: Name and tags, Pin, Archive, Open folder, Create branch, Export result, Upload to Hugging Face and Delete run.](../../apps/anvil-site/assets/docs/run-menu.webp "Everything you can do with a finished run.")

### Needs you

**Needs you**, at the top of **Runs**, lists all that waits for a person: run
plans, runs that failed or do not answer, workers with a question or a permission
request, a team that waits for disk space, and experiments that nobody continues.
The number on the **Runs** icon counts them. An item goes when you or an agent
solves it, and you can dismiss most of them. Open a blocked task in **Teams** to
answer its worker.

## The queue

![The list of runs. Five runs are queued, one is training and three are done.](../../apps/anvil-site/assets/docs/queue.webp "Nine runs of an experiment. They train one after another.")

Anvil starts one CPU run at a time per local host service. For a CUDA script, set
`"gpuCount": 1` to use any free GPU, or `"gpuIds": [0]` to choose one. GPU runs
start side by side when their GPUs are free. When the oldest waiting run needs
more GPUs than are free, later runs can use them for up to 10 minutes. Then they
wait for the oldest one. If `nvidia-smi` does not answer, Anvil tries again for
2 minutes before the waiting runs fail.
Anvil refuses a run that asks for a GPU that the machine does not have. It
reserves GPUs for all Anvil hosts of the same user on the machine, but it does
not see programs that start outside Anvil. GPU runs need Linux and `nvidia-smi`.
An eval asks for one GPU by itself when the machine has one. The starter model
runs on the CPU.

### When you cancel a run

When you cancel a run, Anvil sends SIGTERM to its process group. The script has
30 seconds to save a checkpoint before Anvil sends SIGKILL. A run that exits
because of a signal has exit code 128 plus the signal number. A script that has
already ended keeps its own result, even if you cancel while Anvil copies its
checkpoints. The host keeps up
to 65,536 log characters. Removing a project cancels its runs.

## Limits

Anvil stops a run when it reaches the time limit, makes no progress, has a loss
that is not a number or that explodes, or when the disk is almost full. The run
gets the status failed and a stop reason, and has 30 seconds to save a
checkpoint. Time while the machine sleeps does not count.

![The Limits page: the longest run is 6 hours, a silent run stops after 30 minutes, and 10 GiB of disk stay free.](../../apps/anvil-site/assets/docs/limits.webp "The limits of this machine, in Compute.")

`anvil run limits` shows the limits of the host. The defaults are 6 hours for
each run, 20 queued runs, 10 GiB of free disk to start a run, and 30 minutes
without progress. Change one with, for example,
`anvil run limits --max-run-minutes 600`. A spec can set `limits.maxMinutes`,
`limits.minFreeDiskGiB`, `limits.stallMinutes`, and `limits.stopOnDivergence`.
The first two can only lower the host limit. The built-in recipes ask for less
disk space, so a small run does not wait for 10 GiB. You can also change the
limits in **Compute**, or with **Change limit** on a run that waits for space.

A Mac does not go to sleep by itself during a run, or for 10 minutes after it, so
that an agent can start the next one. The screen can still turn off, and a Mac with
a closed lid still sleeps. A run on your own SSH machine does not keep the Mac
awake. Turn this off in **Compute → Limits**, or with
`anvil run limits --no-keep-awake`. Linux is not covered.

## Repeat and resume

At launch, Anvil saves the code of a Git project, with uncommitted and untracked
files, as a commit under `refs/anvil/runs/<run id>` in the local repository. It
does not change your branch, index, or files. A normal `git push` does not send
these refs. Ignored files and `.env` files that Git does not track stay out.
The **Code** tab of a run and `anvil run uncommitted <id>` list the uncommitted files it saved.
The **New run** form and `anvil run uncommitted` show them before the run starts.
Anvil saves no snapshot if the changed files are more than 100 MB. When the run
starts, Anvil also records a fingerprint of each path in `data`, and the Python
packages for `python`, `torchrun`, `accelerate`, `uv` and shell scripts. For a
shell script, these are the packages of `python3` on the PATH. For a run on this
computer, it also records the system, processor, memory and NVIDIA driver, so that
you can compare speeds. The name of the computer is not recorded.

`anvil run again <id>` repeats a run and reports what changed. `--seed 2` uses
another seed, and `--exact` uses the saved code. `anvil run resume <id>`
continues from the newest checkpoint. The script receives `ANVIL_SEED`,
`ANVIL_PROJECT_DIR`, and `ANVIL_RESUME_FROM`.

![The Code tab of a run. The code is the same as before, and the command has one new setting: embed 24.](../../apps/anvil-site/assets/docs/code.webp "The Code tab says what changed since an earlier run.")

**Create branch** in the menu of a run, or `anvil run branch <id>`, puts its saved
code on a new branch, on top of the commit that the run started from. Your
checkout stays as it is, and nothing is pushed. New files that are not code,
such as data, stay out unless the command of the run names them. Anvil lists what
it left out. The notes and the results of the run are in the commit message. If
the run used committed code, the branch points at that commit and has no message
of its own. Look at the branch before you push it: new code and settings files
are in it, whatever they contain.

In the app, **Open workspace** in the message that follows opens the branch in a
new workspace. There you can check the changes and create a pull request.

Training stops when you quit Anvil. Anvil asks first if a run is active. The run
then shows that it stopped because Anvil closed, and you can resume it if it
saved a checkpoint.

## Share a result

**Export result** in the menu of a run, or `anvil run export <id>`, makes a folder
that shows another person how the run was made:

| File | Holds |
| --- | --- |
| `README.md` | What Anvil recorded, how to run it again, and what is not known |
| `result.json` | The command, settings, seed, versions, data fingerprints and scores |
| `requirements.txt` | The version of every Python package |
| `metrics.jsonl` | The last points of the chart |
| `code/` | The code that the run used |

![The Export result window. It lists five files in the folder and two files that stay out, because they are not code.](../../apps/anvil-site/assets/docs/export.webp "You see every file before the export, and what stays out.")

You see the list of files first. `--list` shows it in a terminal. Only code and
settings files are copied: data, notebooks and other files stay out. A file with
something like a key in it also stays out, and Anvil lists it. Keys and the
folders of your computer are taken out of the command. This check can miss
something, so read the folder before you share it. Nothing is uploaded.

The table in `README.md` also shows other seeds of the same run, and the runs of
the same experiment.

### Upload to Hugging Face

**Upload to Hugging Face** in the menu of a run sends the same files, and a model
that you choose, to your own account. You see every file first. Anvil always makes a
new private repository. You can make it public on Hugging Face later. It does not write
to a repository that already has files.

Sign in on this computer with `hf auth login`, with a token that can write. Anvil does
not read the token. The optimizer and other training files stay here. A trained model
can repeat parts of its training data, so think about that before you make it public.
Only a person can start an upload: the CLI and the tools for agents do not have it.

### Open a result from another person

**Open result** in the menu of the runs list, or `anvil run open <folder>`, shows
such a folder. Choose the project that has the data. Nothing runs yet. You see the
command, the code, the shared scores, and what is different on this computer: files
that are missing, data that changed, GPUs, and Python packages. Anvil does not install
packages.

The code comes from another person and can do everything that you can do. Read it, then
start the run, or add `--start` to the command. An agent cannot start it. If the folder
changed after you opened it, you must open it again.

The run gets its own copy of the shared code, so the files of your project do not
change. It uses the same seed, and the same model and dataset versions if the folder
has them. Afterwards the results show the shared score beside yours.

## Compare runs

Select two or more runs in **Runs** and choose **Compare**. The page shows the
curves together, the results, and only the settings that changed. It calls the
result too close if the difference can come from the seed, with the same rule as
an experiment.

![Two runs compared. Their curves are in one chart, a table has the results, and the only changed setting is embed 24.](../../apps/anvil-site/assets/docs/compare.webp "Two runs with one changed setting. One seed each is not enough, and Anvil says so.")

`anvil run compare <id> <id>` shows how the final metrics of two runs differ.

## Experiments

An experiment has a goal, a metric, and a budget of runs and minutes.

![An experiment with three setups and three seeds each. Embedding 24 is better than the baseline: a validation loss of 1.999 instead of 2.046.](../../apps/anvil-site/assets/docs/experiment.webp "A real experiment: three setups, three seeds each. The dots show every seed.")

### Start one

Choose **New experiment** in **Runs**, and give an agent the goal and the budget. From a
terminal, use `anvil run experiment start`, and launch runs with `--experiment <id>`. A
proposal can belong to an experiment too.

![The New experiment form: a goal, a project, a metric, a target, the most runs and the most training time.](../../apps/anvil-site/assets/docs/new-experiment.webp "A goal and a budget are enough. The agent chooses what to try.")

### The metric

The metric is any number that each run reports, in this order:

1. a key of `metrics.json` in `$ANVIL_RUN_DIR`. When this file exists, Anvil reads nothing else.
2. a line of the output with only a name and a number: `METRIC p95_ms=41.5` or
   `val_bpb: 0.9979`. The last value of a name counts.
3. the last value of a name in the chart: `metrics.jsonl`, or what Anvil read from the log.
4. `run_seconds`: the time the run took. Anvil measures it for every run that succeeds.

A run does not have to train a model. To make a benchmark faster, launch it as a
run and let it print its number:

```bash
anvil run experiment start --goal "Make the parser faster" --metric p95_ms --direction min
echo '{"version":1,"name":"parse-bench","command":"python3","args":["bench.py"]}' > bench.json
anvil run launch bench.json --experiment <id>   # bench.py prints METRIC p95_ms=41.5
```

To make the tests faster, use `--metric run_seconds` and a spec that runs the tests.

### Score the runs with a test set

A run can report its own number, but a saved test set is harder to fool:

```bash
anvil run experiment start --goal "Better at sums" --test-set math --target 0.8
anvil run launch train.json --experiment <id>
anvil run evaluate --test-set math --checkpoint-run <run id> --checkpoint <name> --name "Score"
```

The experiment keeps the version that is the newest when it starts, such as
`math@2`. An evaluation with that version joins the experiment by itself, and its
score belongs to the run that saved the checkpoint. The last score of a run
counts. A number with the same name that the run writes itself does not count,
and neither does an evaluation with other settings. Evaluations use the time of
the budget, but no runs. In the app, choose the set under **Score runs with**.

Many tries on one test set fit it by luck. Keep a second set, and use it one time
on the winner.

### Budget and results

Anvil refuses runs over the budget, groups runs that differ
only by seed, and decides from the metrics if the target was met. When a run
ends, Anvil wakes the agent that launched it, between its turns. If that turn
ends in an error, for example at a usage limit, Anvil sends the message again
after one minute, and then less and less often, at most once an hour.

An experiment can stall: nothing runs, and its agent does nothing. After 30
minutes Anvil asks the agent once to go on or to finish. If that does not help, or
no agent is left, **Runs → Experiments** marks it as stalled.

### When a setup is better

**Runs → Experiments** shows the goal, the budget that is left, each setup with its seeds, and the verdict. A setup is better only if the
gap to the baseline is larger than the seeds can explain. Anvil uses Welch's
t-test, and asks for a larger gap when you try more setups, because the best of
many is partly luck. So setups that are really the same get a wrong "better" in
at most 5% of experiments. Use three seeds for each setup: two can prove only a
very large gain. An unproven result says why, and about how many seeds it needs.

### The report

The report of an experiment is one page to read in the morning: the result and
its range, how sure Anvil is, every run with the reason it was tried, failed runs,
the time and money used, and what to try next. "Nothing beat the start" is a
result too. Each number links to its run, with an `anvil://` link that opens it in
the app. Paths of this computer and known keys are left out, so you can share it.

The start of a real one, without its links:

```text
# Make the model better at the next character

embedding 24 beat the start, and the gain holds up.

- Best: embedding 24, mean 1.999, from 1.988 to 2.01 over 3 runs
- Start: baseline, mean 2.046 over 3 runs

## How sure

It holds up. The difference is -0.04773 (likely -0.07025 to -0.02521). Anvil compared
the mean of each seed with Welch's t-test, and made the bar higher for the 2 setups tried.
```

**Save report** on the page of an experiment writes `report.md` and shows it in
the folder. `anvil run experiment report <id>` prints it, or writes it with
`--out report.md`. An agent gets it with the `experiment_report` tool.

### Baselines and restarts

If two runs finish without the metric of the experiment, Anvil refuses more runs
and lists the names that the runs did write.

The baseline is the first setup that finished. To choose another one, use
`anvil run experiment baseline <id> <run id>`. Runs are repeats only if the files
in `data` did not change. Anvil does not group runs whose data it could not read.

If Anvil restarts while an agent works on an active experiment, its chat
continues by itself. This happens once in 30 minutes, and only if Anvil was closed
for less than 30 minutes. In every other case, Anvil asks if the chat should resume.
An agent that only waited for a run needs no answer: when its message is ready,
Anvil opens its chat again, unless you closed the chat.

An agent in a terminal does the same if the terminal was lost, for example when the
computer restarted. Anvil starts the agent again in a new terminal, with the same
conversation. This can take some minutes, because Anvil first makes sure that the
terminal is gone. An agent that you closed stays closed.

## From the command line

The `anvil` command is on the path in the terminals of the app. It needs the app
to be running.

| Command | Use |
| --- | --- |
| `anvil run starter` | Train the tiny starter model |
| `anvil run fine-tune --model <id> --dataset <file or id>` | Fine-tune a model with the LoRA recipe |
| `anvil run launch spec.json --project <name>` | Start a run from a spec. Use `-` to read it from stdin |
| `anvil run propose spec.json` | Ask for approval first |
| `anvil run list`, `get <id>`, `logs <id>`, `cancel <id>` | Read and stop runs. `--full` gives everything |
| `anvil run wait <id>` | Wait until a run ends |
| `anvil run alert <id> --metric loss --above 5` | Ask for one message during a run. Also `--step`, `--quiet-minutes` and `--time-percent` |
| `anvil run evaluate`, `anvil run ask <prompt>` | Score or try a model or a checkpoint |
| `anvil run test-set save <name>`, `list`, `remove <name>` | Keep examples for evaluations |
| `anvil run again <id>`, `resume <id>`, `compare <id> <id>` | Repeat, continue and compare runs |
| `anvil run setup` | Install the packages for fine-tuning |
| `anvil run check-data <file or id>` | Find problems in a dataset |
| `anvil run limits` | Show or change the limits |

An agent hears about the end of its run. With `run_alert`, or `anvil run alert`, it also
gets one message during the run, for example to stop a bad run early.

A command in a terminal of the app always uses the Anvil that opened the terminal. In
another terminal, set `ANVIL_LOCAL_DATA_DIR` or pass `--data-dir` to reach an Anvil that
keeps its data outside `~/.anvil/local`.

## Other machines

A run looks the same wherever it trains: the same chart, log, checkpoints and agent
messages. Choose the place under **Run on** in **New run**. `anvil run places` lists the places
and their prices, and `--machine <id>` starts a run on your own machine.

### Your own machine over SSH

Open **Compute → Add machine** and enter `user@host`, or a `Host` name from your SSH
settings. Anvil uses your own keys. The machine needs Linux or macOS and a Python with
the training packages. It does not need Anvil.

![The Add machine window, with fields for the SSH target, a name, and the Python on that machine.](../../apps/anvil-site/assets/docs/add-machine.webp "Anvil checks the connection and the Python before it adds a machine.")

Anvil copies the saved code to the machine and trains there without needing the
connection. Lost contact is not a failure, and quitting Anvil does not stop the run.
Anvil brings the results back when the machine answers.

### Rented GPUs

![The Compute page: how busy two GPUs are, which run used which machine in the last two hours, and the machines you can add.](../../apps/anvil-site/assets/compute.webp "Compute shows every machine and provider. This picture shows sample data.")

Connect a provider in **Compute** with an API key, which Anvil keeps in the system
keychain. Each run gets its own machine, and Anvil turns it off when the run ends. The
machine also stops by itself after its time limit, when your computer is off.

| Provider | A run is | Before you start |
| --- | --- | --- |
| Runpod | A pod | An API key |
| Baseten | A training job in the project **Anvil** | An API key. Baseten must also turn on Training Jobs and SSH access for your organization: ask support@baseten.co |

Paid runs are off until you set two limits in **Compute → Limits**: the most for one run
and the most for a month. A paid run from an agent or the command line is a proposal
that you approve. `anvil run propose --gpu H100 --provider baseten` makes one. **Costs**
shows each charge. Costs are estimates until the bill of the provider confirms them.

**Baseten.** A job can wait up to an hour for a free GPU. Waiting costs nothing. When a
run succeeds, Anvil copies its newest checkpoint to Baseten's storage before it stops the
job. This can take up to 3 minutes of paid time. **Deploy on Baseten** then opens the job
in your browser, where you choose the GPU and start the deployment.

> [!WARNING]
> A deployment on Baseten costs money until you delete it there. The limits and the Costs
> page of Anvil do not include it.

The names and logos of Runpod and Baseten belong to them. They show where a run trains, and do
not mean a partnership or an endorsement.

> [!NOTE]
> SSH machines and providers are new, and were tested with simulated machines only. Start
> with one small run, and check at the provider that its machine is gone afterwards.

### An Anvil on another machine

`--ssh user@host` runs a command with the Anvil that is installed there. That machine
needs the `anvil` command on its path, a running Anvil, and the project. The run, logs
and files stay there.
