# Audit an agent loop

Your agent worked all night and says it found eight improvements. Did it? If it
tried each change once and kept it because the score went up, some of those were
probably just lucky. `anvil audit` runs the kept changes again and tells you which
ones hold up.

All it takes is a git repository and the command that prints the score. The app doesn't
have to be open, and you don't need an account.

```bash
anvil audit results.tsv --dry-run      # show the plan, run nothing
anvil audit results.tsv                # ask, then run
anvil audit .auto/log.jsonl --steps --repeats 5 --report audit.md
```

Don't have Anvil installed? The [referee plugin](referee-plugin.md) does the same thing in
Claude Code and Codex. It needs Node.js 20 or later, on macOS or Linux.

## What it reads

| Log | Format | Command it runs by default |
| --- | --- | --- |
| `results.tsv` | autoresearch: commit, metric, memory, status, description | `uv run train.py` |
| `.auto/log.jsonl` | pi-autoresearch: config lines and one line for each run | `bash .auto/measure.sh` |

If you use another command, pass it with `--command`. It has to print the metric on
its own line, as `val_bpb: 0.9979` or `METRIC val_bpb=0.9979`. If you're after
speed, `--metric run_seconds` uses the time of each run.

A crash never counts as a result, even if the log writes it down as `0.000000`. In a
pi-autoresearch log, only the last segment counts, without the runs it ignores.

## How it judges

1. The first run your loop kept is the baseline. The ones it kept after that are
   the wins.
2. Each commit gets its own temporary git worktree, outside your checkout. Your
   files and branches aren't touched, and your hooks don't run. The copies are
   removed at the end, even if you press Ctrl+C or something fails.
3. The runs take turns: baseline, A, B, baseline, A, B. That's because a machine
   gets faster or slower over time, and this way it's fair to everyone. Repeat 1
   of every commit gets `ANVIL_SEED=1`, repeat 2 gets `ANVIL_SEED=2`, and so on.
   Read it in your script to vary the seed.
4. Only the fresh runs decide, and that goes for the baseline too. The score in the
   log was kept because it was good, so it can't prove anything. You still see it
   next to the fresh one.
5. The math is Welch's t-test at 5%, divided by the number of wins it judges. The
   answer is **holds up**, **worse**, or **not proven, needs N more runs**.

Normally you get the answer to one question: does the last kept change beat the
baseline? That only needs two commits. With `--steps`, the audit checks whether each
kept change beats the one before it. For that it needs every kept commit, and each
difference has to be larger.

If every run of a commit gives the same number, your script is ignoring the seed. Then
the audit can't measure luck, and it tells you that.

## Before it runs

The audit runs code from your repository, so it asks first. You see the commits, the
command and the number of runs. If the log doesn't say how long a run takes, it asks
to time one, then asks again once it has an estimate.

| Option | Use |
| --- | --- |
| `--dry-run` | Only show the plan |
| `--yes` | Don't ask. This is for scripts and agents |
| `--max-runs`, `--max-minutes` | Stop early. Run the same command again to carry on |
| `--timeout` | The most minutes one run can take (30) |
| `--link data` | Give each copy a path that git ignores, such as your data |
| `--metric` | The name that the command prints, if not the log's. `run_seconds` is the time of each run |
| `--higher-is-better` | For when the log doesn't say. Normally, lower is better |
| `--fresh` | Start over, without the runs of an earlier audit of the same log |

The log is only read, never run, and a commit id has to look like one before git
gets to see it. With `--steps`, a commit that isn't in the repository is skipped, and
the audit tells you which.

You can stop an audit at any time and pick it up later. Its progress is in git's own
folder (`.git/anvil-audit`). To add runs to a finished audit, raise `--repeats`.

## Output

You get a short summary. Add `--json` for scripts, or `--report audit.md` or
`--report audit.html` for one file you can share. The report doesn't have your home
folder, your user name or any values you set in the command.
