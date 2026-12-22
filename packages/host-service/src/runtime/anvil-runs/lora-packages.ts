import { execFile } from "node:child_process";
import { arch, platform } from "node:os";
import { promisify } from "node:util";
import { TrainingError } from "./training-error";

const MLX_PACKAGES = ["mlx_lm", "datasets"];
const PEFT_PACKAGES = ["torch", "transformers", "peft", "datasets"];

const listMissing = `
import importlib.util, json, sys
print(json.dumps([name for name in sys.argv[1:] if importlib.util.find_spec(name) is None]))
`.trim();

/** Says what to install before the run starts, not after it fails. */
export async function assertLoraPackages(interpreter = "python3") {
	const missing = await promisify(execFile)(
		interpreter,
		["-c", listMissing, ...MLX_PACKAGES, ...PEFT_PACKAGES],
		{ timeout: 15_000 },
	).then(
		({ stdout }) => JSON.parse(stdout) as string[],
		() => {
			throw new TrainingError(
				"PRECONDITION_FAILED",
				`${interpreter} is not a working Python 3. Choose another Python in Compute.`,
			);
		},
	);
	const lacks = (packages: string[]) =>
		packages.filter((name) => missing.includes(name));
	const isApple = platform() === "darwin" && arch() === "arm64";
	if (isApple && lacks(MLX_PACKAGES).length === 0) return;
	if (lacks(PEFT_PACKAGES).length === 0) return;
	const needed = lacks(isApple ? MLX_PACKAGES : PEFT_PACKAGES)
		.map((name) => name.replace("_", "-"))
		.join(" ");
	throw new TrainingError(
		"PRECONDITION_FAILED",
		`LoRA training needs more Python packages. Run this command, then start the run again: ${interpreter} -m pip install ${needed}`,
	);
}
