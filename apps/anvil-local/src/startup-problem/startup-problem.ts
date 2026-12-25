/** What a person can do when the local API cannot start. Null for other errors. */
export function startupProblem(
	error: unknown,
	{ port, dataDir }: { port: number; dataDir: string },
) {
	const code = (error as { code?: unknown } | null)?.code;
	if (code === "ELOCKED")
		return `Another copy of Anvil uses the data in ${dataDir}. Close it, then start again. To run a separate copy, use: bun run verify:anvil start`;
	if (code === "EADDRINUSE")
		return `Another program uses port ${port}. It can be an open copy of Anvil. Close it, or choose another port: ANVIL_LOCAL_PORT=${port + 1} bun run dev:anvil`;
	return null;
}
