# Protected test sets

A test set says how good a model is only while the model has not learned from
it. Rows of the test set can end up in the training data by mistake, and an
agent that wants a better score can copy them on purpose. Each look at the
score also helps to fit choices to this one set.

A protected set makes these visible. It does not hide the file: an agent with
full access to the machine can still open it. Read [Keep the file out of
reach](#keep-the-file-out-of-reach) for a way to make that harder.

```bash
anvil protect add exam data/test.jsonl --scorer "python3 score.py" --metric accuracy
anvil protect check data/train.jsonl       # look for test rows in data
anvil protect score exam                   # the score, and how often it was taken
anvil protect list
```

For a person in a terminal, `check` also prints the rows below its answer:

```text
$ anvil protect check data/mixed.jsonl
data/mixed.jsonl: 2 rows are in a protected test set (set exam, lines 12, 27).
data/mixed.jsonl: 3 rows look like rows of a protected test set (set exam, lines 17, 21, 29).

data/mixed.jsonl:12 same as exam: {"prompt": "Can I change the email address on Reports? Thanks!", "expected": "Reports"}
```

## What it does

- **Keeps fingerprints, not rows.** `add` reads `.jsonl`, `.json`, `.csv`,
  `.tsv` or `.txt` rows and saves a hash of each row, of each long text field,
  and a short signature for near copies. They go to
  `.git/anvil-protected/<name>.json`, outside the checkout.
- **Refuses runs with test rows.** When a run lists its `data`, the host
  service checks the files before the run starts. A row that is the same as a
  test row, after case and spaces, stops the launch. The error names the file
  and the line numbers.
- **Warns on near copies.** A row that shares most of its text with a test row
  does not stop the run. The run's log starts with a line that names the lines.
- **Shows rows only to a person.** `anvil protect check` prints the rows when it
  writes to a terminal. An agent, the MCP tools and the run's log get line
  numbers only.
- **Gives a score, never the rows.** `score` runs the scorer with the path in
  `ANVIL_PROTECTED_FILE` and returns only the number it prints, such as
  `accuracy: 0.81`. When the scorer fails, its output is not shown, because it
  can hold rows.
- **Counts each scoring.** Every score is saved with the time and whether an
  agent or a terminal asked. The answer says how many times the set was scored.
- **Notices changes.** When the test file or the scorer changes after `add`,
  `list` and `score` say so, because scores from before and after are not
  comparable. A scorer is its command and the files of the repository that the
  command names.

## What it does not do

- It does not stop anyone from reading the file. It makes copies visible.
- It finds copies by their text. A row that says the same thing in other words,
  or a model that saw the test set some other way, is not found.
- The count of scorings is a count. Anvil does not turn it into a correction of
  the score.
- It checks the `data` that a run declares. A script that reads other files is
  not checked.

## Keep the file out of reach

Keep the test file outside the repository, or ignored by git and never
committed. A committed file can be read from git's history, whatever the
settings below say.

In Claude Code, two settings together keep the file from the agent's normal
tools. Add them to `.claude/settings.json` of the project:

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

The `Read` rule stops Claude's file tools. The sandbox stops the commands that
Claude runs, and the programs that they start, from reading the file. The
sandbox stops `anvil protect score` too. The `protected_score` tool of the
[referee plugin](referee-plugin.md) still works, because a local MCP server runs
outside the sandbox. Claude Code's documentation says that its sandbox is not a security
boundary, and that commands that run outside it, such as hooks and local MCP
servers, can still read the file. Treat these settings as a guard against
mistakes and easy shortcuts, not as a lock.
