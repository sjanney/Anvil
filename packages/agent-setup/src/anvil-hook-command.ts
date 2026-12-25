/**
 * Cursor and Gemini read one settings file for the whole machine. A command with the path of one
 * Anvil copy breaks the others, so this one runs the script of the copy that owns the terminal.
 */
function scriptPath(scriptName: string): string {
	return `$SUPERSET_HOME_DIR/hooks/${scriptName}`;
}

export function getPerTerminalHookCommand(
	scriptName: string,
	{ arg, reply }: { arg?: string; reply?: string } = {},
): string {
	const script = `"${scriptPath(scriptName)}"`;
	const run = arg ? `${script} ${arg}` : script;
	// Outside an Anvil terminal the agent still waits for its input to be read, and for an answer.
	const skip = `cat >/dev/null${reply ? `; echo '${reply}'` : ""}`;
	return `if [ -n "$SUPERSET_HOME_DIR" ] && [ -x ${script} ]; then ${run}; else ${skip}; fi`;
}

export function isPerTerminalHookCommand(
	command: string | undefined,
	scriptName: string,
): boolean {
	return command?.includes(scriptPath(scriptName)) ?? false;
}
