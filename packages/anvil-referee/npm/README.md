# anvil-referee

Checks whether the results of an agent loop are real.

A loop such as [autoresearch](https://github.com/karpathy/autoresearch) tries a
change, runs it once, and keeps it if the score went up. One run can be lucky.
The referee runs the kept changes again with new seeds, and says which ones hold
up. It needs Node.js 20 or later and git, on macOS or Linux.

## In a terminal

Run it in the git repository of the loop:

```bash
npx anvil-referee audit results.tsv --dry-run            # show the plan, run nothing
npx anvil-referee audit results.tsv --report audit.md    # ask, run, and write a report
npx anvil-referee audit .auto/log.jsonl --steps          # check each kept change
```

It reads autoresearch's `results.tsv` and pi-autoresearch's `.auto/log.jsonl`.
Pass `--command` if the loop has its own way to print the score. The runs use
temporary copies, so your files and branches are not changed.

The audit runs the code of the repository, so it shows the plan and asks first.
Read `ANVIL_SEED` in your script to give each run another seed. If you do not,
every run can give the same number, and the referee cannot measure luck.

[How it judges, and all options](https://github.com/sjanney/Anvil/blob/main/docs/anvil/audit.md)

## For an agent

Without arguments, the package is a local MCP server:

```bash
claude mcp add anvil-referee -- npx -y anvil-referee
codex mcp add anvil-referee -- npx -y anvil-referee
```

Tools: `audit_plan`, `audit_run`, `compare`, `protected_add`, `protected_list`,
`protected_check`, `protected_score`. Pass `cwd`, the absolute path of the
repository, to the tools that take it.

The package itself sends nothing over the network.

Source and docs: https://github.com/sjanney/Anvil
