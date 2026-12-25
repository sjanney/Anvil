import { expect, test } from "bun:test";
import { cancelActiveRuns, findActiveRuns } from "./activeRuns";

type Answer = () => Promise<{ id: string; name: string }[]>;

function hosts(answers: Record<string, Answer>) {
	const canceled: string[] = [];
	const asked: string[][] = [];
	return {
		canceled,
		asked,
		clientFor: (hostUrl: string) => ({
			workspaceCleanup: {
				activeRuns: {
					query: ({ workspaceIds }: { workspaceIds: string[] }) => {
						asked.push(workspaceIds);
						return answers[hostUrl]?.() ?? Promise.resolve([]);
					},
				},
			},
			anvilRuns: {
				cancel: {
					mutate: async ({ id }: { id: string }) => canceled.push(id),
				},
			},
		}),
	};
}

test("asks each host once about its workspaces", async () => {
	const { clientFor, asked } = hosts({
		a: async () => [{ id: "run", name: "tiny" }],
	});
	const owner: Record<string, string> = { one: "a", two: "a", three: "b" };
	const runs = await findActiveRuns(
		["one", "two", "three", "gone"],
		(id) => owner[id] ?? null,
		clientFor,
	);
	expect(runs).toEqual([{ id: "run", name: "tiny", hostUrl: "a" }]);
	expect(asked).toEqual([["one", "two"], ["three"]]);
});

test("a host that is old or silent does not hold up the archive", async () => {
	const { clientFor } = hosts({
		old: () => Promise.reject(new Error("No such procedure")),
		silent: () => new Promise(() => {}),
	});
	expect(
		await findActiveRuns(["old", "silent"], (id) => id, clientFor, 0),
	).toEqual([]);
});

test("cancels the runs that wait before the one that trains", async () => {
	const { clientFor, canceled } = hosts({});
	await cancelActiveRuns(
		["trains", "waits"].map((id) => ({ id, name: id, hostUrl: "a" })),
		clientFor,
	);
	expect(canceled).toEqual(["waits", "trains"]);
});
