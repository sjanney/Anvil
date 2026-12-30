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

/** What this computer needs for training, tests of a model and evals. */
export function packagesToInstall(
	isApple = platform() === "darwin" && arch() === "arm64",
) {
	return isApple
		? ["mlx-lm", "datasets", "torch", "transformers"]
		: ["torch", "transformers", "peft", "datasets"];
}

// PyPI's torch for Linux x64 brings about 4 GB of CUDA that a computer without
// an NVIDIA GPU cannot use. pip prefers the "+cpu" build of the same version.
const CPU_TORCH_INDEX = "https://download.pytorch.org/whl/cpu";

/** The arguments of `pip install` for this computer. */
export async function pipInstallArgs(
	hasNvidiaGpu: () => Promise<boolean>,
	system = { platform: platform() as string, arch: arch() as string },
) {
	const packages = packagesToInstall(
		system.platform === "darwin" && system.arch === "arm64",
	);
	const isCpuOnly =
		system.platform === "linux" &&
		system.arch === "x64" &&
		!(await hasNvidiaGpu());
	return isCpuOnly
		? ["--extra-index-url", CPU_TORCH_INDEX, ...packages]
		: packages;
}

/** Null when the interpreter is not a working Python 3. */
export async function missingLoraPackages(
	interpreter: string,
	host: PythonHost = thisComputer(interpreter),
) {
	const found = await host
		.run(listMissing, [...MLX_PACKAGES, ...PEFT_PACKAGES])
		.then((output) => pythonState.parse(JSON.parse(output)))
		.catch(() => null);
	if (!found) return null;
	const { python, missing } = found;
	const lacks = (packages: string[]) =>
		packages.filter((name) => missing.includes(name));
	const { isApple } = host;
	const isEnough =
		(isApple && lacks(MLX_PACKAGES).length === 0) ||
		lacks(PEFT_PACKAGES).length === 0;
	return {
		python,
		needed: isEnough
			? []
			: lacks(isApple ? MLX_PACKAGES : PEFT_PACKAGES).map((name) =>
					name.replace("_", "-"),
				),
	};
}

/** Says what to install before the run starts, not after it fails. */
export async function assertLoraPackages(
	interpreter = "python3",
	/** Absent for this computer, which Anvil can set up itself. */
	host?: PythonHost,
) {
	const found = await missingLoraPackages(interpreter, host);
	if (!found)
		throw new TrainingError(
			"PRECONDITION_FAILED",
			`${interpreter} is not a working Python 3. Choose another Python in Compute.`,
		);
	const { python, needed } = found;
	if (needed.length === 0) return;
	// The full path, because `python3` in a terminal can be another Python.
	const command = /^[\w@%+=:,./-]+$/.test(python)
		? python
		: `'${python.replaceAll("'", "'\\''")}'`;
	const install = `${command} -m pip install ${needed.join(" ")}`;
	throw new TrainingError(
		"PRECONDITION_FAILED",
		host
			? `LoRA training needs more Python packages. Run this command, then start the run again: ${install}`
			: `LoRA training needs more Python packages. Choose "Set up training" in Compute → Limits, or run "anvil run setup". To use your own Python, run: ${install}`,
	);
}
