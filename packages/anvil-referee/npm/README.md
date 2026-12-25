# anvil-referee

A local MCP server that checks whether an agent's experiment results are real.
It reruns the kept results of an agent loop (autoresearch's `results.tsv` or
pi-autoresearch's `.auto/log.jsonl`), compares repeated results, and keeps test
sets out of training data. It needs Node.js 20 or later and git.

```bash
claude mcp add anvil-referee -- npx -y anvil-referee
codex mcp add anvil-referee -- npx -y anvil-referee
```

Tools: `audit_plan`, `audit_run`, `compare`, `protected_add`, `protected_list`,
`protected_check`, `protected_score`. Pass `cwd`, the absolute path of the
repository, to the tools that take it.

Source and docs: https://github.com/sjanney/Anvil
