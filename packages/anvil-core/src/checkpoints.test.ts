import { expect, test } from "bun:test";
import { newestFirst, stepFromName } from "./checkpoints";

const at = (name: string, updatedAt: number) => ({ name, updatedAt });

test("orders by step when copy times disagree, and places the rest by time", () => {
	const ordered = newestFirst([
		at("out-checkpoint-500", 30),
		at("out-checkpoint-1500", 20),
		at("out-checkpoint-1000", 10),
		at("final", 40),
		at("old-model", 1),
	]);
	expect(ordered.map(({ name }) => name)).toEqual([
		"final",
		"out-checkpoint-1500",
		"out-checkpoint-1000",
		"out-checkpoint-500",
		"old-model",
	]);
	expect(stepFromName("adapter-v2")).toBeNull();
});
