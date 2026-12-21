---
name: anvil-evaluate-model
description: Evaluate Anvil checkpoints and compare training runs using held-out examples, run metrics, and the Playground. Use when a user asks what improved, which checkpoint to keep, or how to test a trained model.
---

# Evaluate a model in Anvil

Read run status, configuration, validation metrics, and saved checkpoints before interpreting a result. Use the installed Anvil tools when available or `anvil run get` and `anvil run logs`.

Compare runs on the same held-out data and the same prompt and decoding settings. Name the metric and direction of improvement. For performance comparisons hold hardware, concurrency, input size, and output limits fixed. Report throughput, tail latency, and memory alongside quality when those measurements exist. Inspect failing examples before recommending a checkpoint.

Use the checkpoint action from the completed run to try supported artifacts in Playground or score them in Evals. A missing checkpoint or unsupported format needs a clear next step. Treat a small exact-match set as a smoke check and identify the examples the model still gets wrong.
