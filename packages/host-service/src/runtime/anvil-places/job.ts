import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { promisify } from "node:util";
import type { RunConfiguration, RunProvenance, RunSpec } from "@anvil/core";
import { pinnedRevisions } from "../anvil-runs/reproducibility";
import type { RemoteJob } from "./remote-run";

const execute = promisify(execFile);
const PACK_TIMEOUT_MS = 10 * 60_000;

async function tar(args: string[]) {
	await execute("tar", args, {
		timeout: PACK_TIMEOUT_MS,
		env: { ...process.env, COPYFILE_DISABLE: "1" },
	});
}

/** Git does not have the data that it ignores, so add the data of the run. */
function dataPaths(spec: RunSpec, cwd: string) {
	return (spec.data ?? []).flatMap((path) => {
		const inside = relative(cwd, resolve(cwd, path));
		const outside = !inside || inside === ".." || inside.startsWith(`..${"/"}`);
		return outside || isAbsolute(inside) || !existsSync(resolve(cwd, inside))
			? []
			: [`./${inside}`];
	});
}

/** The machine has its own Python. A path of this computer means nothing there. */
function remoteCommand(
	command: string,
	interpreter: string,
	localPython: string | null,
) {
	const isPython = /^python(\d+(\.\d+)*)?$/.test(basename(command));
	const fromHere =
		!isAbsolute(command) || command === localPython || existsSync(command);
	return isPython && fromHere ? interpreter : command;
}

export interface JobInput {
	runId: string;
	spec: RunSpec;
	configuration: RunConfiguration | null;
	provenance: RunProvenance | null;
	parentRunId?: string | null;
	cwd: string;
	outputRoot: string;
	interpreter: string;
	localPython: string | null;
	maxSeconds: number;
	setup: string[][];
}

/** What to copy to a machine and what to start there. */
export async function buildJob(
	input: JobInput,
	folder: string,
): Promise<RemoteJob> {
	const { runId, spec, provenance, cwd, outputRoot } = input;
	const staging = join(outputRoot, runId, "remote");
	await mkdir(staging, { recursive: true, mode: 0o700 });
	const code = join(staging, "code.tar");
	if (provenance?.exact) {
		await tar(["-cf", code, "-C", join(outputRoot, runId, "source"), "."]);
	} else {
		if (!provenance?.snapshot)
			throw new Error("Anvil has no saved code for this run.");
		await execute(
			"git",
			["archive", "--format=tar", `--output=${code}`, provenance.snapshot],
			{ cwd, timeout: PACK_TIMEOUT_MS },
		);
	}
	const data = dataPaths(spec, cwd);
	if (data.length > 0)
		await tar(["-rf", code, "-h", "--exclude", ".env", "-C", cwd, ...data]);
	const uploads: RemoteJob["uploads"] = [{ folder: "code", file: code }];
	if (spec.resume) {
		const resume = join(staging, "resume.tar");
		await tar([
			"-cf",
			resume,
			"-C",
			join(outputRoot, spec.resume.runId, "checkpoints"),
			`./${spec.resume.checkpoint}`,
		]);
		uploads.push({ folder: "resume", file: resume });
	}

	const gpus = spec.gpuIds.length
		? spec.gpuIds
		: Array.from({ length: spec.gpuCount ?? 0 }, (_, index) => index);
	const projectDir = `${folder}/code`;
	const command = remoteCommand(
		spec.command,
		input.interpreter,
		input.localPython,
	);
	return {
		command: [
			command,
			...spec.args.map((argument) =>
				argument.replaceAll(`${cwd}/`, `${projectDir}/`),
			),
		],
		env: {
			PYTHONUNBUFFERED: "1",
			...(spec.seed !== undefined && {
				ANVIL_SEED: String(spec.seed),
				PYTHONHASHSEED: String(spec.seed),
			}),
			// An empty value hides every GPU, so set it only for a choice.
			...(gpus.length > 0 && { CUDA_VISIBLE_DEVICES: gpus.join(",") }),
			ANVIL_PROJECT_DIR: projectDir,
			...pinnedRevisions(outputRoot, spec.resume?.runId ?? input.parentRunId),
			ANVIL_RUN_DIR: `${folder}/out`,
			ANVIL_RESUME_FROM: spec.resume
				? `${folder}/resume/${spec.resume.checkpoint}`
				: "",
			ANVIL_MODEL: input.configuration?.model ?? "",
			ANVIL_DATASET: input.configuration?.dataset ?? "",
		},
		setup: input.setup,
		maxSeconds: input.maxSeconds,
		uploads,
	};
}
