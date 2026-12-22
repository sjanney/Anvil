import { expect, test } from "bun:test";
import { runFailure } from "./runFailure";

test.each([
	["torch.OutOfMemoryError: CUDA out of memory. Tried 2 GiB", 1, "gpu-memory"],
	["ModuleNotFoundError: No module named 'peft'", 1, "missing-package"],
	["FileNotFoundError: [Errno 2] data.jsonl", 1, "missing-file"],
	["step 40 loss 1.2", 137, "killed"],
	["ValueError: bad rank", 1, "unknown"],
	["", 1, "unknown"],
] as const)("%s", (log, exitCode, cause) => {
	expect(runFailure(log, exitCode).cause).toBe(cause);
});

test("uses the last error, not an earlier one the run recovered from", () => {
	const failure = runFailure(
		"FileNotFoundError: cache.json, building it\nstep 1\nValueError: bad rank\n",
		1,
	);
	expect(failure).toEqual({ cause: "unknown", line: "ValueError: bad rank" });
});
