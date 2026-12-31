import type { RunHandlers } from "./handler";

const exported = () => ({
	path: "",
	files: [{ path: "README.md", bytes: 1840 }],
	leftOut: [],
	hasCode: false,
});

const refuseFolder = () => {
	throw new Error("The demo cannot open a folder.");
};

export const resultHandlers: RunHandlers = {
	resultFiles: exported,
	exportResult: exported,
	uploadState: () => null,
	uploadPlan: () => ({
		account: { problem: "signed-out" },
		files: [],
		leftOut: [],
		checkpoints: [],
	}),
	openResult: refuseFolder,
	rerunResult: refuseFolder,
};
