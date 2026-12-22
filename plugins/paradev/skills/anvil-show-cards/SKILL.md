---
name: anvil-show-cards
description: Show Anvil training data as interactive cards in a chat reply, such as run curves, results by seed, a plan for the next runs, changed answers, or dataset samples. Use when you compare runs, report a result, suggest runs, or inspect training data in an Anvil chat.
---

# Show data as cards in Anvil

A fenced block with the language `anvil-card` becomes an interactive card in an Anvil chat. You name the runs or the file. Anvil reads the data, so the card always shows the recorded numbers and stays current while a run trains.

Cards draw in Anvil chats only. In a terminal the user sees the JSON, so write a small table there.

## Rules

- Say the answer first, in one or two sentences. The card is the evidence for it.
- Use a card when the user can explore something in it. One number needs no card.
- Use one card for each question. Do not repeat a card that is still correct.
- Use full run and experiment IDs from `run_list` or `experiment_get`. A card with a short or invented ID shows as code.
- Write the JSON without comments. Leave out the fields that you do not need.
- Every card accepts a `title`. Name what it shows, for example "Three LoRA ranks".

## Compare curves

```anvil-card
{
  "card": "compare",
  "runs": ["RUN_ID", "RUN_ID"],
  "metric": "validation_loss",
  "from_step": 600,
  "mark": { "step": 850, "label": "Rank 32 is lowest" }
}
```

Up to 5 runs. `metric` is a name from `metrics.jsonl`. Set `from_step` when the difference is only visible late in training. Set `mark` to the step that your text is about.

## Results by seed

```anvil-card
{ "card": "seeds", "experiment": "EXPERIMENT_ID" }
```

Or give `"runs": [...]` with 2 to 24 finished runs, and `metric` if it is not the main result. Anvil groups the runs that differ only by seed and says if a difference is proven.

## Plan the next runs

```anvil-card
{
  "card": "plan",
  "runs": ["RUN_ID", "RUN_ID"],
  "seeds": 3,
  "args": { "--steps": 1200 }
}
```

This repeats up to 4 earlier runs with 1 to 8 new seeds each. The user can change the plan and starts it from the card. `args` sets command line flags for all of them. Leave it out to repeat the runs as they were, which is the only fair comparison with the old results.

Use this card when the user wants to choose. If the user asked you to run something, launch it yourself. Do not do both. Anvil sends you a message when each run ends.

## Compare answers

```anvil-card
{
  "card": "answers",
  "run": "EVAL_RUN_ID",
  "against": "EVAL_RUN_ID",
  "show": "worse",
  "dataset": "data/train.jsonl"
}
```

Both must be runs from **Evals**, on the same questions. `against` is the model from before, for example the base model. Set `dataset` to the training file to let the user look for similar examples.

## Look at training data

```anvil-card
{
  "card": "dataset",
  "file": "data/train.jsonl",
  "validation": "data/validation.jsonl",
  "max_tokens": 512,
  "search": "refund"
}
```

A JSONL, JSON or CSV file in the project, up to 64 MB. If the workspace does not have the file, Anvil looks in the main project folder. The card finds repeated examples, empty answers, examples that are also in `validation`, and examples longer than `max_tokens`. Set `max_tokens` to the maximum length that the training uses. Token counts are estimates.
