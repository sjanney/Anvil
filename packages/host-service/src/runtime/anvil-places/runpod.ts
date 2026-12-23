import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import type { ProviderGpu, ProviderStatus } from "@anvil/core";
import { eq } from "drizzle-orm";
import { anvilTrainingRuns, type HostDb } from "../../db";
import { TrainingError } from "../anvil-runs/training-error";
import type { CloudProvider, Rental } from "./provider";
import type { RemoteMachine } from "./remote-run";
import { type Pod, RunpodApi, RunpodError } from "./runpod-api";
import { SECRET_PATTERN, type SecretStore } from "./secrets";
import {
	type Shell,
	type SshSettings,
	sshShell,
	UnreachableError,
} from "./shell";
import type { AnvilSpending } from "./spending";

const SECRET = "runpod";
const POD_NAME = /^anvil-run-([A-Za-z0-9-]+)$/;
const podName = (runId: string) => `anvil-run-${runId}`;
/** Runpod's PyTorch image. It has Python, PyTorch, CUDA and an SSH server. */
const IMAGE = "runpod/pytorch:1.0.3-cu1281-torch291-ubuntu2404";
const MIN_CUDA = "12.8";
const CONTAINER_DISK_GB = 50;
const BILL_AFTER_MS = 2 * 3_600_000;
const BILL_UNTIL_MS = 30 * 24 * 3_600_000;

/**
 * The main process of the pod. When it exits, Runpod deletes the pod, so the
 * machine goes away on time even when this computer is off.
 */
const startScript = `
set -e
mkdir -p /root/.ssh /run/sshd /etc/ssh
printf '%s\\n' "$ANVIL_PUBLIC_KEY" > /root/.ssh/authorized_keys
chmod 700 /root/.ssh
chmod 600 /root/.ssh/authorized_keys
(umask 077; printf '%s' "$ANVIL_HOST_KEY" | base64 -d > /etc/ssh/anvil_host_key)
export -p | grep -E '^export (PATH|LD_LIBRARY_PATH|CUDA|NVIDIA|PYTHON|HF_)' > /etc/anvil_env || true
/usr/sbin/sshd -h /etc/ssh/anvil_host_key -o PasswordAuthentication=no
exec sleep "$ANVIL_LIFETIME_SECONDS"
`.trim();

export interface RunpodSettings {
	baseUrl?: string;
	requestTimeoutMs?: number;
	bootTimeoutMs?: number;
	pollMs?: number;
}

interface RentalState {
	/** When Anvil asked for the pod. After this it never asks again. */
	requestedAt?: number;
	ready?: boolean;
}

function delay(ms: number, signal?: AbortSignal) {
	return new Promise<void>((resolve, reject) => {
		const abort = () => {
			clearTimeout(timer);
			reject(new UnreachableError("Stopped"));
		};
		const timer = setTimeout(() => {
			signal?.removeEventListener("abort", abort);
			resolve();
		}, ms);
		timer.unref();
		if (signal?.aborted) abort();
		else signal?.addEventListener("abort", abort, { once: true });
	});
}

/** A failure that a later try can fix must not end a run. */
async function reach<T>(request: Promise<T>): Promise<T> {
	try {
		return await request;
	} catch (error) {
		if (
			error instanceof RunpodError &&
			(error.ambiguous || error.status === 429)
		)
			throw new UnreachableError(error.message);
		throw error;
	}
}

async function makeKey(path: string) {
	await rm(path, { force: true });
	await rm(`${path}.pub`, { force: true });
	await promisify(execFile)("ssh-keygen", [
		...["-q", "-t", "ed25519", "-N", "", "-C", "anvil"],
		"-f",
		path,
	]);
}

/** Keys for one pod: one to log in, and one that the pod proves itself with. */
async function rentalKeys(folder: string) {
	const login = join(folder, "login_key");
	const host = join(folder, "host_key");
	const read = () => ({
		login,
		publicKey: readFileSync(`${login}.pub`, "utf8").trim(),
		hostKey: readFileSync(host).toString("base64"),
		hostPublicKey: readFileSync(`${host}.pub`, "utf8")
			.split(" ")
			.slice(0, 2)
			.join(" "),
	});
	try {
		return read();
	} catch {
		await makeKey(login);
		await makeKey(host);
		return read();
	}
}

