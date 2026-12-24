import path from "node:path";
import { getBinDir } from "./paths";

const SERVER_NAME = "anvil";
const ARGS = ["run", "mcp"];

/**
 * What the tools need to find this copy of Anvil, and the agent to wake when a run
 * ends. Codex passes a tool server only the variables that its config names.
 */
const ENV_NAMES = [
	"ANVIL_LOCAL_DATA_DIR",
	"SUPERSET_HOME_DIR",
	"SUPERSET_ORGANIZATION_ID",
	"SUPERSET_TERMINAL_ID",
	"SUPERSET_WORKSPACE_ID",
];

function anvilBin(): string {
	return path.join(getBinDir(), "anvil");
}

/** Anvil's tools for a chat, in the form that ACP's `session/new` takes. */
export function anvilToolServers(env: Record<string, string | undefined>) {
	if (!env.ANVIL_LOCAL_DATA_DIR) return [];
	return [
		{
			name: SERVER_NAME,
			command: anvilBin(),
			args: ARGS,
			env: ENV_NAMES.flatMap((name) => {
				const value = env[name];
				return value ? [{ name, value }] : [];
			}),
		},
	];
}

/** Passed at launch, so the user's own agent settings stay as they are. */
export function claudeAnvilToolsBlock(): string {
	const config = JSON.stringify({
		mcpServers: {
			[SERVER_NAME]: { type: "stdio", command: anvilBin(), args: ARGS },
		},
	});
	// A single word can be a subcommand, such as "update", that takes no tools.
	return `if [ -n "$ANVIL_LOCAL_DATA_DIR" ] && [ -x ${shellQuote(anvilBin())} ] && [[ ! "$1" =~ ^[a-z-]*[a-z]$ || "$1" == -* ]]; then
  _anvil_tools=1
  for _anvil_arg in "$@"; do
    [ "$_anvil_arg" = "--" ] && break
    [ "$_anvil_arg" = "--strict-mcp-config" ] && _anvil_tools=""
  done
  [ -n "$_anvil_tools" ] && _superset_claude_args+=(${shellQuote(`--mcp-config=${config}`)})
fi
`;
}

export function codexAnvilToolsBlock(): string {
	const settings = {
		command: anvilBin(),
		args: ARGS,
		env_vars: ENV_NAMES,
	};
	const flags = Object.entries(settings).map(
		([key, value]) =>
			`-c ${shellQuote(`mcp_servers.${SERVER_NAME}.${key}=${JSON.stringify(value)}`)}`,
	);
	return `if [ -n "$ANVIL_LOCAL_DATA_DIR" ] && [ -x ${shellQuote(anvilBin())} ]; then
  _superset_codex_args+=(${flags.join(" ")})
fi`;
}

function shellQuote(value: string): string {
	return `'${value.replaceAll("'", "'\\''")}'`;
}
