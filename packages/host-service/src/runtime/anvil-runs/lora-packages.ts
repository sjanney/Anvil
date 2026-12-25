import { execFile } from "node:child_process";
import { arch, platform } from "node:os";
import { promisify } from "node:util";
import { z } from "zod";
import { TrainingError } from "./training-error";

const MLX_PACKAGES = ["mlx_lm", "datasets"];
const PEFT_PACKAGES = ["torch", "transformers", "peft", "datasets"];

const pythonState = z.object({
	python: z.string(),
	missing: z.array(z.string()),
});

const listMissing = `
import importlib.util, json, sys
print(json.dumps({
    "python": sys.executable,
    "missing": [name for name in sys.argv[1:] if importlib.util.find_spec(name) is None],
}))
`.trim();

/** Where the training packages must be. */
export interface PythonHost {
	isApple: boolean;
	/** The output of `python -c script ...names`. */
	run(script: string, names: string[]): Promise<string>;
}

function thisComputer(interpreter: string): PythonHost {
	return {
		isApple: platform() === "darwin" && arch() === "arm64",
		run: (script, names) =>
			promisify(execFile)(interpreter, ["-c", script, ...names], {
				timeout: 15_000,
			}).then(({ stdout }) => stdout),
	};
}

/** Says what to install before the run starts, not after it fails. */
export async function assertLoraPackages(
	interpreter = "python3",
	host: PythonHost = thisComputer(interpreter),
) {
	const { python, missing } = await host
		.run(listMissing, [...MLX_PACKAGES, ...PEFT_PACKAGES])
		.then(
			(output) => pythonState.parse(JSON.parse(output)),
			() => {
				throw new TrainingError(
					"PRECONDITION_FAILED",
					`${interpreter} is not a working Python 3. Choose another Python in Compute.`,
				);
			},
		);
	const lacks = (packages: string[]) =>
		packages.filter((name) => missing.includes(name));
	const { isApple } = host;
	if (isApple && lacks(MLX_PACKAGES).length === 0) return;
	if (lacks(PEFT_PACKAGES).length === 0) return;
	const needed = lacks(isApple ? MLX_PACKAGES : PEFT_PACKAGES)
		.map((name) => name.replace("_", "-"))
		.join(" ");
	// The full path, because `python3` in a terminal can be another Python.
	const command = /^[\w@%+=:,./-]+$/.test(python)
		? python
		: `'${python.replaceAll("'", "'\\''")}'`;
	throw new TrainingError(
		"PRECONDITION_FAILED",
		`LoRA training needs more Python packages. Run this command, then start the run again: ${command} -m pip install ${needed}`,
	);
}
