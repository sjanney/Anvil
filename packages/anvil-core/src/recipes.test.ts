import { expect, test } from "bun:test";
import { guidedRunSchema, guidedRunSpec } from "./recipes";
import { SMALL_RUN_DISK_GIB } from "./run-spec";
import { tinyTextModelSpec } from "./tiny-text-model";

test("the starter model asks for little disk space, and a script for the limit of the host", () => {
	const script = (args: string[]) =>
		guidedRunSpec(
			guidedRunSchema.parse({
				recipe: "project-script",
				name: "Run",
				command: "python3",
				args,
				gpuIds: [],
			}),
		).limits?.minFreeDiskGiB;
	expect(script(tinyTextModelSpec("Starter").args)).toBe(SMALL_RUN_DISK_GIB);
	expect(script(["train.py"])).toBeUndefined();
});
