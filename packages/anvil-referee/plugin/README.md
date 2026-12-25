# Anvil referee plugin

A plugin for Claude Code and Codex. It gives an agent a skill and a local MCP
server with these tools:

| Tool | What it does |
| --- | --- |
| `audit_plan`, `audit_run` | Rerun the kept results of an agent loop and say which hold up |
| `compare` | Say whether one setup beats another from a few results of each |
| `protected_add`, `protected_list`, `protected_check`, `protected_score` | Keep a test set out of training data, and count each scoring |

The server is `server/anvil-referee-mcp.js`, built from `packages/anvil-referee`
by `bun run build:plugin`. It needs Node.js 20 or later, and runs on this
machine only. It sends nothing over the network.

## Install

Claude Code:

```bash
claude plugin marketplace add sjanney/Anvil
claude plugin install anvil-referee@superset
```

In a Claude Code session (2.1.275 or later), one step does both:
`/plugin install anvil-referee --marketplace sjanney/Anvil`.

Codex:

```bash
codex plugin marketplace add sjanney/Anvil --sparse .claude-plugin --sparse packages/anvil-referee/plugin
codex plugin add anvil-referee@superset
```

The marketplace is the repository's `.claude-plugin/marketplace.json`, which
Codex reads too. Its name, `superset`, comes from the project that Anvil forks.

Without the plugin, add only the server:

```bash
claude mcp add anvil-referee -- node /path/to/plugin/server/anvil-referee-mcp.js
codex mcp add anvil-referee -- node /path/to/plugin/server/anvil-referee-mcp.js
```
