# Training with Anvil

Start the desktop with `bun run dev:anvil`. You need macOS or Linux, and Python 3.

## Train a first model

The first time you open Anvil, it gives you a short tour of the main pages. If you skipped
it, or just want to see it again, open the account menu and choose **Help → Tour of Anvil**.

### 1. Sign in to your agent

Open **New chat**. If your agent isn't signed in yet, you'll see a strip above the message
box. Sign in to Claude Code or Codex the way you normally would, or choose **I use an API
key**. If you're curious which Python and GPU Anvil found, have a look at **Compute**.

![The New chat page. A strip above the message box says that Claude Code needs a sign-in. Below are three templates and the recent runs.](../../apps/anvil-site/assets/docs/new-chat.webp "New chat, with templates to start from and your recent runs.")

### 2. Train a tiny model

Choose **Train a tiny model from scratch** and send the prompt. The agent runs
`anvil run starter`, which trains for 60 steps on some sample text. If you haven't picked a
project, Anvil makes a starter one for you. All it needs is Python 3. If you'd like to
approve the run before it starts, add `--review`.

### 3. Follow the run

Open **Runs** and click on your run. One sentence at the top tells you how it's going, and
the loss curve grows while the model trains. The saved versions of the model are under
**Checkpoints**. **Code** shows what changed since an earlier run, and **Output** is the log.

![A fine-tune that still runs. The page says that the loss is 0.613 at step 80, and draws the training loss and the validation loss.](../../apps/anvil-site/assets/docs/training.webp "A fine-tune after 80 of 200 steps. The dashed line is the validation loss.")

### 4. Go on with your own data

