import { DEMO_CODE_PATCH } from "../fixtures";
import type { RunHandlers } from "./handler";

const NO_FILES = { files: [], total: 0, totalBytes: 0, committed: 0 };

export const codeHandlers: RunHandlers = {
	filesToSave: () => NO_FILES,
	savedFiles: () => NO_FILES,
	codeDiff: ({ from, id }, { demo }) => {
		const [before, after] = [from, id].map(
			(runId) => demo.runs.find((run) => run.id === runId)?.provenance,
		);
		return {
			patch: before?.snapshot === after?.snapshot ? "" : DEMO_CODE_PATCH,
			baseline: before,
		};
	},
	createBranch: () => ({ branch: "anvil/demo", commit: "", leftOut: [] }),
};
