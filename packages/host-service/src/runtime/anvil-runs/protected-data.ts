import { resolve } from "node:path";
import {
	checkData,
	gitDirectory,
	leakText,
	ProtectedStore,
	repositoryRoot,
} from "@anvil/referee";
import { TrainingError } from "./training-error";

/**
 * Refuses a run whose data holds rows of a protected test set, and returns a
 * notice for rows that look like them. Gives line numbers, never the rows.
 */
export async function checkProtectedRows(
	cwd: string,
	data: readonly string[] | undefined,
) {
	if (!data?.length) return null;
	const root = await repositoryRoot(cwd);
	if (!root) return null;
	const store = new ProtectedStore(await gitDirectory(root));
	const reports = checkData(store, {
		root,
		paths: data.map((path) => resolve(cwd, path)),
	});
	const same = reports.filter((report) => report.same.length > 0);
	if (same.length > 0)
		throw new TrainingError(
			"PRECONDITION_FAILED",
			`${leakText(same.map((report) => ({ ...report, near: [] })))}\nRemove them from the data. Anvil does not show the rows here: run \`anvil protect check\` in a terminal to see them.`,
		);
	const near = reports.filter((report) => report.near.length > 0);
	return near.length > 0 ? `[anvil] ${leakText(near)}\n` : null;
}