function sshAddress(pod: Pod) {
	const port = pod.runtime?.ports?.find((entry) => entry.private === 22);
	const address =
		pod.ssh?.direct ??
		(port?.ip && port.public ? { host: port.ip, port: port.public } : null);
	// The address goes into an ssh command and a known_hosts line.
	return address && /^[A-Za-z0-9][A-Za-z0-9.:-]*$/.test(address.host)
		? address
		: null;
}

export class Runpod implements CloudProvider {
	constructor(
		private readonly db: HostDb,
		private readonly spending: AnvilSpending,
		private readonly secrets: SecretStore,
		private readonly ssh: SshSettings = {},
		private readonly settings: RunpodSettings = {},
	) {}

	private async client(key: string) {
		return new RunpodApi(
			key,
			this.settings.baseUrl,
			this.settings.requestTimeoutMs,
		);
	}

	private async api() {
		let key: string | null;
		try {
			key = await this.secrets.get(SECRET);
		} catch (error) {
			throw new UnreachableError((error as Error).message, true);
		}
		if (!key) throw new UnreachableError("Runpod is not connected.", true);
		return this.client(key);
	}

	async status(): Promise<ProviderStatus> {
		const status = { provider: "runpod" as const, supported: true };
		try {
			const connected = (await this.secrets.get(SECRET)) !== null;
			return { ...status, connected, problem: null };
		} catch (error) {
			return {
				...status,
				connected: false,
				problem: (error as Error).message,
			};
		}
	}

