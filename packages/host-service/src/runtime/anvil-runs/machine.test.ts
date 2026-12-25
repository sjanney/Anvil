import { expect, test } from "bun:test";
import { readMachine } from "./machine";

const hardware = {
	processor: () => "Chip",
	cores: () => 8,
	memoryBytes: () => 16 * 1024 ** 3,
};

test("names the system and the driver of an NVIDIA computer", async () => {
	expect(
		await readMachine({
			...hardware,
			platform: "linux",
			readText: async () => 'NAME="Ubuntu"\nPRETTY_NAME="Ubuntu 24.04.1 LTS"\n',
			// Two cards share one driver.
			run: async () => "550.54.15\n550.54.15\n",
		}),
	).toEqual({
		system: "Ubuntu 24.04.1 LTS",
		processor: "Chip",
		cores: 8,
		memoryGiB: 16,
		gpuDriver: "550.54.15",
	});
});

test("a Mac has no driver, and a missing tool does not stop the run", async () => {
	expect(
		await readMachine({
			...hardware,
			platform: "darwin",
			run: async () => "15.2\n",
		}),
	).toMatchObject({ system: "macOS 15.2", gpuDriver: null });

	const missing = await readMachine({
		...hardware,
		platform: "linux",
		readText: () => Promise.reject(new Error("ENOENT")),
		run: () => Promise.reject(new Error("ENOENT")),
	});
	expect(missing.gpuDriver).toBeNull();
	expect(missing.system).not.toBe("");
});
