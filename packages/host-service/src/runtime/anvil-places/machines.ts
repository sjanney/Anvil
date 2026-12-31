import { randomUUID } from "node:crypto";
import {
	type Machine,
	type MachineCheck,
	type MachineInput,
	type RunSpec,
	unfinishedRunStatuses,
	wantsGpu,
} from "@anvil/core";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { anvilMachines, anvilTrainingRuns, type HostDb } from "../../db";
import { NVIDIA_FIELDS, parseNvidiaSmi } from "../anvil-runs/gpu-readings";
import { assertLoraPackages } from "../anvil-runs/lora-packages";
import { TrainingError } from "../anvil-runs/training-error";
import type { RemoteMachine } from "./remote-run";
import {
	quote,
	type Shell,
	type SshSettings,
	sshShell,
	UnreachableError,
} from "./shell";

const checkScript = `
import json, os, platform, shutil, subprocess, sys
try:
    smi = subprocess.check_output(["nvidia-smi", "--query-gpu=${NVIDIA_FIELDS}", "--format=csv,noheader,nounits"], stderr=subprocess.DEVNULL, timeout=20).decode()
except Exception:
    smi = ""
try:
    memory = os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES")
except (ValueError, OSError):
    memory = None
print(json.dumps({"system": platform.system(), "machine": platform.machine(), "version": list(sys.version_info[:3]), "smi": smi, "memory": memory, "disk": shutil.disk_usage(os.path.expanduser("~")).free}))
`.trim();

interface Facts {
	system: string;
	machine: string;
	version: number[];
	smi: string;
	memory: number | null;
	disk: number | null;
}

export async function inspectMachine(
	shell: Shell,
	interpreter: string,
): Promise<MachineCheck> {
	const check: MachineCheck = {
		checkedAt: Date.now(),
		reachable: false,
		problem: null,
		platform: null,
		python: null,
		gpus: [],
		memoryBytes: null,
		freeDiskBytes: null,
	};
	try {
		const result = await shell.run(
			`exec ${quote(interpreter)} -c ${quote(checkScript)}`,
			{ idleMs: 45_000, maxBytes: 256 * 1024 },
		);
		check.reachable = true;
		if (result.code !== 0)
			return {
				...check,
				problem: `${interpreter} is not a working Python 3 on this machine.`,
			};
		const facts = JSON.parse(result.stdout.toString("utf8")) as Facts;
		const [major = 0, minor = 0] = facts.version;
		check.platform = `${facts.system} ${facts.machine}`;
		check.python = `Python ${facts.version.join(".")}`;
		check.gpus = parseNvidiaSmi(facts.smi).map(({ id, ...gpu }) => ({
			index: id,
			...gpu,
			temperatureC: gpu.temperatureC ?? null,
			powerW: gpu.powerW ?? null,
			powerLimitW: gpu.powerLimitW ?? null,
		}));
		check.memoryBytes = facts.memory;
		check.freeDiskBytes = facts.disk;
		if (major !== 3 || minor < 8)
			check.problem = "Anvil needs Python 3.8 or later on this machine.";
		else if (!["Linux", "Darwin"].includes(facts.system))
			check.problem = "Anvil can train only on Linux or macOS.";
		return check;
	} catch (error) {
		return {
			...check,
			problem:
				error instanceof UnreachableError
					? error.message
					: "Anvil could not read this machine.",
		};
	}
}

export class AnvilMachines {
	constructor(
		private readonly db: HostDb,
		private readonly ssh: SshSettings = {},
	) {}

	list(): Machine[] {
		return this.db
			.select()
			.from(anvilMachines)
			.orderBy(asc(anvilMachines.createdAt))
			.all();
	}

	require(id: string): Machine {
		const machine = this.db
			.select()
			.from(anvilMachines)
			.where(eq(anvilMachines.id, id))
			.get();
		if (!machine)
			throw new TrainingError("NOT_FOUND", "This machine was removed.");
		return machine;
	}

	shell(target: string) {
		return sshShell(target, this.ssh);
	}

	check({ target, interpreter }: Omit<MachineInput, "name">) {
		return inspectMachine(this.shell(target), interpreter);
	}

	async add(input: MachineInput): Promise<Machine> {
		const taken = () =>
			this.list().some(({ target }) => target === input.target);
		const refuse = () =>
			new TrainingError("CONFLICT", `${input.target} is already in the list.`);
		if (taken()) throw refuse();
		const lastCheck = await this.check(input);
		if (taken()) throw refuse();
		return this.db
			.insert(anvilMachines)
			.values({ ...input, id: randomUUID(), createdAt: Date.now(), lastCheck })
			.returning()
			.get();
	}

	async refresh(id: string): Promise<Machine> {
		const lastCheck = await this.check(this.require(id));
		this.db
			.update(anvilMachines)
			.set({ lastCheck })
			.where(eq(anvilMachines.id, id))
			.run();
		return this.require(id);
	}

	remove(id: string) {
		const used = this.db
			.select({ id: anvilTrainingRuns.id })
			.from(anvilTrainingRuns)
			.where(
				and(
					inArray(anvilTrainingRuns.status, unfinishedRunStatuses),
					sql`json_extract(${anvilTrainingRuns.place}, '$.machineId') = ${id}`,
				),
			)
			.get();
		if (used)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"A run trains or waits on this machine. Cancel it first.",
			);
		this.db.delete(anvilMachines).where(eq(anvilMachines.id, id)).run();
	}

	/** Refuses a run that the machine cannot do, before it is queued. */
	async assertCanRun(id: string, spec: RunSpec, needsPackages: boolean) {
		let machine = this.require(id);
		let check = machine.lastCheck;
		if (!check?.reachable || check.problem) {
			machine = await this.refresh(id);
			check = machine.lastCheck;
		}
		if (!check?.reachable || check.problem)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				check?.problem ?? "Anvil cannot reach this machine.",
			);
		const indexes = check.gpus.map(({ index }) => index);
		if (
			wantsGpu(spec) &&
			(spec.gpuIds.some((gpu) => !indexes.includes(gpu)) ||
				(spec.gpuCount ?? 0) > indexes.length)
		)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				`${machine.name} has ${indexes.length} NVIDIA GPU(s), which is not enough for this run.`,
			);
		if (needsPackages) await this.assertPackages(machine);
	}

	private async assertPackages({ target, interpreter, lastCheck }: Machine) {
		await assertLoraPackages(interpreter, {
			isApple: lastCheck?.platform === "Darwin arm64",
			run: async (script, names) => {
				const result = await this.shell(target).run(
					`exec ${[interpreter, "-c", script, ...names].map(quote).join(" ")}`,
				);
				if (result.code !== 0) throw new Error(result.stderr);
				return result.stdout.toString("utf8");
			},
		});
	}

	/** Removes the copy of a deleted run. It can fail: the machine may be off. */
	async deleteRunFolder(id: string, runId: string) {
		if (!/^[A-Za-z0-9-]+$/.test(runId)) return;
		await Promise.resolve()
			.then(() =>
				this.shell(this.require(id).target).run(
					`rm -rf "$HOME/.anvil/remote-runs/${runId}"`,
				),
			)
			.catch(() => {});
	}

	/** A saved machine as a place for one run. */
	remote(id: string): RemoteMachine {
		const { target, interpreter } = this.require(id);
		const shell = this.shell(target);
		return {
			rented: false,
			open: async () => ({ shell, python: interpreter }),
			gone: async () => null,
			release: async () => null,
		};
	}
}
