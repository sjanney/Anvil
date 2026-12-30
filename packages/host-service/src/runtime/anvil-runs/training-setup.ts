import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { discoverGpus } from "./gpu";
import { missingLoraPackages, pipInstallArgs } from "./lora-packages";

const DETAIL_LENGTH = 300;
const PYTHONS = [
	"python3",
	"python3.13",
	"python3.12",
	"python3.11",
	"python3.10",
];
// The training packages have no new versions for older ones.
const isNewEnough = "import sys; sys.exit(sys.version_info < (3, 10))";

type SetupState = "idle" | "running" | "failed" | "canceled" | "done";
type SetupProblem = "offline" | "disk-full" | "python" | "other";

export function setupProblem(output: string): SetupProblem {
	if (/No space left on device|Disk quota exceeded/i.test(output))
		return "disk-full";
	if (
		/total=0,.*connection broken by|NameResolutionError|NewConnectionError|ConnectTimeoutError|ReadTimeoutError|IncompleteRead|Max retries exceeded|Network is unreachable/i.test(
			output,
		)
	)
		return "offline";
	return "other";
}

/** The line of pip or Python that says what went wrong. */
function errorLine(output: string) {
	const lines = output
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean);
	return (
		lines.filter((line) => /^(error|\w*Error):/i.test(line)).at(-1) ??
		lines.at(-1)
	);
}

function isAlive(child: ChildProcess) {
	return child.exitCode === null && child.signalCode === null;
}

/** Makes a Python environment that belongs to Anvil. The user's own Python does not change. */
export class TrainingSetup {
	private state: SetupState = "idle";
	private problem: SetupProblem | null = null;
	private detail: string | null = null;
	private child: ChildProcess | undefined;
	private canceled = false;

	constructor(
		private readonly folder: string,
		private readonly use: (python: string) => Promise<boolean>,
		private readonly pythons = PYTHONS,
		private readonly packages = () =>
			pipInstallArgs(() =>
				discoverGpus().then(
					(gpus) => gpus.length > 0,
					// nvidia-smi is there, so the driver is too.
					() => true,
				),
			),
		private readonly isReady = async (python: string) =>
			(await missingLoraPackages(python))?.needed.length === 0,
	) {}

	/** Also true for a Python that the user chose and that has the packages. */
	async status(python: string) {
		const isReady = this.state !== "running" && (await this.isReady(python));
		return {
			state: this.state,
			problem: this.problem,
			detail: this.detail,
			// It can have started while Python answered.
			isReady: isReady && this.state !== "running",
		};
	}

	/** Ends when the setup ends. The result is in the status. */
	async start() {
		if (this.state === "running") return;
		this.state = "running";
		this.problem = null;
		this.detail = null;
		this.canceled = false;
		try {
			await this.install();
			this.state = "done";
			this.detail = null;
		} catch (error) {
			this.state = this.canceled ? "canceled" : "failed";
			this.problem = this.canceled
				? null
				: error instanceof SetupError
					? error.problem
					: "other";
			this.detail =
				this.problem === "other"
					? (error as Error).message.slice(0, DETAIL_LENGTH)
					: null;
		}
	}

	cancel() {
		if (this.state !== "running") return;
		this.canceled = true;
		this.kill();
	}

	private async install() {
		const python = join(this.folder, "bin", "python");
		// A setup that stopped can leave half a package, which pip takes for a whole one.
		const complete = join(this.folder, "anvil-setup-complete");
		const isWhole =
			existsSync(complete) &&
			(await this.succeeds(python, ["-m", "pip", "--version"]));
		if (!isWhole) {
			const base = await this.findPython();
			await mkdir(this.folder, { recursive: true });
			await this.run(base, ["-m", "venv", "--clear", this.folder]);
		}
		await this.run(python, [
			"-m",
			"pip",
			"install",
			...(await this.packages()),
		]);
		if (!(await this.isReady(python)))
			throw new Error(
				"The packages were installed, but Python cannot find them.",
			);
		if (this.canceled) throw new Error("Canceled");
		await writeFile(complete, "");
		if (!(await this.use(python)))
			throw new Error("The new Python does not start.");
	}

	private async findPython() {
		for (const python of this.pythons)
			if (await this.succeeds(python, ["-c", isNewEnough])) return python;
		throw new SetupError("python");
	}

	private succeeds(command: string, args: string[]) {
		return this.run(command, args, false).then(
			() => true,
			() => {
				if (this.canceled) throw new Error("Canceled");
				return false;
			},
		);
	}

	private run(command: string, args: string[], shown = true) {
		if (this.canceled) throw new Error("Canceled");
		return new Promise<void>((resolve, reject) => {
			const {
				PYTHONHOME: _home,
				PYTHONPATH: _path,
				PIP_TARGET: _target,
				PIP_PREFIX: _prefix,
				...env
			} = process.env;
			const child = spawn(command, args, {
				// Its own group, because pip starts other processes.
				detached: true,
				stdio: ["ignore", "pipe", "pipe"],
				env: {
					...env,
					PIP_DISABLE_PIP_VERSION_CHECK: "1",
					PIP_NO_INPUT: "1",
					PIP_PROGRESS_BAR: "off",
					PIP_USER: "0",
					PYTHONUNBUFFERED: "1",
				},
			});
			this.child = child;
			let output = "";
			const read = (chunk: Buffer) => {
				output = (output + chunk.toString("utf8")).slice(-64_000);
				const line = output.trimEnd().split("\n").at(-1)?.trim();
				if (shown && line) this.detail = line.slice(0, DETAIL_LENGTH);
			};
			child.stdout.on("data", read);
			child.stderr.on("data", read);
			child.once("error", reject);
			child.once("close", (code) => {
				if (code === 0) return resolve();
				reject(
					new SetupError(
						setupProblem(output),
						errorLine(output) ?? `${command} ended with code ${code}.`,
					),
				);
			});
		});
	}

	private kill() {
		const child = this.child;
		if (!child?.pid || !isAlive(child)) return;
		try {
			process.kill(-child.pid, "SIGTERM");
		} catch {
			child.kill();
		}
	}
}

class SetupError extends Error {
	constructor(
		readonly problem: SetupProblem,
		message = "",
	) {
		super(message);
	}
}
