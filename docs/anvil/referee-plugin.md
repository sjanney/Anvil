# The referee plugin for Claude Code and Codex

If you just want your agent to check its own results, you don't need the Anvil app. This
plugin gives it a skill and a local MCP server with `audit_plan`, `audit_run`, `compare`,
`protected_add`, `protected_list`, `protected_check` and `protected_score`. To see what
those do, read [Audit an agent loop](audit.md) and [Protected test
sets](protected-sets.md).

The server runs on your machine and sends nothing over the network. All it needs is
Node.js 20 or later, and git. The code is in `packages/anvil-referee/plugin`.

## Install from this repository

Claude Code:

```bash
claude plugin marketplace add sjanney/Anvil
claude plugin install anvil-referee@superset
```

If you're already in a Claude Code session (2.1.275 or later), you can do both at once:
`/plugin install anvil-referee --marketplace sjanney/Anvil`.

Codex:

```bash
codex plugin marketplace add sjanney/Anvil --sparse .claude-plugin --sparse packages/anvil-referee/plugin
codex plugin add anvil-referee@superset
```

Wondering why it's called `superset`? That's the name of the marketplace in
`.claude-plugin/marketplace.json`, and it comes from the project that Anvil is a fork of.
Claude Code reads `.claude-plugin/plugin.json`, and Codex reads
`.codex-plugin/plugin.json` and `codex-mcp.json`.

Claude Code starts the server in your project, so the tools find the repository by
themselves. Codex starts it in the plugin's folder, so the agent has to pass the path of
the repository as `cwd`. The skill tells it to do that.

## Change the plugin

The server is one file, `plugin/server/anvil-referee-mcp.js`, built from
`packages/anvil-referee/src` and `packages/anvil-core/src`:

```bash
bun run --cwd packages/anvil-referee build:plugin
```

If you forget, a test fails because the file is older than the code. For a new version, raise `version` in both
`plugin.json` files and `SERVER_VERSION` in `src/mcp/server.ts` together.

## Publish to npm

The package has two uses. `npx anvil-referee audit` is the
[audit](audit.md) in a terminal. Without arguments, `npx -y anvil-referee` is the
MCP server that an agent starts.

Nothing is published yet, so `npx` doesn't work for now. These are the steps for the owner
of the repository, who needs an npm account with two-factor authentication.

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
