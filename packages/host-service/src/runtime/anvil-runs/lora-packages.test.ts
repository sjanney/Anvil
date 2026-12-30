import { expect, test } from "bun:test";
import { assertLoraPackages, pipInstallArgs } from "./lora-packages";

const missingOn = (python: string) => ({
	isApple: false,
	run: async () => JSON.stringify({ python, missing: ["mlx_lm", "peft"] }),
});

test("the install command names the Python that Anvil uses", async () => {
	expect(
		assertLoraPackages("python3", missingOn("/opt/homebrew/bin/python3.12")),
	).rejects.toThrow(": /opt/homebrew/bin/python3.12 -m pip install peft");
	expect(
		assertLoraPackages("python3", missingOn("/Users/a/my env/bin/python")),
	).rejects.toThrow(": '/Users/a/my env/bin/python' -m pip install peft");
});

test("the real Python reports its own path", async () => {
	const error = await assertLoraPackages("python3").catch((cause) => cause);
	// Passes where the packages are installed.
	if (error) expect(error.message).toMatch(/run: .?\/.+ -m pip install /);
});

test("a Linux computer without an NVIDIA GPU gets the CPU build of torch", async () => {
	const linux = { platform: "linux", arch: "x64" };
	expect(await pipInstallArgs(async () => false, linux)).toEqual([
		"--extra-index-url",
		"https://download.pytorch.org/whl/cpu",
		"torch",
		"transformers",
		"peft",
		"datasets",
	]);
	expect(await pipInstallArgs(async () => true, linux)).toEqual([
		"torch",
		"transformers",
		"peft",
		"datasets",
	]);
	expect(
		await pipInstallArgs(async () => false, {
			platform: "darwin",
			arch: "arm64",
		}),
	).toEqual(["mlx-lm", "datasets", "torch", "transformers"]);
});