That's the whole loop. Next, [fine-tune a model](#fine-tune-a-model) on your own examples,
then [test it](#test-a-model) next to the model it came from.

## Fine-tune a model

**Runs → New run** opens with the LoRA recipe already chosen. LoRA leaves the original model
as it is and trains a small adapter on top, which is why it works on ordinary computers.

1. Type the name of a base model from Hugging Face, or find one with **Browse**.
2. Add your data. That can be a JSONL, CSV or Parquet file in the project, or a dataset on
   Hugging Face. If the dataset has several configurations, add `:config` to its name.
3. Change the steps, the number of examples, the adapter size (rank) or the learning rate
   if you want to. The defaults are fine for a first try.
4. Look over the review and start the run.

![The New run form. It has a project, a base model, a dataset and the training settings.](../../apps/anvil-site/assets/docs/form.webp "The New run form with a small model and a file of support tickets.")

### The format of your data

Each row needs one of these:

| Columns | Example |
| --- | --- |
| A question and an answer | `prompt` or `instruction` or `question`, with `completion` or `response` or `output` or `answer` |
| A conversation | `messages` or `conversations` |
| Plain text | `text` |

In a conversation, the model learns from every assistant turn. If the conversation ends with
the user talking, those last turns are dropped, since there's no answer to learn from.

### Rows for the validation loss

Anvil sets aside about 10% of your rows, between 2 and 100 different ones, and never trains
on them. It uses them to measure the validation loss before and after training. Which rows
get set aside depends only on what's in them, so changing the seed or the number of examples
doesn't move them. The number of examples only limits the training rows, and the seed picks
which ones those are.

For a dataset on Hugging Face, Anvil reads the first 10,000 rows, or 1.25 times the number of
examples if that's more. The rows it sets aside always come from the first 10,000.

Broken and empty rows are skipped, and so is any row where the answer doesn't start within
512 tokens. The page of the run tells you how many rows were used, set aside and skipped. If
a loss ever comes out as something that isn't a number, training stops with an error.

Anvil also writes down which version of the model and dataset it got from Hugging Face, so
you get the same ones when you repeat or resume the run.

### Check the data

If your data is a file, **Review** checks it before anything starts. It tells you how many
rows the recipe can read, and looks for copies, empty or broken rows, very long rows, email
addresses, API keys, card numbers, and one answer that most of the rows share. It reads the
file with the same code as the recipe, so what you see is what training gets. It's only a
heads-up, and you can start the run anyway.

![The review step of a new run. The data check says that training can use 600 of 600 rows and that Anvil found no problems.](../../apps/anvil-site/assets/docs/review.webp "The review step, with the data check at the end.")

### The result

When a run finishes, its page opens with the validation loss and how it compares with your
earlier runs on the same model and data.

![A finished fine-tune. Its validation loss is 0.003896 after 200 steps, and a line below the chart says that there is no sign of overfitting.](../../apps/anvil-site/assets/docs/finished.webp "This run took 6 minutes on a processor, with no GPU. The support tickets are made up, and many are alike, so the loss gets very low.")

Every checkpoint also keeps the optimizer, the step and the history, so `resume` carries on
until the run reaches the number of steps you first asked for. Checkpoints from older
versions of Anvil only have the weights, so their step count starts over.

### Packages

The recipe uses MLX on Apple chips, and PEFT on NVIDIA GPUs or a plain processor. Both need
some Python packages. The easy way is to click **Set up training** in **New run** or
**Compute → Limits**, or to run `anvil run setup`. Anvil then installs them in a Python of
its own, in a folder called `training-python` next to its runs, and uses that one from then
on. You need Python 3.10 or newer, and up to 6 GB of disk space.

If you'd rather use your own Python, install the packages there:

```bash
python3 -m pip install mlx-lm datasets torch transformers    # Apple chips
python3 -m pip install torch transformers peft datasets      # NVIDIA GPU or processor
```

If something's missing, Anvil tells you before the run starts. For a virtual environment, put
the full path of its Python in **Compute**. Clear the field to go back to `python3`.

## Test a model

On the page of a run, every checkpoint has two buttons: **Try it** and **Evaluate**.

### Playground

In the **Playground** you ask one or two models the same question and watch them write their
answers. If you open one of your checkpoints, Anvil puts its base model next to it for you.

![The Playground. The fine-tuned model and its base model answer two questions in a row about a help desk.](../../apps/anvil-site/assets/docs/playground.webp "The fine-tuned model on the left knows the answers of this help desk. Its base model on the right does not.")

- **Follow-up questions.** Just keep typing. Each model remembers its own earlier answers
  until you choose **Start over** or pick another model. If the conversation gets too long
  for a model, Anvil drops the oldest questions and tells you.
- **Options** is where you set a system prompt, the temperature and the longest answer.
- **Speed.** A small model stays loaded, so your next answer starts sooner. Anvil closes it
  after 5 minutes, or when a run starts on this machine.

### Evals

A few questions in the Playground give you a feeling. **Evals** gives you a number. Hand it
up to 1,000 prompts with the answers you expect, as a JSONL file or pasted in, and it scores
the model on all of them. It can score the base model at the same time.

![The Evals form with a checkpoint, a way to score it, and a saved test set of 16 examples.](../../apps/anvil-site/assets/docs/evals.webp "An eval of a checkpoint and its base model, with a saved test set.")

You decide what counts as correct:

| Scoring | An answer is correct if it |
| --- | --- |
| Exact | Is exactly the expected answer |
| Contains | Has the expected answer in it, as whole words or numbers: 14 does not contain 4 |
| Number | Ends with the same number: 1,250.0 is the same as 1250. For a model that explains its steps |
| Pattern | Matches the expected answer, which is a Python regular expression |

You can read every answer afterwards. Compare two evals, and you'll see exactly which
examples only one of the models got right. Agents can do this too, with `answers_compare`.

![Two evals compared. The fine-tuned model got 15 examples right that its base model got wrong.](../../apps/anvil-site/assets/docs/answers.webp "The fine-tuned model got 16 of 16 right, and its base model got 1. These questions are close to the training rows, so real data gives lower scores.")

Answers can be up to 64 tokens, or longer if the answer you expect is long. When you score by
number or by pattern, they get 512. If your model explains its steps first, give it more room
with **Longest answer**. Anvil marks any answer that got cut off. The starter model never
stops talking by itself, so this setting doesn't change its answers.

### Test sets

If you'll use the same examples again, choose **Save as a test set** in Evals. That keeps the
examples, the scoring and the longest answer together under one name. Save under the same name
again and you get a new version. The old version never changes, so you can still compare old
scores. Each run shows which version it used, such as `math@2`, and agents and the command
line use the same sets.

Use examples the model hasn't seen in training, or the score won't mean much. Both pages can
open LoRA adapters, Safetensors text models you've downloaded, and the starter model. Adapters
from the MLX recipe load with `mlx-lm`, and everything else with `torch` and `transformers`.

Saving a test set doesn't stop anyone from training on it. To do that, protect the file with
`anvil protect add`, and Anvil refuses any run that has its rows in `data`. You can read more
in [Protected test sets](protected-sets.md).

## Models and datasets

### Models

**Models** searches Hugging Face and puts the ones that fit your machine first. Keep in mind
that the memory figure is only what it takes to load the weights. Training needs more.

Anvil asks before it downloads anything large. Downloads run one after another, and if one
fails you'll see why. Some models are gated. For those, accept the terms on Hugging Face, then
sign in on this machine with `hf auth login`.

![The Models page with GPT-2 open. It fits on this machine, and a table says that you can run it, fine-tune it and train every weight.](../../apps/anvil-site/assets/docs/models.webp "The Models page. A machine with 16 GB of memory has room to train every weight of GPT-2.")

### Datasets

Not sure where to start? **Datasets** opens with a short list that works well with the LoRA
recipe. Preview the first rows, and if you like what you see, choose **Use this dataset** to
open a new run with it.

![The list of datasets. It starts with data from your own runs, then has six datasets that are good for a first fine-tune.](../../apps/anvil-site/assets/docs/datasets.webp "Data from your own runs comes first, then six datasets for a first fine-tune.")

### Disk space

Models add up quickly. **On this machine** lists everything in your Hugging Face cache, and
you can delete what you don't need.

**Compute → Storage** shows how much each run takes up, along with your workspaces and the
code Anvil saved for your runs. You can delete whole runs there. To delete a single
checkpoint, go to the page of its run.

![The Storage page. Downloaded models use 272 MB and runs use 1.11 MB, and each one has a delete button.](../../apps/anvil-site/assets/docs/storage.webp "Storage in Compute. Tick several runs or models to delete them together.")

## Let an agent run it

Agents come with Anvil's skills for training, experiments and evals, so you can just ask. An
agent can start and cancel runs without checking with you each time. If you'd rather look
first, ask it to propose the run. The proposal shows up in **Runs** and in the chat, where you
can edit it, and nothing starts until you choose **Start run**.

![A chat with an agent. Its reply holds live cards for an eval and a training run.](../../apps/anvil-site/assets/agent-chat.webp "The runs that an agent starts are live cards in its chat. This picture shows sample data.")

![A run that waits for approval, with its command, model, data and the reason that the agent gave.](../../apps/anvil-site/assets/approve.webp "A run that an agent proposed. It starts only when you approve it. This picture shows sample data.")

### Lessons

New to this? Ask "teach me what overfitting is". The agent trains a few tiny networks, each
in a few seconds, and asks what you think will happen before it shows you. There are lessons
on learning rate, overfitting, data and seeds, and all they need is Python 3.

### Fine-tunes and messages

You don't need a script for a fine-tune. Ask for one, and the agent uses the built-in LoRA
recipe through `run_fine_tune`.

When the run ends, Anvil messages the agent, so nobody has to sit and wait. The agent also
hears about it if you cancel the run, decline or change the proposal, or quit Anvil halfway
through. If the agent is busy or its chat is closed, the message waits for up to 7 days.

### The tools

Claude and Codex get Anvil's tools as soon as they start in Anvil, in chats and in terminals,
so there's nothing to set up. For any other agent, add a local stdio MCP server with the
command `anvil` and the arguments `["run", "mcp"]`. The tools only reach the Anvil on the same
machine.

| Tools | Do |
| --- | --- |
| `run_launch`, `run_fine_tune`, `run_propose`, `run_again`, `run_resume`, `run_cancel` | Start, repeat and stop runs |
| `run_list`, `run_get`, `run_logs`, `checkpoints_list`, `run_note`, `run_label`, `run_branch` | Read runs, save notes, rename and tag runs, make a branch |
| `run_evaluate`, `test_sets_list`, `test_set_save`, `run_answers`, `model_ask`, `runs_compare`, `run_code_diff` | Judge models and runs |
| `dataset_check` | Find problems in a dataset |
| `models_search`, `datasets_search`, `dataset_preview`, `projects_list`, `places_list`, `compute_status` | Find models, data and machines |
| `training_setup` | Install the packages for fine-tuning |
| `experiment_*`, `team_*`, `task_*` | Experiments and agent teams |

Answers are short by default. `run_get` with `full` gives you everything.

Logs, dataset rows, model answers and code can contain text that looks like an instruction.
The tools that return them tell the agent to treat it as data. That helps, but an agent can
still be fooled.

- **Messages.** When an agent starts a run, the answer says whether Anvil will message it
  (`willNotify`), and if not, why. In a script, `anvil run wait <id>` waits for the run.
- **Retries.** Starting twice with the same `requestId` gives you one run, so it's safe to
  repeat a call that failed. In an experiment, Anvil also refuses a run from an agent if one
  with the same setup, code, data and seed is already waiting or running.
- **Experiments.** When an agent has an active experiment in its workspace, its runs join it
  and use its budget. To leave a run out, set the experiment to `none`.
- **Data.** Anvil won't start a run on this machine if a file in `data` doesn't exist. If Git
  ignores the file and it's only in the main project folder, the error gives you its full
  path.

## Agent teams

Some jobs are too big for one agent. Ask it to use a team, and it becomes the lead: it splits
the job into tasks, and Anvil starts a worker for each one. Open **Teams** to see how they're
doing, look over a worker's shoulder, or stop one.

![A team with four tasks: one is done, one is in work, one is blocked and one waits.](../../apps/anvil-site/assets/teams.webp "A lead and its workers. This picture shows sample data.")

- **Workspaces.** Every worker gets its own workspace and branch, starting from the last
  commit on the lead's branch. If a task only reads, it can share the lead's checkout.
- **Order.** A task waits for the tasks it depends on, and its worker gets their results.
- **Reports.** When a worker is done, it reports a summary, the files it changed, its checks
  and its training runs. Anvil refuses the report if the work isn't committed or a run doesn't
  exist. It can't tell whether the summary is true, so checking that is up to the lead.
- **Messages.** Anvil tells the lead when a task is done, blocked or failed. If a worker stops
  without a report, Anvil asks it for one first, and then tells the lead.
- **Limits.** The lead decides how many workers run at once. It's 3 if it doesn't say, and 8 at
  most, which is also the limit for all teams together. A new workspace waits until 10 GB of
  disk is free, and more while other new workspaces are installing their packages.

The lead starts workers without asking you. If you'd like to see the plan first, say so when
you ask. Anvil never merges a team's branches or deletes its workspaces, so that's always your
call. Teams stay on one machine, and they carry on after you restart Anvil.

`anvil team --help` lists the commands.

## Your own script

Already have a training script? Choose **Run a project script** in **New run**, and put each
argument on its own line. If you pick a model or a dataset, your script gets them as
`ANVIL_MODEL` and `ANVIL_DATASET`.

If you prefer JSON, **Write a run spec** opens an editor. A spec has `version: 1`, `name` and
`command`, and you can add `args`, `gpuCount`, `gpuIds`, `seed`, `data` and `limits`. Here's an
[example](starter/linear-regression.json).

Anvil runs the command in the project folder, or in the workspace you started it from. It
doesn't check what the script does, so only run ones you trust. Keep secrets in your training
environment and out of the spec, because the spec is saved with the run.

If a run uses the files of a workspace, those files stay until the run ends. When you archive
the workspace, Anvil asks whether to stop the run or let it finish, and its files, terminals
and chats stay around until then. When you delete the workspace, its runs are canceled first.
Their saved checkpoints are kept.

Your script writes its results to the folder in `ANVIL_RUN_DIR`:

| File | Content |
| --- | --- |
| `metrics.json` | One JSON object with the final numbers |
| `metrics.jsonl` | One JSON object for each step, for example `{"step":20,"loss":0.42}`. Anvil draws the live chart from it |
| `checkpoints/` | One file or folder for each checkpoint |

If there's text in these files, Anvil skips it and uses the numbers next to it. The chart
always covers the whole run. For a long one it draws a few hundred points, and makes sure to
keep the first, the last, and the highs and lows in between.

You don't have to write any of these files. Without them, Anvil reads what your script prints.
It understands the logs of Hugging Face Trainer, lines such as `step 10 loss 0.5`, JSON lines
such as `{"step": 10, "loss": 0.5}`, and the values next to a `tqdm` progress bar. It also
finds checkpoints that Trainer saves in the project.

### Charts

**By time** shows which of two runs learns faster, because it draws them over the time each
one was active. Your script doesn't have to do anything for this. Anvil notes the step every
15 seconds and spreads out the time in between. Runs from before this existed have no times.

**By tokens** draws the chart over the number of tokens the run trained on. That's the fair
comparison when two runs have rows of different lengths or use different batch sizes. The
built-in fine-tune counts tokens for you, without padding. In your own script, write a running
total as `trained_tokens` in each line. Hugging Face's `num_input_tokens_seen` works too.

The result of a fine-tune also has `trained_tokens_per_second`. It only counts the time spent
on training steps, and leaves out validation and saving.

To look closer, drag across the chart and it zooms into those steps. **Reset zoom** takes you
back. If you drag past the right edge while the run is still training, new steps keep
appearing as they come in.

### Checkpoints

Anvil copies your script's checkpoints into the folder of the run, subfolders included. It
doesn't follow symbolic links. If two runs were using the same folder when a checkpoint was
written, Anvil won't guess whose it was. The output of the run tells you where the files are.

![The Checkpoints tab with four checkpoints. The one at step 200 is marked as the best.](../../apps/anvil-site/assets/docs/checkpoints.webp "Each checkpoint can be tried, scored or resumed.")

They're sorted by training step. Anvil takes the step from `anvil_checkpoint.json`, then
`trainer_state.json`, then the number in the name. **Best** is the one with the lowest
validation loss, or the best value of the metric if the run is part of an experiment.
Sometimes there's no best one. That happens when the checkpoints don't have the metric, or when
they have several validation losses and none is called `validation_loss`, `eval_loss` or
`val_loss`.

Anvil keeps every checkpoint unless you tell it not to. If they take up too much space, set
**Last checkpoints to keep** under **Compute**, **Limits**. From then on, when a run ends,
Anvil keeps the best checkpoint and that many of the last ones. It never throws away one that
you set to **Always keep**, one that another run needs, or one without a score.

To clean up runs that have already ended, use **Remove old checkpoints** in **Compute →
Storage**. Each run keeps its best and its last checkpoint, and the same three kinds are safe
here too.

One thing to watch out for: without `gpuCount` or `gpuIds`, your script can't see NVIDIA GPUs
and runs on the CPU. On a Mac, a script can always use the GPU.

## Find a run

Search above the list by name or tag, or use the buttons next to it to sort and filter. Press
`X` on two runs to select them, then [compare them](#compare-runs).

### Names, tags and pins

After a while you'll have a lot of runs. The menu of a run lets you change its **Name and
tags**, **Pin** it or **Archive** it. A pinned run stays at the top, however old it gets. An
archived run disappears from the list until you choose **Archived** in the filter. Its files
stay where they are, and its experiment still counts it. You can also filter by tag, and
agents see the same names and tags as you do.

![The menu of a run: Name and tags, Pin, Archive, Open folder, Create branch, Export result, Upload to Hugging Face and Delete run.](../../apps/anvil-site/assets/docs/run-menu.webp "Everything you can do with a finished run.")

### Needs you

**Needs you**, at the top of **Runs**, is everything that's waiting for a person: runs to
approve, runs that failed or went quiet, workers with a question or a permission request, a
team that's waiting for disk space, and experiments nobody is working on. The number on the
**Runs** icon tells you how many there are.

Things disappear from the list once you or an agent deals with them, and you can dismiss most
of them yourself. If a worker has a question, open its blocked task in **Teams** to answer.

## The queue

![The list of runs. Five runs are queued, one is training and three are done.](../../apps/anvil-site/assets/docs/queue.webp "Nine runs of an experiment. They train one after another.")

Runs on the CPU wait their turn, and Anvil trains one at a time. If your script uses CUDA, set
`"gpuCount": 1` to take any free GPU, or `"gpuIds": [0]` to choose one. GPU runs can train side
by side, as long as their GPUs are free.

When the oldest run in the queue needs more GPUs than are free, later runs can go ahead of it
for up to 10 minutes. After that, everyone waits for it. If `nvidia-smi` doesn't answer, Anvil
keeps trying for 2 minutes before the waiting runs fail.

Anvil won't take a run that asks for a GPU your machine doesn't have. It shares out the GPUs
between all the Anvils you have open on the machine, but it can't see other programs that use
them. GPU runs need Linux and `nvidia-smi`. Evals ask for one GPU by themselves if there is
one, and the starter model always runs on the CPU.

### When you cancel a run

A run gets the chance to save its work. Anvil sends SIGTERM to its process group, and the
script then has 30 seconds to save a checkpoint before Anvil sends SIGKILL.

A run that ends because of a signal has exit code 128 plus the signal number. If the script
had already finished, it keeps its own result, even if you cancel while Anvil is copying the
checkpoints. Anvil keeps up to 65,536 characters of the log. Removing a project cancels its
runs.

## Limits

Nobody wants to wake up to a full disk, or to a run that broke at 11 pm and kept going. Anvil
stops a run when it hits the time limit, makes no progress, has a loss that explodes or isn't
a number, or when the disk is almost full. The run is marked as failed, with the reason, and
gets 30 seconds to save a checkpoint first. Time while the machine is asleep doesn't count.

![The Limits page: the longest run is 6 hours, a silent run stops after 30 minutes, and 10 GiB of disk stay free.](../../apps/anvil-site/assets/docs/limits.webp "The limits of this machine, in Compute.")

By default, a run can take 6 hours and go 30 minutes without progress. Up to 20 runs can wait
in the queue, and a run needs 10 GiB of free disk to start. You can change all of this in
**Compute**, or with a command such as `anvil run limits --max-run-minutes 600`.
`anvil run limits` alone shows what's set now. If a run is waiting for space, **Change limit**
is right there on the run.

In a spec, you can set `limits.maxMinutes`, `limits.minFreeDiskGiB`, `limits.stallMinutes` and
`limits.stopOnDivergence`. The first two can only lower the limit of the machine. The built-in
recipes ask for less disk space, so a small run doesn't have to wait for 10 GiB.

A Mac won't fall asleep by itself during a run. It also stays awake for 10 minutes afterwards,
so an agent has time to start the next one. The screen can still turn off, and closing the lid
still puts it to sleep. Runs on your own SSH machine don't keep the Mac awake. You can turn
this off in **Compute → Limits** or with `anvil run limits --no-keep-awake`. It doesn't work on
Linux.

## Repeat and resume

Three weeks later, you'll want to know what exactly you ran. When a run starts, Anvil saves
the code of your Git project, including changes you haven't committed and new files. It goes
into a commit under `refs/anvil/runs/<run id>` in your local repository. Your branch, index and
files aren't touched, and a normal `git push` doesn't send it anywhere.

Files that Git ignores stay out, and so do `.env` files that Git doesn't track. You can see
the uncommitted files before a run starts, in the **New run** form or with
`anvil run uncommitted`. Afterwards they're in the **Code** tab, or in
`anvil run uncommitted <id>`. If the changed files are bigger than 100 MB together, Anvil
doesn't save the code.

Anvil also records a fingerprint of each path in `data`, and the Python packages if the
command is `python`, `torchrun`, `accelerate`, `uv` or a shell script. For a shell script, it
looks at the `python3` on your PATH. For runs on this computer it adds the system, processor,
memory and NVIDIA driver, so you can compare speeds. It doesn't record the name of your
computer.

`anvil run again <id>` repeats a run and tells you what's different this time. Add `--seed 2`
for another seed, or `--exact` for the code as it was. `anvil run resume <id>` picks up at the
newest checkpoint. Your script gets `ANVIL_SEED`, `ANVIL_PROJECT_DIR` and `ANVIL_RESUME_FROM`.

![The Code tab of a run. The code is the same as before, and the command has one new setting: embed 24.](../../apps/anvil-site/assets/docs/code.webp "The Code tab says what changed since an earlier run.")

If a run turned out well and you want its code back, choose **Create branch** in its menu, or
use `anvil run branch <id>`. You get a new branch with the saved code, on top of the commit the
run started from. Your checkout stays as it is, and nothing is pushed. The commit message has
the notes and results of the run. If the code was already committed, the branch simply points
at that commit and has no message of its own.

New files that aren't code, such as data, stay out unless the run's command names them, and
Anvil lists what it left out. New code and settings files do go in, whatever they contain, so
look at the branch before you push it.

In the app, the message that follows has **Open workspace**. It opens the branch in a new
workspace, where you can check the changes and create a pull request.

Quitting Anvil stops your training, so it asks first if something is running. If the run saved
a checkpoint, you can resume it next time.

## Share a result

"It works on my machine" isn't much of a result. **Export result** in the menu of a run, or
`anvil run export <id>`, makes a folder that shows someone else how you got there:

| File | Holds |
| --- | --- |
| `README.md` | What Anvil recorded, how to run it again, and what is not known |
| `result.json` | The command, settings, seed, versions, data fingerprints and scores |
| `requirements.txt` | The version of every Python package |
| `metrics.jsonl` | The last points of the chart |
| `code/` | The code that the run used |

![The Export result window. It lists five files in the folder and two files that stay out, because they are not code.](../../apps/anvil-site/assets/docs/export.webp "You see every file before the export, and what stays out.")

You see the list of files before anything is written, or with `--list` in a terminal. Only
code and settings files are copied, so data, notebooks and everything else stay out. If a file
seems to have a key in it, it stays out as well, and Anvil tells you which one. Keys and the
folders of your computer are also taken out of the command. Nothing is uploaded.

This check can miss something, so read the folder before you share it.

If you ran other seeds of the same run, or it was part of an experiment, those runs are in the
table in `README.md` too.

### Upload to Hugging Face

**Upload to Hugging Face** in the menu of a run sends the same files to your own account,
together with a model if you choose one. You see every file first. It always goes into a new
private repository, never into one that already has files, and you can make it public on
Hugging Face when you're ready.

Sign in on this computer with `hf auth login`, using a token that can write. Anvil doesn't
read the token. The optimizer and other training files stay here. Before you make a model
public, remember that it can repeat parts of the data it was trained on.

Only a person can start an upload. The command line and the agent tools can't do it.

### Open a result from another person

Did someone send you a result? Choose **Open result** in the menu of the runs list, or use
`anvil run open <folder>`, and pick the project that has the data. Nothing runs yet. First you
see the command, the code, their scores, and what's different on your computer: missing files,
data that changed, GPUs and Python packages. Anvil doesn't install packages for you.

It's someone else's code, and it can do anything you can do on your computer. Read it before
you start the run, or before you add `--start` to the command. An agent can't start it for you.
If the folder changes after you opened it, you have to open it again.

The run gets its own copy of the shared code, so your project files don't change. It uses the
same seed, and the same versions of the model and dataset if the folder has them. When it's
done, you see their score next to yours.

## Compare runs

Select two or more runs in **Runs** and choose **Compare**. You get their curves in one chart,
their results, and only the settings that are different. If the gap is small enough to come
from the seed, Anvil says it's too close to call, using the same rule as in an experiment.

![Two runs compared. Their curves are in one chart, a table has the results, and the only changed setting is embed 24.](../../apps/anvil-site/assets/docs/compare.webp "Two runs with one changed setting. One seed each is not enough, and Anvil says so.")

In a terminal, `anvil run compare <id> <id>` shows how the final numbers of two runs differ.

## Experiments

One good run can be luck. An experiment tries your ideas several times each and tells you
which ones really help. You give it a goal, a metric, and a budget of runs and minutes.

![An experiment with three setups and three seeds each. Embedding 24 is better than the baseline: a validation loss of 1.999 instead of 2.046.](../../apps/anvil-site/assets/docs/experiment.webp "A real experiment: three setups, three seeds each. The dots show every seed.")

### Start one

Choose **New experiment** in **Runs**, tell the agent what you're after, and set the budget.
From a terminal, use `anvil run experiment start` and launch your runs with
`--experiment <id>`. Runs that wait for your approval can be part of an experiment too.

![The New experiment form: a goal, a project, a metric, a target, the most runs and the most training time.](../../apps/anvil-site/assets/docs/new-experiment.webp "A goal and a budget are enough. The agent chooses what to try.")

### The metric

The metric can be any number your runs report. Anvil looks for it in this order:

1. A key of `metrics.json` in `$ANVIL_RUN_DIR`. If this file exists, Anvil doesn't look any
   further.
2. A line of the output with just a name and a number, such as `METRIC p95_ms=41.5` or
   `val_bpb: 0.9979`. If a name comes up more than once, the last value counts.
3. The last value of that name in the chart, from `metrics.jsonl` or the log.
4. `run_seconds`, the time the run took. Anvil measures it for every run that succeeds.

It doesn't have to be about training. If you want to make a benchmark faster, launch it as a
run and let it print its number:

```bash
anvil run experiment start --goal "Make the parser faster" --metric p95_ms --direction min
echo '{"version":1,"name":"parse-bench","command":"python3","args":["bench.py"]}' > bench.json
anvil run launch bench.json --experiment <id>   # bench.py prints METRIC p95_ms=41.5
```

To speed up your tests, use `--metric run_seconds` and a spec that runs them.

### Score the runs with a test set

A run can report its own number, but a saved test set is harder to fool:

```bash
anvil run experiment start --goal "Better at sums" --test-set math --target 0.8
anvil run launch train.json --experiment <id>
anvil run evaluate --test-set math --checkpoint-run <run id> --checkpoint <name> --name "Score"
```

The experiment sticks with the version of the set that was newest when it started, such as
`math@2`. Any eval with that version joins the experiment by itself, and its score goes to the
run that saved the checkpoint. If a run is scored more than once, the last score counts. A
number with the same name that the run writes itself doesn't count, and neither does an eval
with other settings. Evals use up time from the budget, but not runs. In the app, choose the
set under **Score runs with**.

If you try enough things on one test set, something will fit it by luck. Keep a second set
that nobody looks at, and use it once, on the winner.

### Budget and results

Anvil refuses runs that go over the budget. It groups the ones that differ only by seed, and
checks the numbers to see whether you've reached your target. When a run ends, Anvil wakes the
agent that started it, between its turns. If that goes wrong, for example because the agent hit
a usage limit, Anvil tries again after a minute, then less and less often, but at least about
once an hour.

Sometimes an experiment just stops: nothing is running, and the agent isn't doing anything.
After 30 minutes, Anvil asks the agent once to carry on or finish up. If that doesn't help, or
there's no agent left, **Runs → Experiments** marks it as stalled.

### When a setup is better

**Runs → Experiments** shows the goal, what's left of the budget, every setup with its seeds,
and the verdict. Anvil only calls a setup better when its gap to the baseline is bigger than
the seeds can explain.

The more setups you try, the more likely it is that one of them gets lucky, so the gap has to
be bigger too. Under the hood it's Welch's t-test, set up so that setups which are really the
same get called better in at most 5% of experiments.

Use three seeds for each setup. With two, only a very large gain can be proven. If Anvil can't
tell, it says why, and about how many more seeds it would take.

### The report

The report is one page to read with your morning coffee: what came out, how sure Anvil is,
every run and why it was tried, the ones that failed, the time and money it took, and what to
try next. "Nothing beat the start" is a result too.

Every number links to its run with an `anvil://` link that opens it in the app. Paths of your
computer and keys that Anvil recognizes are left out, so you can share the report.

Here's how a real one starts, without the links:

```text
# Make the model better at the next character

embedding 24 beat the start, and the gain holds up.

- Best: embedding 24, mean 1.999, from 1.988 to 2.01 over 3 runs
- Start: baseline, mean 2.046 over 3 runs

## How sure

It holds up. The difference is -0.04773 (likely -0.07025 to -0.02521). Anvil compared
the mean of each seed with Welch's t-test, and made the bar higher for the 2 setups tried.
```

**Save report** on the page of an experiment writes `report.md` and shows you where it is.
`anvil run experiment report <id>` prints it, or saves it with `--out report.md`. Agents get it
with the `experiment_report` tool.

### Baselines and restarts

If two runs finish without the metric of the experiment, something's off. Anvil refuses more
runs and lists the names your runs did write, so you can spot the typo.

The first setup that finishes becomes the baseline. To choose another one, use
`anvil run experiment baseline <id> <run id>`. Runs only count as repeats of each other if the
files in `data` didn't change, and Anvil doesn't group runs whose data it couldn't read.

If Anvil restarts while an agent is working on an experiment, the chat carries on by itself.
It does this at most once in 30 minutes, and only if Anvil was closed for less than 30 minutes.
Otherwise, it asks you whether the chat should resume. If the agent was only waiting for a run,
you don't have to do anything: Anvil opens its chat again when the message is ready, unless you
closed the chat.

It's the same for an agent in a terminal, for example when your computer restarted. Anvil
starts it in a new terminal, in the same conversation. That can take a few minutes, because
Anvil first makes sure the old terminal is really gone. If you closed the agent yourself, it
stays closed.

## From the command line

The terminals in the app already have the `anvil` command. It needs the app to be open.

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

An agent always hears when its run ends. With `run_alert`, or `anvil run alert`, it can also
ask for one message during the run, for example to stop a bad one early.

In a terminal of the app, a command always goes to the Anvil that opened the terminal. In any
other terminal, set `ANVIL_LOCAL_DATA_DIR` or pass `--data-dir` if your Anvil keeps its data
somewhere else than `~/.anvil/local`.

## Other machines

A run looks the same wherever it trains. You get the same chart, log and checkpoints, and your
agent gets the same messages. Choose the machine under **Run on** in **New run**. In a
terminal, `anvil run places` lists what you have and what it costs, and `--machine <id>` starts
a run on your own machine.

### Your own machine over SSH

If there's a bigger computer you can reach over SSH, open **Compute → Add machine** and enter
`user@host`, or a `Host` name from your SSH settings. Anvil uses the keys you already have. The
machine needs Linux or macOS, and a Python with the training packages. You don't have to
install Anvil on it.

![The Add machine window, with fields for the SSH target, a name, and the Python on that machine.](../../apps/anvil-site/assets/docs/add-machine.webp "Anvil checks the connection and the Python before it adds a machine.")

Anvil copies the saved code over and trains there. After that it doesn't need the connection,
so you can quit Anvil or lose your Wi-Fi and the run keeps going. When the machine answers
again, Anvil brings the results back.

### Rented GPUs

![The Compute page: how busy two GPUs are, which run used which machine in the last two hours, and the machines you can add.](../../apps/anvil-site/assets/compute.webp "Compute shows every machine and provider. This picture shows sample data.")

Connect a provider in **Compute** with an API key. Anvil keeps the key in your system keychain.
Each run gets its own machine, and Anvil turns it off when the run ends. If your computer is
off by then, the machine still stops by itself at its time limit.

| Provider | A run is | Before you start |
| --- | --- | --- |
| Runpod | A pod | An API key |
| Baseten | A training job in the project **Anvil** | An API key. Baseten must also turn on Training Jobs and SSH access for your organization: ask support@baseten.co |

You can't spend anything by accident. Paid runs are off until you set two limits in **Compute →
Limits**: the most for one run, and the most for a month. When an agent or a command wants a
paid run, it can only propose one, for example with
`anvil run propose --gpu H100 --provider baseten`, and you approve it. **Costs** shows every
charge. The amounts are estimates until the provider's bill confirms them.

**Baseten.** You may have to wait up to an hour for a free GPU, but waiting costs nothing. When
a run succeeds, Anvil copies the newest checkpoint to Baseten's storage before it stops the
job, which can take up to 3 minutes of paid time. **Deploy on Baseten** then opens the job in
your browser, where you choose the GPU and start the deployment.

> [!WARNING]
> A deployment on Baseten costs money until you delete it there. Anvil's limits and its Costs
> page don't include it.

The names and logos of Runpod and Baseten belong to them. They're here to show where a run
trains, and don't mean a partnership or an endorsement.

> [!NOTE]
> SSH machines and providers are new, and so far we've only tested them with simulated
> machines. Start with one small run, and check with the provider that its machine is gone
> afterwards.

### An Anvil on another machine

If Anvil is also installed on the other machine, `--ssh user@host` runs a command there. That
machine needs the `anvil` command on its path, Anvil open, and the project. The run, logs and
files stay on it.
