# Protected test sets

A student who has seen the exam gets a great score, and you learn nothing from it.
It's the same with a model. Test rows end up in the training data by accident, or
because an agent that wants a better score puts them there. And every time you look at
the score, you're a little more likely to pick what suits this one set.

When you protect a set, Anvil catches these things and shows you. It doesn't hide the
file, though: an agent with full access to your machine can still open it. [Keep the file
out of reach](#keep-the-file-out-of-reach) has a way to make that harder.

```bash
anvil protect add exam data/test.jsonl --scorer "python3 score.py" --metric accuracy
anvil protect check data/train.jsonl       # look for test rows in data
anvil protect score exam                   # the score, and how often it was taken
anvil protect list
```

If you run `check` in a terminal yourself, it also prints the rows:

```text
$ anvil protect check data/mixed.jsonl
data/mixed.jsonl: 2 rows are in a protected test set (set exam, lines 12, 27).
data/mixed.jsonl: 3 rows look like rows of a protected test set (set exam, lines 17, 21, 29).

data/mixed.jsonl:12 same as exam: {"prompt": "Can I change the email address on Reports? Thanks!", "expected": "Reports"}
```

## What it does

- **It keeps fingerprints, not your rows.** `add` reads `.jsonl`, `.json`, `.csv`,
  `.tsv` or `.txt` files. It saves a hash of each row and of each long text field, and
  a short signature to spot near copies. They go to
  `.git/anvil-protected/<name>.json`, outside your checkout.
- **It refuses runs with test rows in them.** If a run lists its `data`, Anvil checks
  those files before it starts. One row that matches a test row is enough to stop it,
  and different capitals or spaces don't fool it. The error tells you the file and the
  line numbers.
- **It warns you about near copies.** If a row has most of its text in common with a
  test row, the run still starts, but its log begins with the lines to look at.
- **Only a person gets to see the rows.** `anvil protect check` prints them when it
  writes to a terminal. Agents, the MCP tools and the log of the run only get line
  numbers.
- **It gives you the score and nothing else.** `score` runs your scorer with the path in
  `ANVIL_PROTECTED_FILE` and only passes on the number it prints, such as
  `accuracy: 0.81`. If the scorer fails, you don't see its output, because there could be
  rows in it.
- **It counts every look.** Each score is saved with the time, and with whether an
  agent or a terminal asked for it. The answer tells you how many times the set was
  scored.
- **It notices changes.** If the test file or the scorer changes after `add`, `list` and
  `score` tell you, because you can't compare scores from before and after. The scorer
  is its command, plus the files in the repository that the command names.

## What it does not do

It's a good safety net, but it has holes, and you should know where they are:

- It doesn't stop anyone from reading the file. It only spots the copies.
- It goes by the text. If a row says the same thing in other words, or the model saw the
  test set some other way, Anvil won't notice.
- It counts how often the set was scored, but it doesn't correct the score for that.
- It only checks the `data` that a run declares. If your script reads other files, those
  aren't checked.

## Keep the file out of reach

Keep the test file outside the repository, or have git ignore it and never commit it.
Once it's committed, anyone can read it from git's history, whatever you set below.

In Claude Code, two settings together keep the file away from the agent's normal
tools. Add them to `.claude/settings.json` in the project:

```json
{
  "permissions": { "deny": ["Read(./data/test.jsonl)"] },
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "filesystem": { "denyRead": ["./data/test.jsonl"] }
  }
}
```

The `Read` rule stops Claude's file tools. The sandbox stops the commands Claude runs,
and any programs those start, from reading the file. That includes `anvil protect
score`. The `protected_score` tool of the [referee plugin](referee-plugin.md) still
works, because a local MCP server runs outside the sandbox.

This isn't a lock. Claude Code's own documentation says that its sandbox is not a
security boundary, and that commands outside it, such as hooks and local MCP servers,
can still read the file. It does protect you from mistakes and easy shortcuts.
