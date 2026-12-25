---
name: anvil-run-experiments
description: Improve a model or any measured number toward a goal in Anvil with a series of runs inside a fixed budget. Use when a user asks to improve a metric, tune hyperparameters, make a benchmark or build faster, compare ideas, or let an agent run experiments on its own.
---

# Run experiments in Anvil

An experiment is a goal, one metric, and a budget. Anvil enforces the budget, records each run, and decides from the metrics if the target was met. You choose what to try.

Read `anvil-train-model` first if the project has no training script that works in Anvil. Tool names below have CLI forms under `anvil run experiment`.

## 1. Agree on the goal

You need four things:

- **Metric**: a number that each run reports, measured on validation data when there is any. The run can write it to `metrics.json`, or print it on its own line as `METRIC p95_ms=41.5` or `val_bpb: 0.9979`. `run_seconds` is the time of the run, which Anvil measures.
- **Direction and target**: for example, `min` and `0.35`. Leave out the target if the user has none.
- **Budget**: runs and total minutes. The defaults are 10 runs and 360 minutes.
- **Test set**: for a language model, a saved test set can score the runs in place of a metric. Pass `testSet` to `experiment_start`, and leave out the metric and direction. After each run, call `run_evaluate` with the same `testSet` and the checkpoint. The score then belongs to that run, and uses no run of the budget. Many tries on one set fit it by luck, so score the winner once on a second set.
- **Freedom**: what you may change. The validation data and the metric code are never included.

A run does not have to train a model. For "make the parser faster", launch the benchmark as the run, have it print `METRIC p95_ms=<value>`, and use `p95_ms` with `min`. The rest of this skill is the same: a baseline with three seeds, one change at a time, and the verdict of Anvil.

Take these from the request when you can. Ask one short question if the metric or the budget is unclear. Then call `experiment_start`, and tell the user the budget.

## 2. Measure the baseline

Launch the current setup with three seeds, before you change anything. Two seeds can prove only a very large gain. Then call `experiment_baseline` with one of these runs, before you see other results. Without it, the first setup that finishes becomes the baseline. A run that you start joins the active experiment of your workspace, also without its ID. Pass `none` as the experiment for a smoke run, so that it does not use the budget. The spread between the seeds is the noise. An idea that wins by less than the noise has not won.

Reserve budget now: three runs for the baseline and two at the end to confirm the winner.

After the first run, check that `experiment_get` shows a result. If `otherMetrics` is set, the metric name is wrong. Finish the experiment and start one with a name from that list. After two such runs, Anvil refuses more.

## 3. Repeat

1. **Read the evidence.** Call `experiment_get` for results, budget, and earlier hypotheses. Look at the curves and wrong outputs of the last run, not only its score.
2. **Choose one idea.** Take the one with the best expected gain for its cost. Fix errors in the data before you tune the model. Usual order: data, learning rate, regularization or model size, then small details.
3. **Write the hypothesis.** Pass it to `run_launch` before the run: "Loss is flat after step 500, so a higher learning rate should reach below 0.40." Include the experiment ID and a seed.
4. **Change one thing.** Pass it as an argument in the spec. Two changes in one run hide which one helped.
5. **End your turn.** Anvil sends a message when the run ends. Do not poll.
6. **Write the conclusion.** Use `run_note` with the numbers. State if the hypothesis was wrong. A failed idea is a result.

Save budget with short runs: compare several ideas at a small step count, and give the full length only to the best ones. A short run is a different setup, so compare it only with other short runs.

To launch several runs at one time, vary only the arguments. Do not edit code while runs wait, because a waiting run uses the code that exists when it starts.

## 4. Confirm

A single good run is not a win. Repeat the best setup with a new seed by using `run_again`. The `verdict` in `experiment_get` compares it with the baseline:

- `better`: the gap is larger than the seeds can explain. `difference` gives the likely range of the gain.
- `unproven`: read `reason`. For `seeds` or `close`, run seeds until both setups have `seedsNeeded`. If it is null, the gap is too small to prove, so report that. `same_every_seed` usually means that the script ignores `ANVIL_SEED`.
- `worse`: return to the best earlier setup.

Each setup that you try makes a lucky win more likely, so Anvil asks for a larger gap when there are more setups.

If you edit any file between the seeds, they are not repeats, because the code is different. The same is true if a file in `data` changed.

## 5. Finish

Stop when the target is met and confirmed, the budget is used, or three ideas in a row give no gain. Do not use the remaining budget only because it is there. If you have no good idea left, say so.

Call `experiment_finish` with a conclusion. Then call `experiment_report` and show the user its page as it is. Add what it cannot know:

- the goal, and if it was met
- baseline and best result, with seeds and range
- what helped, what did not, and what you did not test
- the run ID and checkpoint to use
- the best next experiment, if there is one

## Rules

- Never change the baseline after you see results, unless the user asks.
- Never change the validation data, the metric, or the target to get a better score. If they are wrong, stop and tell the user. The old results are then not comparable.
- Never train on validation or test rows.
- Do not change the host limits and do not start a second experiment to get more budget. Ask the user.
- Report each run, also failed and canceled ones.
- Stop and ask if two runs in a row fail for the same reason.
