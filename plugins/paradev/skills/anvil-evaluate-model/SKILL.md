---
name: anvil-evaluate-model
description: Evaluate Anvil checkpoints and compare training runs with held-out data, repeated seeds, run metrics, and the Playground. Use when a user asks what improved, whether a difference is real, which checkpoint to keep, or how to test a trained model.
---

# Evaluate a model in Anvil

Answer the user's question first: is it better, by how much, and how sure are you?

Put the runs side by side with `runs_compare`, or with `anvil run compare ID ID`. Read one with `run_get`. Compare finished runs only. A run with a `stopReason` stopped early, so its numbers are not final.

## Check that the comparison is fair

Do this before you compare numbers. `runs_compare` gives `sameCode` and `sameData`, and `run_code_diff` shows what changed. If one item differs, say so beside the result.

- The same validation data and the same number of rows. Compare the hashes in `provenance.data`.
- The same metric code, prompt format, and decoding settings.
- The same training budget, unless the budget is what you test.
- Known code. `provenance.tree` is equal for equal code. `changedSinceLaunch` means that the code changed while the run waited.
- No leaks. Search for validation rows in the training data. A result that looks too good usually has a leak.

## Decide if the difference is real

One run for each setup proves nothing, because the seed alone changes the result. Use `run_again` with a new seed until each side has three runs. Two can prove only a very large difference. Report the mean and the range.

- If the ranges overlap, say that the difference is unproven.
- For accuracy on `n` examples, the 95% margin is about `1 / sqrt(n)`. With 100 examples that is 10 points, so a 3-point gain means nothing.
- If you tried many setups, the best one is partly luck. Confirm it with a new seed.
- Choose settings with the validation set. Use a separate test set one time, at the end.

If the runs belong to an experiment, `experiment_get` groups the seeds and gives a verdict, the likely range of the difference, and the seeds that are still needed.

## Look at the outputs

A metric hides the type of mistake. Read at least 20 outputs, including the worst ones, and group the errors. Compare the same examples across models: count what the new model fixed and what it broke. Check small groups of the data separately, because an average can hide a group that became worse.

For a language model, also test empty input, very long input, and a request outside the training data. Compare it with the unmodified base model.

## Tools in Anvil

- `model_ask` sends one prompt to a model or a checkpoint. `run_evaluate` scores up to 1,000 examples, and `run_answers` with `wrongOnly` shows the mistakes. `answers_compare` shows what one model got right and the other did not. Score the base model and the checkpoint on the same examples.
- Use a saved test set when there is one: `test_sets_list`, then `testSet` in `run_evaluate`. Save examples that you will score again with `test_set_save`. Compare scores only for the same name and version.
- **Playground** compares one or two models on the same prompt. Use it to find problems, not to prove quality.
- **Evals** scores up to 1,000 examples. An answer counts if it is exactly the expected answer, contains it, ends with the same number, or matches a regular expression. Use the number for math with steps. It can score the base model in the same step, and the page of the run shows each answer. Use it for short, clear answers, such as labels.
- For other scores, write a script and launch it as a run. Write its scores to `metrics.json` and its outputs to `$ANVIL_RUN_DIR`.

Playground and Evals open LoRA adapters, downloaded Safetensors text models, and the starter model. The user can open them from a checkpoint with **Try it** and **Evaluate**. For other formats, use a script.

For speed, keep the hardware, input length, output length, and concurrency the same. Skip the first requests, and report throughput, p95 latency, and peak memory with the quality score.

## Report

Lead with the recommendation: keep, reject, or not proven. Then give a small table with the setup, seeds, mean, range, and baseline. Name the checkpoint, the mistakes it still makes, and the next test that would change your mind. Save the result with `run_note`.
