# @anvil/referee

Checks whether the results of an agent loop are real. It reruns the kept commits
of a loop's log in temporary git worktrees, several times each and interleaved,
and judges them with fresh runs only.

`anvil audit` is the command. How it works: [docs/anvil/audit.md](../../docs/anvil/audit.md).

```ts
import { audit, markdownReport } from "@anvil/referee";

const result = await audit(
	{ log: "results.tsv", cwd: process.cwd(), question: "final", repeats: 3, links: [], timeoutMinutes: 30, yes: true, dryRun: false, fresh: false },
	{ print: console.error, confirm: async () => true },
);
console.log(markdownReport(result));
```

To read another log format, add a `LogFormat` to `src/formats/index.ts`.

`src/protected` keeps fingerprints of protected test sets, finds their rows in
data, and scores a model on them without showing the rows. `anvil protect` is the
command: [docs/anvil/protected-sets.md](../../docs/anvil/protected-sets.md).

`plugin/` is a plugin for Claude Code and Codex, with a skill and the MCP server
of `src/mcp`: [docs/anvil/referee-plugin.md](../../docs/anvil/referee-plugin.md).
