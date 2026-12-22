import { expect, test } from "bun:test";
import { codeBaselines } from "./codeBaselines";

const run = (id: string, createdAt: number, over: object = {}) => ({
	id,
	createdAt,
	projectId: "p",
	experimentId: null as string | null,
	configuration: { recipe: "project-script" as const, model: "m" },
	provenance: {
		workspaceId: null,
		commit: null,
		dirty: null,
		snapshot: id as string | null,
	},
	...over,
});

test("starts from the last run of the same experiment, then of the same model", () => {
	const history = [
		run("later", 9, { experimentId: "e" }),
		run("other-model", 5, {
			configuration: { recipe: "project-script", model: "n" },
		}),
		run("same-model", 4),
		run("same-experiment", 3, { experimentId: "e" }),
		run("no-code", 6, { provenance: null }),
		run("other-project", 6, { projectId: "q" }),
	];
	const inExperiment = codeBaselines(
		run("this", 7, { experimentId: "e" }),
		history,
	);
	expect(inExperiment.start?.id).toBe("same-experiment");
	expect(inExperiment.options.map(({ id }) => id)).toEqual([
		"other-model",
		"same-model",
		"same-experiment",
	]);
	expect(codeBaselines(run("this", 7), history).start?.id).toBe("same-model");
	const first = codeBaselines(run("this", 1), history);
	expect(first.options).toEqual([]);
	expect(first.start).toBeUndefined();
});
