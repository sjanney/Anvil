#!/usr/bin/env bash
# ANVIL: sets up a workspace of this repository. Anvil needs no .env, Docker or cloud account.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

bun install --frozen-lockfile

# Without this, gh picks Paradev's repository for issues and pull requests of a fork.
if ! gh repo set-default sjanney/Anvil 2>/dev/null; then
	echo 'gh is not set up. Add "-R sjanney/Anvil" to each gh command.'
fi
