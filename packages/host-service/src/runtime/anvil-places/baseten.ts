import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ProviderGpu } from "@anvil/core";
import { BasetenApi, type BasetenJob, type JobId } from "./baseten-api";
import { CloudError } from "./cloud-api";
import type { Rental } from "./provider";
import {
	type CloudClient,
	type CloudMachine,
	type CloudSettings,
	delay,
	type MachineAccess,
} from "./rented-cloud";
import {
	quote,
	type Shell,
	type SshSettings,
	sshShell,
	UnreachableError,
} from "./shell";
import { type Dial, SshRelay } from "./ssh-relay";

const PROJECT = "Anvil";
const JOB_NAME = /^anvil-run-([A-Za-z0-9-]+)$/;
const jobName = (runId: string) => `anvil-run-${runId}`;
/** The image of Baseten's own SSH example. It has Python, PyTorch and CUDA. */
const IMAGE = "pytorch/pytorch:2.7.0-cuda12.8-cudnn9-runtime";
/** The GPUs that Baseten's docs list for training. Its price list has more. */
const TRAINING_GPUS = [
	"L4",
	"A10G",
	"A100",
	"H100_40GB",
	"H100",
	"H200",
	"B200",
];
const ENV_FILE = "/tmp/anvil_env";
const RENEW_MS = 60_000;
const KEEP_MODEL_MS = 3 * 60_000;

export interface BasetenSettings extends CloudSettings {
	/** Stands in for TLS to the SSH proxy. */
	dial?: Dial;
	/** Where the job saves its variables for SSH, which does not get them. */
	envFile?: string;
}

/** Copies the newest checkpoint to the folder that Baseten saves. */
const keepScript = String.raw`
import json, os, re, shutil, sys
source, target = sys.argv[1], os.environ.get("BT_CHECKPOINT_DIR")
def files(folder):
    return os.listdir(folder.path)
found = [e for e in os.scandir(source) if e.is_dir(follow_symlinks=False) and not e.name.startswith(".")
         and any(name.endswith(".safetensors") for name in files(e))] if os.path.isdir(source) else []
if not target or not found:
    sys.exit()
newest = max(found, key=lambda e: e.stat().st_mtime)
step = re.search(r"(\d+)$", newest.name)
name = "checkpoint-" + step.group(1) if step else re.sub(r"[^A-Za-z0-9_.-]", "-", newest.name)
shutil.copytree(newest.path, os.path.join(target, name), dirs_exist_ok=True)
adapter = os.path.join(target, name, "adapter_config.json")
if os.path.exists(adapter):
    with open(adapter) as file:
        config = json.load(file)
    # Baseten cannot deploy an adapter without the class of its base model.
    if not config.get("auto_mapping"):
        from transformers import AutoConfig
        base = AutoConfig.from_pretrained(config["base_model_name_or_path"])
        config["auto_mapping"] = {"base_model_class": base.architectures[0]}
        with open(adapter, "w") as file:
            json.dump(config, file, indent=2)
print(name)
`.trim();

function toMachine(job: BasetenJob): CloudMachine {
	const { current_status, error_message, id, training_project_id } = job;
	const state = {
		TRAINING_JOB_PENDING: "queued",
		TRAINING_JOB_CREATED: "starting",
		TRAINING_JOB_DEPLOYING: "starting",
		TRAINING_JOB_RUNNING: "running",
		TRAINING_JOB_COMPLETED: "ended",
		TRAINING_JOB_DEPLOY_FAILED: "ended",
		TRAINING_JOB_FAILED: "ended",
		TRAINING_JOB_STOPPED: "ended",
		TRAINING_JOB_PREEMPTED: "ended",
	}[current_status] as CloudMachine["state"] | undefined;
	return {
		id: `${training_project_id}/${id}`,
		state: state ?? "starting",
		problem: error_message,
	};
}

function toJobId(id: string): JobId {
	const [project = "", job = ""] = id.split("/");
	return { project, job };
}

