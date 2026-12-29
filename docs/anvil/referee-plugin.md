# The referee plugin for Claude Code and Codex

The plugin gives an agent the referee without the Anvil app: a skill, and a
local MCP server with `audit_plan`, `audit_run`, `compare`, `protected_add`,
`protected_list`, `protected_check` and `protected_score`. It lives in
`packages/anvil-referee/plugin`. Read [Audit an agent loop](audit.md) and
[Protected test sets](protected-sets.md) for what the tools do.

The server runs on this machine with Node.js 20 or later and git. It sends
nothing over the network.

## Install from this repository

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

Both read the marketplace in `.claude-plugin/marketplace.json`. Its name,
`superset`, comes from the project that Anvil forks. Each tool reads its own
manifest: `.claude-plugin/plugin.json` for Claude Code,
`.codex-plugin/plugin.json` and `codex-mcp.json` for Codex.

Claude Code starts the server in the project, so the tools find the repository
themselves. Codex starts it in the plugin's folder, so the agent passes `cwd`,
the path of the repository. The skill tells it to.

## Change the plugin

The server is one file, `plugin/server/anvil-referee-mcp.js`, built from
`packages/anvil-referee/src` and `packages/anvil-core/src`:

```bash
bun run --cwd packages/anvil-referee build:plugin
```

A test fails when the file is older than the code. Raise `version` in both
`plugin.json` files and `SERVER_VERSION` in `src/mcp/server.ts` together.

## Publish to npm

The package has two uses. `npx anvil-referee audit` is the
[audit](audit.md) in a terminal. Without arguments, `npx -y anvil-referee` is the
MCP server that an agent starts.

Nothing is published yet. These are the steps for the owner of the repository.
They need an npm account with two-factor authentication.

1. Check that the name is still free: `npm view anvil-referee` must answer
   `404`. If it is taken, change `name` in `packages/anvil-referee/npm/package.json`
   and the commands in `npm/README.md`.
2. Build the package:
   ```bash
   bun run --cwd packages/anvil-referee pack:npm
   cd packages/anvil-referee/dist-npm
   npm pack --dry-run
   ```
   The list must hold `bin/anvil-referee.js`, `README.md`, `LICENSE.md` and
   `package.json`, and nothing else.
3. Try it from a folder outside the repository:
   ```bash
   npm pack                       # writes anvil-referee-0.1.0.tgz
   mkdir /tmp/try && cd /tmp/try && npm init -y
   npm install /path/to/anvil-referee-0.1.0.tgz
   npx anvil-referee --version
   npx anvil-referee audit --help
   ```
4. Sign in and publish:
   ```bash
   npm login
   cd packages/anvil-referee/dist-npm && npm publish --access public
   ```
5. Then the server can be added without the plugin:
   ```bash
   claude mcp add anvil-referee -- npx -y anvil-referee
   codex mcp add anvil-referee -- npx -y anvil-referee
   ```

For the next version, raise the versions as in [Change the plugin](#change-the-plugin)
and repeat from step 2.
