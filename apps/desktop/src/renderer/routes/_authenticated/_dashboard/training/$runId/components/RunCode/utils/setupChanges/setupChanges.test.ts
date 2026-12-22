import { expect, test } from "bun:test";
import { setupChanges } from "./setupChanges";

const setup = (over: object = {}, packages?: Record<string, string>) => ({
	spec: {
		version: 1 as const,
		name: "run",
		command: "python3",
		args: ["train.py"],
		gpuIds: [],
		...over,
	},
	provenance: {
		workspaceId: null,
		commit: null,
		dirty: null,
		environment: packages
			? { python: "3.12.8", platform: "macOS", packages }
			: null,
	},
});

test("lists changed settings and packages, and nothing for a repeat", () => {
	expect(setupChanges(setup(), setup())).toEqual([]);
	expect(
		setupChanges(
			setup({ seed: 0 }, { torch: "2.8", numpy: "2.0" }),
			setup(
				{ seed: 1, args: ["train.py", "--rank", "8"] },
				{ torch: "2.9", peft: "0.17", numpy: "2.0" },
			),
		),
	).toEqual([
		{
			kind: "command",
			before: "python3 train.py",
			after: "python3 train.py --rank 8",
		},
		{ kind: "seed", before: "0", after: "1" },
		{ kind: "package", name: "peft", before: null, after: "0.17" },
		{ kind: "package", name: "torch", before: "2.8", after: "2.9" },
	]);
});

test("does not call a package removed when one run has no package list", () => {
	expect(setupChanges(setup({}, { torch: "2.8" }), setup())).toEqual([]);
});