const sameGpu = (a: string | null, b: string) =>
	a?.replace(/[- ]/g, "_").toUpperCase() === b;

/** Rents a training job for each run and reaches its container with SSH. */
export class BasetenClient implements CloudClient {
	private readonly api: BasetenApi;
	private readonly envFile: string;
	readonly startFile: string;

	constructor(
		key: string,
		private readonly ssh: SshSettings = {},
		private readonly settings: BasetenSettings = {},
	) {
		this.envFile = settings.envFile ?? ENV_FILE;
		this.startFile = this.envFile;
		this.api = new BasetenApi(key, settings.baseUrl, settings.requestTimeoutMs);
	}

	async check() {
		await this.api.prices();
		await this.api.findProject(PROJECT);
		await this.api.quotas();
	}

	/** The cheapest machine with exactly this GPU and this many of them. */
	private async instance(gpuType: string, gpuCount: number) {
		return (
			(await this.api.prices())
				.filter(
					(entry) =>
						sameGpu(entry.gpuType, gpuType) &&
						entry.gpuCount === gpuCount &&
						entry.usdPerHour > 0,
				)
				.sort((a, b) => a.usdPerHour - b.usdPerHour)[0] ?? null
		);
	}

	async gpus(): Promise<ProviderGpu[]> {
		const [prices, quotas] = await Promise.all([
			this.api.prices(),
			this.api.quotas(),
		]);
		return TRAINING_GPUS.flatMap((gpuType) => {
			const offer = prices
				.filter(
					(entry) =>
						sameGpu(entry.gpuType, gpuType) &&
						entry.gpuCount === 1 &&
						entry.usdPerHour > 0,
				)
				.sort((a, b) => a.usdPerHour - b.usdPerHour)[0];
			if (!offer) return [];
			const quota = quotas.find((entry) => sameGpu(entry.gpu_type, gpuType));
			return [
				{
					gpuType,
					name: gpuType.replace("_", " "),
					memoryGiB: Math.round((offer.memoryMiB ?? 0) / 1024),
					usdPerHour: offer.usdPerHour,
					available:
						!quota ||
						(quota.on_demand_quota ?? quota.limit) > quota.usage_count,
				},
			];
		});
	}

	async usdPerHour(gpuType: string, gpuCount: number) {
		return TRAINING_GPUS.includes(gpuType)
			? ((await this.instance(gpuType, gpuCount))?.usdPerHour ?? null)
			: null;
	}

	async list() {
		const project = await this.api.findProject(PROJECT);
		if (!project) return [];
		return (await this.api.jobs(project)).flatMap((job) => {
			const runId = JOB_NAME.exec(job.name ?? "")?.[1];
			const machine = toMachine(job);
			return runId && machine.state !== "ended" ? [{ runId, machine }] : [];
		});
	}

	async get(id: string) {
		const job = await this.api.job(toJobId(id));
		return job && toMachine(job);
	}

	async chargedUsdPerHour(id: string) {
		const job = await this.api.job(toJobId(id));
		if (!job) return null;
		const prices = await this.api.prices();
		return (
			prices.find((entry) => entry.id === job.instance_type.id)?.usdPerHour ??
			null
		);
	}

	async rent(rental: Rental) {
		const seconds = rental.maxMinutes * 60;
		const variables =
			"PATH|LD_LIBRARY_PATH|CUDA|NVIDIA|PYTHON|HF_|BT_CHECKPOINT";
		// The project is not a machine, so no answer here leaves nothing behind.
		const project = await this.api
			.ensureProject(PROJECT)
			.catch((error: Error) => {
				throw new Error(error.message);
			});
		return toMachine(
			await this.api.createJob(project, {
				name: jobName(rental.runId),
				image: { base_image: IMAGE },
				compute: {
					node_count: 1,
					accelerator: {
						accelerator: rental.gpuType,
						count: rental.gpuCount,
					},
				},
				runtime: {
					start_commands: [
						`/bin/sh -c 'export -p | grep -E "^export (${variables})" > ${this.envFile}.tmp; mv ${this.envFile}.tmp ${this.envFile}; exec sleep ${seconds}'`,
					],
					checkpointing_config: { enabled: true },
				},
				// Baseten ends the container when the session expires, so the
				// machine goes away on time even when this computer is off.
				interactive_session: {
					trigger: "on_startup",
					session_provider: "ssh",
					timeout_minutes: rental.maxMinutes,
				},
			}),
		);
	}

