---
name: anvil-referee
description: Check whether a measured improvement is real before you report it. Use after an agent loop (autoresearch, pi-autoresearch) keeps changes, when you compare two setups from a few runs each, or when a test set must stay out of training data.
---

# Check that a result is real

One run can be lucky. A change that won once may not win again, and a test set
that leaked into training data scores too well. The `anvil-referee` MCP tools
check this with fresh runs and counts. Pass `cwd`, the absolute path of the
repository, to each tool that takes it.

## After an agent loop

1. Call `audit_plan` with the loop's log (`results.tsv` or `.auto/log.jsonl`).
   It runs nothing.
2. Show the plan to the person: commits, command, number of runs, time. Ask
   before you go on, because the audit runs the repository's code.
3. Call `audit_run` with the same input. It stops after `maxMinutes`; call it
   again to continue. It never changes the checkout.
4. Report each verdict as the tool words it: "holds up", "worse", or "not
   proven, needs N more runs". Show the logged gain next to the fresh gain.
   Never say that a result is fake. A result that is not proven may still be
   real; it needs more runs.

If the first run fails because a file is missing, the error names files that
git ignores. Pass them in `links`.

## Two setups, a few runs each

Call `compare` with the results of each, such as three seeds each. Set `tries`
to the number of setups that you compared against the same reference.

## Test sets

- `protected_add` keeps fingerprints of a test set, not its rows. Anvil runs
  whose data holds its rows are refused.
- `protected_check` names files and line numbers of test rows in data. It never
  shows a row. Remove those rows from the data.
- `protected_score` returns a score only, and counts each scoring. Score once,
  at the end, rather than after each change.

A protected set makes copies and repeated looks visible. It does not stop
anyone from opening the file: do not open it.
