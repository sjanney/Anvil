import { gitDirectory, ProtectedStore, repositoryRoot } from "@anvil/referee";
import { CLIError } from "@superset/cli-framework";

export async function protectedSets() {
	const root = await repositoryRoot(process.cwd());
	if (!root)
		throw new CLIError(
			"Protected test sets belong to a Git repository.",
			"Run this inside the repository of the project.",
		);
	return { root, store: new ProtectedStore(await gitDirectory(root)) };
}

/** Pass on an error of the referee as a message for the person. */
export function asCLIError(error: unknown): never {
	if (error instanceof CLIError || !(error instanceof Error)) throw error;
	throw new CLIError(error.message);
}