	async end(id: string) {
		try {
			await this.api.stopJob(toJobId(id));
		} catch (error) {
			// Baseten can refuse to stop a job that ended by itself.
			const job = await this.get(id);
			if (job && job.state !== "ended") throw error;
		}
	}

	async shell(id: string, { runId, folder, keys }: MachineAccess) {
		const relay = new SshRelay(this.settings.dial);
		const certificate = `${keys.login}-cert.pub`;
		const knownHosts = join(folder, "known_hosts");
		const alias = `anvil-run-${runId}`;
		let expiresAt = 0;
		const sign = async () => {
			if (expiresAt - Date.now() > RENEW_MS) return;
			const access = await this.api.signSsh(toJobId(id), keys.publicKey);
			if (!access.ssh_host_public_key)
				throw new UnreachableError("The machine did not report its host key.");
			writeFileSync(certificate, `${access.ssh_certificate}\n`, {
				mode: 0o600,
			});
			writeFileSync(knownHosts, `${alias} ${access.ssh_host_public_key}\n`, {
				mode: 0o600,
			});
			relay.target = { address: access.proxy_address, token: access.jwt };
			expiresAt = Date.parse(access.ssh_cert_expires_at) || 0;
		};
		await sign();
		const connection = sshShell("baseten@127.0.0.1", {
			...this.ssh,
			options: [
				`Port=${await relay.port()}`,
				`IdentityFile="${keys.login}"`,
				`CertificateFile="${certificate}"`,
				"IdentitiesOnly=yes",
				`HostKeyAlias=${alias}`,
				`UserKnownHostsFile="${knownHosts}"`,
				"GlobalKnownHostsFile=/dev/null",
				"HostKeyAlgorithms=ssh-ed25519",
			].flatMap((option) => ["-o", option]),
			prelude: `[ ! -f ${this.envFile} ] || . ${this.envFile}; `,
		});
		const shell: Shell = {
			run: async (script, options) => {
				try {
					await sign();
				} catch (error) {
					// The training goes on when Baseten's API has a problem.
					if (error instanceof CloudError)
						throw new UnreachableError(error.message);
					throw error;
				}
				return connection.run(script, options);
			},
			close: () => relay.close(),
		};
		// SSH can answer before the start command of the job has run.
		const { code } = await shell.run(`[ -f ${this.envFile} ]`);
		if (code === 0) return shell;
		relay.close();
		return null;
	}

	billedUsd(id: string, since: number) {
		return this.api.billedUsd(toJobId(id).job, since);
	}

	async keepModel(id: string, runId: string, shell: Shell) {
		const kept = await shell.run(
			`exec python3 -c ${quote(keepScript)} "$HOME/.anvil/remote-runs/${runId}/out/checkpoints"`,
			{ idleMs: KEEP_MODEL_MS },
		);
		const name = kept.stdout.toString("utf8").trim().split("\n").at(-1);
		if (kept.code !== 0 || !name) return null;
		const pollMs = this.settings.pollMs ?? 5000;
		for (
			let waited = 0;
			waited < KEEP_MODEL_MS;
			waited += Math.max(pollMs, 1000)
		) {
			const saved = await this.api.checkpoints(toJobId(id)).catch(() => []);
			if (
				saved.some(
					({ checkpoint_name, sync_status }) =>
						checkpoint_name === name && /^complete/i.test(sync_status ?? ""),
				)
			)
				return `Baseten saved the model as ${name}. You can deploy it there.`;
			await delay(pollMs);
		}
		return "Baseten did not confirm that it saved the model, so it may not be there to deploy. The checkpoints are on this computer.";
	}
}