	/** Saves the key only after Runpod accepts it. */
	async connect(apiKey: string): Promise<ProviderStatus> {
		if (!SECRET_PATTERN.test(apiKey))
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"This is not a Runpod API key.",
			);
		try {
			const api = await this.client(apiKey);
			await api.listPods();
			await api.gpus();
			await this.secrets.set(SECRET, apiKey);
		} catch (error) {
			throw new TrainingError("PRECONDITION_FAILED", (error as Error).message);
		}
		return this.status();
	}

	/** The key stays while Anvil needs it to turn a machine off. */
	async disconnect(): Promise<ProviderStatus> {
		const waiting = this.db
			.select({ place: anvilTrainingRuns.place })
			.from(anvilTrainingRuns)
			.where(eq(anvilTrainingRuns.status, "queued"))
			.all()
			.some(({ place }) => place?.kind === "provider");
		if (waiting || this.spending.openCharges().length > 0)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"A paid run is active. Cancel it, and wait until its machine is off.",
			);
		await this.secrets.delete(SECRET);
		return this.status();
	}

	private async catalog() {
		try {
			return (await (await this.api()).gpus()).filter(
				(gpu) =>
					gpu.secure && gpu.manufacturer === "NVIDIA" && gpu.price.secure > 0,
			);
		} catch (error) {
			throw new TrainingError("PRECONDITION_FAILED", (error as Error).message);
		}
	}

	async gpus(): Promise<ProviderGpu[]> {
		return (await this.catalog()).map((gpu) => ({
			gpuType: gpu.id,
			name: gpu.name,
			memoryGiB: gpu.memory,
			usdPerHour: gpu.price.secure,
			available: gpu.availability !== "NONE",
		}));
	}

	async usdPerHour(gpuType: string, gpuCount: number) {
		const gpu = (await this.catalog()).find(({ id }) => id === gpuType);
		if (!gpu)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				`Runpod does not rent a GPU named ${gpuType}.`,
			);
		return gpu.price.secure * gpuCount;
	}

	private async findPod(api: RunpodApi, runId: string) {
		return (await api.listPods()).find(
			(pod) => pod.name === podName(runId) && pod.status !== "TERMINATED",
		);
	}

	machine(rental: Rental): RemoteMachine {
		const folder = join(rental.outputDir, "remote");
		const statePath = join(folder, "rental.json");
		let podId = rental.remoteId;
		const read = (): RentalState => {
			try {
				return JSON.parse(readFileSync(statePath, "utf8")) as RentalState;
			} catch {
				return {};
			}
		};
		const write = (state: RentalState) => {
			mkdirSync(folder, { recursive: true, mode: 0o700 });
			writeFileSync(statePath, JSON.stringify(state), { mode: 0o600 });
		};
		const rented = (pod: Pod) => {
			podId = pod.id;
			rental.onRented(pod.id);
		};
		const pollMs = this.settings.pollMs ?? 5000;

		/** Looks a few times, because a new pod can take a moment to be listed. */
		const look = async (api: RunpodApi, signal?: AbortSignal) => {
			for (let attempt = 0; attempt < 3; attempt += 1) {
				const pod = await this.findPod(api, rental.runId).catch(() => null);
				if (pod) return pod;
				await delay(pollMs, signal);
			}
			return null;
		};

		const request = async (
			api: RunpodApi,
			keys: Awaited<ReturnType<typeof rentalKeys>>,
			signal: AbortSignal,
		): Promise<Pod> => {
			write({ requestedAt: Date.now() });
			const lifetimeMs = rental.maxMinutes * 60_000;
			try {
				return await api.createPod(
					{
						name: podName(rental.runId),
						image: IMAGE,
						cloud: "SECURE",
						gpu: {
							id: rental.gpuType,
							count: rental.gpuCount,
							minCudaVersion: MIN_CUDA,
						},
						disk: CONTAINER_DISK_GB,
						ports: ["22/tcp"],
						// Runpod's docs say direct SSH needs it, also with our own sshd.
						startSsh: true,
						entrypoint: ["/bin/sh", "-c"],
						cmd: [startScript],
						env: {
							ANVIL_PUBLIC_KEY: keys.publicKey,
							ANVIL_HOST_KEY: keys.hostKey,
							ANVIL_LIFETIME_SECONDS: String(rental.maxMinutes * 60),
						},
						restarts: { policy: "NEVER", terminateOnExit: true },
						// A second stop, in case the first one fails.
						stopAt: new Date(Date.now() + lifetimeMs + 60_000).toISOString(),
					},
					podName(rental.runId),
				);
			} catch (error) {
				if (!(error instanceof RunpodError && error.ambiguous)) {
					write({});
					throw error;
				}
				const found = await look(api, signal);
				if (found) return found;
				throw new Error(
					"Runpod did not answer when Anvil asked for a machine. Anvil looks for it again and terminates it.",
				);
			}
		};

		const open = async (
			signal: AbortSignal,
		): Promise<{ shell: Shell; python: string }> => {
			const api = await this.api();
			mkdirSync(folder, { recursive: true, mode: 0o700 });
			const keys = await rentalKeys(folder);
			const state = read();
			const existing = podId
				? await reach(api.getPod(podId))
				: await reach(this.findPod(api, rental.runId));
			// Anvil asks for one pod only, ever.
			if (!existing && (podId || state.requestedAt))
				throw new Error("The rented machine no longer exists.");
			let pod: Pod = existing ?? (await request(api, keys, signal));
			if (pod.id !== podId) rented(pod);
			if ((pod.cost ?? 0) > rental.usdPerHour * 1.001)
				throw new Error(
					`Runpod charges $${pod.cost} per hour for this machine, more than the $${rental.usdPerHour} that was accepted.`,
				);

			const deadline =
				(read().requestedAt ?? Date.now()) +
				(this.settings.bootTimeoutMs ?? 10 * 60_000);
			const knownHosts = join(folder, "known_hosts");
			for (;;) {
				const address = pod.status === "RUNNING" ? sshAddress(pod) : null;
				let problem = "The machine did not get an SSH address.";
				if (address) {
					const name =
						address.port === 22
							? address.host
							: `[${address.host}]:${address.port}`;
					writeFileSync(knownHosts, `${name} ${keys.hostPublicKey}\n`, {
						mode: 0o600,
					});
					const shell = sshShell(`root@${address.host}`, {
						...this.ssh,
						options: [
							`Port=${address.port}`,
							`IdentityFile="${keys.login}"`,
							"IdentitiesOnly=yes",
							`UserKnownHostsFile="${knownHosts}"`,
							"GlobalKnownHostsFile=/dev/null",
							"HostKeyAlgorithms=ssh-ed25519",
						].flatMap((option) => ["-o", option]),
						prelude: "[ ! -f /etc/anvil_env ] || . /etc/anvil_env; ",
					});
					try {
						await shell.run("true", { signal });
						write({ ...read(), ready: true });
						return { shell, python: "python3" };
					} catch (error) {
						problem = (error as Error).message;
					}
				}
				if (read().ready) throw new UnreachableError(problem);
				if (["EXITED", "ERROR", "TERMINATED"].includes(pod.status))
					throw new Error("The rented machine stopped while it started.");
				if (Date.now() >= deadline)
					throw new Error(
						`The rented machine was not ready in time. ${problem}`,
					);
				await delay(pollMs, signal);
				const next: Pod | null = await reach(api.getPod(pod.id));
				if (!next) throw new Error("The rented machine no longer exists.");
				pod = next;
			}
		};

		return {
			rented: true,
			open,
			gone: async () => {
				if (!podId) return null;
				const pod = await (await this.api()).getPod(podId);
				return !pod || pod.status === "TERMINATED" || pod.status === "EXITED"
					? "The rented machine stopped before Anvil could copy the results. It can have reached its time limit."
					: null;
			},
			release: async () => {
				const { requestedAt } = read();
				if (!podId && !requestedAt) return;
				const api = await this.api();
				if (!podId) {
					const found = await look(api);
					if (!found)
						throw new Error(
							"Runpod can still make the machine of this run. Anvil looks again and terminates it.",
						);
					rented(found);
				}
				for (let attempt = 1; ; attempt += 1) {
					try {
						await api.terminatePod(podId as string);
						break;
					} catch (error) {
						if (attempt >= 4)
							throw new Error(
								`Anvil could not terminate the pod ${podId}: ${(error as Error).message} It tries again, and the pod also stops by itself.`,
							);
						await delay(pollMs * attempt);
					}
				}
				for (const file of ["login_key", "host_key"])
					await rm(join(folder, file), { force: true });
			},
		};
	}

	/**
	 * Terminates pods of runs that ended, closes their charges and reads bills.
	 * It touches only pods of runs that are in this database.
	 */
	async reconcile() {
		const api = await this.api();
		const listed = await api.listPods();
		const active = new Set(
			this.db
				.select({
					id: anvilTrainingRuns.id,
					status: anvilTrainingRuns.status,
				})
				.from(anvilTrainingRuns)
				.all()
				.filter(({ status }) =>
					["queued", "running", "canceling"].includes(status),
				)
				.map(({ id }) => id),
		);
		const left = new Set<string>();
		for (const pod of listed) {
			const runId = POD_NAME.exec(pod.name)?.[1];
			if (!runId || pod.status === "TERMINATED") continue;
			const known =
				this.spending.find(runId) ??
				this.db
					.select({ id: anvilTrainingRuns.id })
					.from(anvilTrainingRuns)
					.where(eq(anvilTrainingRuns.id, runId))
					.get();
			if (!known || active.has(runId)) continue;
			try {
				await api.terminatePod(pod.id);
			} catch {
				left.add(runId);
			}
		}
		for (const charge of this.spending.openCharges()) {
			if (active.has(charge.runId) || left.has(charge.runId)) continue;
			// A pod that Runpod was asked for can appear a little later.
			if (!charge.remoteId && Date.now() - charge.startedAt < 120_000) continue;
			this.spending.close(charge.runId);
		}
		const now = Date.now();
		for (const charge of this.spending.unbilled(
			now - BILL_UNTIL_MS,
			now - BILL_AFTER_MS,
		)) {
			const usd = await api
				.billedUsd(charge.remoteId as string, charge.startedAt)
				.catch(() => 0);
			if (usd > 0) this.spending.bill(charge.runId, usd);
		}
	}
}
