# Audit an agent loop

An agent loop tries a change, runs a script once, and keeps the change if the
score went up. One run can be lucky, so some kept changes are not real gains.
`anvil audit` reruns the kept changes and says which hold up.

It runs on its own: it needs a git repository and the command that prints the
score. It does not need the app, the host service or an account.

```bash
anvil audit results.tsv --dry-run      # show the plan, run nothing
anvil audit results.tsv                # ask, then run
anvil audit .auto/log.jsonl --steps --repeats 5 --report audit.md
```

Without Anvil installed, `npx anvil-referee audit` is the same command. It needs
Node.js 20 or later, on macOS or Linux.

## What it reads

| Log | Format | Command it runs by default |
| --- | --- | --- |
| `results.tsv` | autoresearch: commit, metric, memory, status, description | `uv run train.py` |
| `.auto/log.jsonl` | pi-autoresearch: config lines and one line for each run | `bash .auto/measure.sh` |

Pass `--command` for any other command. The command must print the metric on
its own line, as `val_bpb: 0.9979` or `METRIC val_bpb=0.9979`. With
`--metric run_seconds`, the time of each run is the metric.

A crash is never a result, also when the log writes it as `0.000000`. Only the
last segment of a pi-autoresearch log counts, without runs that it ignores.

## How it judges

1. The first kept run is the baseline. Later kept runs are the wins.
2. Each commit gets its own temporary git worktree, outside your checkout. Your
   files, branches and hooks are not touched or run. The copies are removed at
   the end, also after Ctrl+C or a failure.
3. The runs are interleaved, as baseline, A, B, baseline, A, B, because a
   machine gets faster or slower over time. Repeat 1 of every commit gets
   `ANVIL_SEED=1`, repeat 2 gets `ANVIL_SEED=2`, and so on. Read it in the script
   to vary the seed.
4. Only the fresh runs decide, for the baseline too. The logged score of a win
   was kept because it was high, so it is shown only beside the fresh one.
5. Anvil uses Welch's t-test at 5%, divided by the number of wins that it
   judges. It says **holds up**, **worse**, or **not proven, needs N more runs**.

By default it asks one question: does the last kept change beat the baseline?
That needs two commits. `--steps` asks whether each kept change beats the one
before it. That needs every kept commit, and a larger difference for each.

If every run of a commit gives the same number, the script ignores the seed and
the audit cannot measure luck. It says so.

## Before it runs

The audit runs code from your repository. It shows the commits, the command and
the number of runs, and asks. Without an estimate from the log, it first asks
to time one run, then asks again with the estimate.

| Option | Use |
| --- | --- |
| `--dry-run` | Show the plan and run nothing |
| `--yes` | Do not ask. For scripts and agents |
| `--max-runs`, `--max-minutes` | Stop early. Run the same command again to continue |
| `--timeout` | Most minutes for one run (30) |
| `--link data` | Link a path that git ignores, such as data, into each copy |
| `--metric` | The name that the command prints, if not the log's. `run_seconds` is the time of each run |
| `--higher-is-better` | When the log does not say. Lower is better by default |
| `--fresh` | Forget the runs of an earlier audit of the same log |

A log is only data. Text in it is never run, and a commit id must look like one
before git sees it. A commit that is not in the repository is skipped with
`--steps`, and named.

Progress is kept in git's own folder (`.git/anvil-audit`). A stopped audit
continues where it stopped. Raise `--repeats` to add runs to a finished audit.

## Output

A short summary, `--json` for scripts, and `--report audit.md` or
`--report audit.html` for one file to share. The report holds no home folder,
user name or values set in the command.
