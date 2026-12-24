# Runs

A run trains a model and records its metrics, checkpoints, code and output.

## Sub-features
Guided recipes, a run spec, the review step, live progress, Checkpoints, Code, Output, Run again,
New seed.

## How to get to it
**Runs → + → New run**. Also: a template on the first screen, **New run** in the command palette,
`anvil run`, and the agent tools.

## Driving it
`starter-run` trains the tiny text model through the dialog. It proves that the run ends with a
validation loss and that its checkpoint is listed.

## Gotchas
- The page opens the newest run, so a flow must select its run by name.
- The first visit to a page can take 10 s while the development server compiles it.
- The heading says "Validation loss" only for a first result. Later runs show a verdict there, so
  read the row.
