import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { MINUTE_MS, type ProviderGpu } from "@anvil/core";
import type { Rental } from "./provider";
import type {
	CloudClient,
	CloudMachine,
	CloudSettings,
	MachineAccess,
} from "./rented-cloud";
import { type Pod, RunpodApi } from "./runpod-api";
import { type SshSettings, sshShell } from "./shell";

const POD_NAME = /^anvil-run-([A-Za-z0-9-]+)$/;
const podName = (runId: string) => `anvil-run-${runId}`;
/** Runpod's PyTorch image. It has Python, PyTorch, CUDA and an SSH server. */
const IMAGE = "runpod/pytorch:1.0.3-cu1281-torch291-ubuntu2404";
const MIN_CUDA = "12.8";
const CONTAINER_DISK_GB = 50;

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

function toMachine({ id, status }: Pod): CloudMachine {
	return {
		id,
		state: ["EXITED", "ERROR", "TERMINATED"].includes(status)
			? "ended"
			: status === "RUNNING"
				? "running"
				: "starting",
	};
}

/** Rents a pod for each run and reaches it with SSH. */
export class RunpodClient implements CloudClient {
	private readonly api: RunpodApi;

	constructor(
		key: string,
		private readonly ssh: SshSettings = {},
		{ baseUrl, requestTimeoutMs }: CloudSettings = {},
	) {
		this.api = new RunpodApi(key, baseUrl, requestTimeoutMs);
	}

	async check() {
		await this.api.listPods();
		await this.api.gpus();
	}

	private async catalog() {
		return (await this.api.gpus()).filter(
			(gpu) =>
				gpu.secure && gpu.manufacturer === "NVIDIA" && gpu.price.secure > 0,
		);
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
		return gpu ? gpu.price.secure * gpuCount : null;
	}

	async list() {
		return (await this.api.listPods()).flatMap((pod) => {
			const runId = POD_NAME.exec(pod.name)?.[1];
			return runId && pod.status !== "TERMINATED"
				? [{ runId, machine: toMachine(pod) }]
				: [];
		});
	}

	async get(id: string) {
		const pod = await this.api.getPod(id);
		return pod && toMachine(pod);
	}

	async chargedUsdPerHour(id: string) {
		return (await this.api.getPod(id))?.cost ?? null;
	}

	async rent(rental: Rental, { keys }: MachineAccess) {
		const name = podName(rental.runId);
		const lifetimeMs = rental.maxMinutes * MINUTE_MS;
		return toMachine(
			await this.api.createPod(
				{
					name,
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
					stopAt: new Date(Date.now() + lifetimeMs + MINUTE_MS).toISOString(),
				},
				name,
			),
		);
	}

	end(id: string) {
		return this.api.terminatePod(id);
	}

	async shell(id: string, { folder, keys }: MachineAccess) {
		const pod = await this.api.getPod(id);
		const address = pod && sshAddress(pod);
		if (!address) return null;
		const { host, port } = address;
		const knownHosts = join(folder, "known_hosts");
		writeFileSync(
			knownHosts,
			`${port === 22 ? host : `[${host}]:${port}`} ${keys.hostPublicKey}\n`,
			{ mode: 0o600 },
		);
		return sshShell(`root@${host}`, {
			...this.ssh,
			options: [
				`Port=${port}`,
				`IdentityFile="${keys.login}"`,
				"IdentitiesOnly=yes",
				`UserKnownHostsFile="${knownHosts}"`,
				"GlobalKnownHostsFile=/dev/null",
				"HostKeyAlgorithms=ssh-ed25519",
			].flatMap((option) => ["-o", option]),
			prelude: "[ ! -f /etc/anvil_env ] || . /etc/anvil_env; ",
		});
	}

	billedUsd(id: string, since: number) {
		return this.api.billedUsd(id, since);
	}
}
