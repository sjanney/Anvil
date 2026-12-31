import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import {
	isUnfinishedRun,
	MINUTE_MS,
	type ProviderGpu,
	type ProviderId,
	type ProviderStatus,
} from "@anvil/core";
import { eq } from "drizzle-orm";
import { anvilTrainingRuns, type HostDb } from "../../db";
import { TrainingError } from "../anvil-runs/training-error";
import { CloudError } from "./cloud-api";
import type { CloudProvider, Rental } from "./provider";
import type { OpenMachine, RemoteMachine } from "./remote-run";
import { SECRET_PATTERN, type SecretStore } from "./secrets";
import { quote, type Shell, UnreachableError } from "./shell";
import type { AnvilSpending } from "./spending";

const BILL_AFTER_MS = 2 * 3_600_000;
const BILL_UNTIL_MS = 30 * 24 * 3_600_000;
/** A machine that Anvil asked for can appear a little later. */
const APPEARS_MS = 120_000;

export interface CloudSettings {
	baseUrl?: string;
	requestTimeoutMs?: number;
	bootTimeoutMs?: number;
	/** The longest wait for a free GPU, which costs nothing. */
	queueTimeoutMs?: number;
	pollMs?: number;
}

export interface CloudMachine {
	id: string;
	/** A machine in `queued` waits for a free GPU and costs nothing yet. */
	state: "queued" | "starting" | "running" | "ended";
	problem?: string | null;
}

export interface MachineAccess {
	runId: string;
	/** Holds the keys. Files in it are private to this user. */
	folder: string;
	keys: RentalKeys;
}

/** What one provider can do with the key of an account. */
export interface CloudClient {
	/** A file that a machine from a queue writes when it starts, so its age is known. */
	readonly startFile?: string;
	/** Throws when the account cannot train. */
	check(): Promise<void>;
	gpus(): Promise<ProviderGpu[]>;
	/** For all GPUs of one machine. Null when there is no such machine. */
	usdPerHour(gpuType: string, gpuCount: number): Promise<number | null>;
	/** Machines of Anvil runs that have not ended, also of other computers. */
	list(): Promise<{ runId: string; machine: CloudMachine }[]>;
	/** Null when it is gone. */
	get(id: string): Promise<CloudMachine | null>;
	rent(rental: Rental, access: MachineAccess): Promise<CloudMachine>;
	/** What the machine really costs, when the provider says it. */
	chargedUsdPerHour(id: string): Promise<number | null>;
	/** Turns the machine off for good. It is not an error when it is off. */
	end(id: string): Promise<void>;
	/** Null until the machine has an address. */
	shell(id: string, access: MachineAccess): Promise<Shell | null>;
	/** What the bill says for one machine, or 0 while it says nothing. */
	billedUsd(id: string, since: number): Promise<number>;
	/** Keeps the model of a finished run at the provider. Returns a note. */
	keepModel?(id: string, runId: string, shell: Shell): Promise<string | null>;
}

interface RentalState {
	/** When Anvil asked for the machine. After this it never asks again. */
	requestedAt?: number;
	isQueued?: boolean;
	/** When it left the queue. */
	leftQueueAt?: number;
	ready?: boolean;
}

export type RentalKeys = Awaited<ReturnType<typeof rentalKeys>>;

export function delay(ms: number, signal?: AbortSignal) {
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

/** When the machine started. Null when it does not say, undefined when it is not ready. */
async function readStart(
	shell: Shell,
	file: string | undefined,
	signal: AbortSignal,
) {
	if (!file) {
		const { code } = await shell.run("true", { signal });
		return code === 0 ? null : undefined;
	}
	const script =
		"import os, sys, time; print(time.time() - os.path.getmtime(sys.argv[1]))";
	const { code, stdout } = await shell.run(
		`python3 -c ${quote(script)} ${quote(file)} 2>/dev/null || true`,
		{ signal },
	);
	if (code !== 0) return undefined;
	const age = Number.parseFloat(stdout.toString("utf8"));
	return Number.isFinite(age) ? Date.now() - Math.max(0, age) * 1000 : null;
}

/** A failure that a later try can fix must not end a run. */
async function reach<T>(request: Promise<T>): Promise<T> {
	try {
		return await request;
	} catch (error) {
		if (
			error instanceof CloudError &&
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

/** Keys for one machine: one to log in, and one that the machine can prove itself with. */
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

/**
 * An account that rents one machine for each run. It asks for a machine once,
 * finds it again after a restart, and closes a charge only when it is off.
 */
export class RentedCloud implements CloudProvider {
	private readonly settings: Required<
		Pick<CloudSettings, "bootTimeoutMs" | "queueTimeoutMs" | "pollMs">
	>;

	constructor(
		private readonly provider: ProviderId,
		private readonly name: string,
		private readonly db: HostDb,
		private readonly spending: AnvilSpending,
		private readonly secrets: SecretStore,
		private readonly client: (key: string) => CloudClient,
		{ bootTimeoutMs, queueTimeoutMs, pollMs }: CloudSettings = {},
	) {
		this.settings = {
			bootTimeoutMs: bootTimeoutMs ?? 10 * 60_000,
			queueTimeoutMs: queueTimeoutMs ?? 60 * 60_000,
			pollMs: pollMs ?? 5000,
		};
	}

	private async account() {
		let key: string | null;
		try {
			key = await this.secrets.get(this.provider);
		} catch (error) {
			throw new UnreachableError((error as Error).message, true);
		}
		if (!key)
			throw new UnreachableError(`${this.name} is not connected.`, true);
		return this.client(key);
	}

	async status(): Promise<ProviderStatus> {
		const status = { provider: this.provider, supported: true };
		try {
			const connected = (await this.secrets.get(this.provider)) !== null;
			return { ...status, connected, problem: null };
		} catch (error) {
			return {
				...status,
				connected: false,
				problem: (error as Error).message,
			};
		}
	}

	/** Saves the key only after the provider accepts it. */
	async connect(apiKey: string): Promise<ProviderStatus> {
		if (!SECRET_PATTERN.test(apiKey))
			throw new TrainingError(
				"PRECONDITION_FAILED",
				`This is not a ${this.name} API key.`,
			);
		try {
			const client = this.client(apiKey);
			await client.check();
			await this.assertSeesMachines(client);
			await this.secrets.set(this.provider, apiKey);
		} catch (error) {
			throw new TrainingError("PRECONDITION_FAILED", (error as Error).message);
		}
		return this.status();
	}

	/** A key of another account cannot turn off the machines that are on. */
	private async assertSeesMachines(client: CloudClient) {
		const now = Date.now();
		for (const charge of this.openCharges()) {
			const { remoteId, startedAt, maxMinutes, runName } = charge;
			if (!remoteId) {
				if (now - startedAt >= APPEARS_MS) continue;
				throw new Error(
					`Anvil is asking ${this.name} for a machine now. Try again in two minutes.`,
				);
			}
			// It has turned itself off by now, and the provider can forget it.
			if (now >= startedAt + maxMinutes * MINUTE_MS) continue;
			if (!(await client.get(remoteId)))
				throw new Error(
					`This key cannot see the machine of the run "${runName}", which can still be on. Use a key of the same ${this.name} account, or cancel the run first.`,
				);
		}
	}

	private openCharges() {
		return this.spending
			.openCharges()
			.filter(({ provider }) => provider === this.provider);
	}

	/** The key stays while Anvil needs it to turn a machine off. */
	async disconnect(): Promise<ProviderStatus> {
		const waiting = this.db
			.select({ place: anvilTrainingRuns.place })
			.from(anvilTrainingRuns)
			.where(eq(anvilTrainingRuns.status, "queued"))
			.all()
			.some(
				({ place }) =>
					place?.kind === "provider" && place.provider === this.provider,
			);
		if (waiting || this.openCharges().length > 0)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"A paid run is active. Cancel it, and wait until its machine is off.",
			);
		await this.secrets.delete(this.provider);
		return this.status();
	}

	private async ask<T>(question: (client: CloudClient) => Promise<T>) {
		try {
			return await question(await this.account());
		} catch (error) {
			throw new TrainingError("PRECONDITION_FAILED", (error as Error).message);
		}
	}

	gpus(): Promise<ProviderGpu[]> {
		return this.ask((client) => client.gpus());
	}

	async usdPerHour(gpuType: string, gpuCount: number) {
		const price = await this.ask((client) =>
			client.usdPerHour(gpuType, gpuCount),
		);
		if (!price)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				`${this.name} does not rent a machine with ${gpuCount} × ${gpuType}.`,
			);
		return price;
	}

	private async find(client: CloudClient, runId: string) {
		return (
			(await client.list()).find((entry) => entry.runId === runId)?.machine ??
			null
		);
	}

	machine(rental: Rental): RemoteMachine {
		const { name } = this;
		const { bootTimeoutMs, queueTimeoutMs, pollMs } = this.settings;
		const folder = join(rental.outputDir, "remote");
		const statePath = join(folder, "rental.json");
		let machineId = rental.remoteId;
		let shell: Shell | null = null;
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
		const rented = ({ id }: CloudMachine) => {
			machineId = id;
			rental.onRented(id);
		};

		const noteQueue = ({ state }: CloudMachine) => {
			if (state === "queued") {
				if (!read().isQueued) write({ ...read(), isQueued: true });
				rental.onQueued();
			} else if (read().isQueued) {
				const leftQueueAt = Date.now();
				write({ ...read(), isQueued: false, leftQueueAt });
				rental.onQueueLeft(leftQueueAt);
			}
		};

		/** Looks a few times, because a new machine can take a moment to be listed. */
		const look = async (client: CloudClient, signal?: AbortSignal) => {
			for (let attempt = 0; attempt < 3; attempt += 1) {
				const found = await this.find(client, rental.runId).catch(() => null);
				if (found) return found;
				await delay(pollMs, signal);
			}
			return null;
		};

		const request = async (
			client: CloudClient,
			access: MachineAccess,
			signal: AbortSignal,
		): Promise<CloudMachine> => {
			write({ requestedAt: Date.now() });
			try {
				return await client.rent(rental, access);
			} catch (error) {
				if (!(error instanceof CloudError && error.ambiguous)) {
					write({});
					throw error;
				}
				const found = await look(client, signal);
				if (found) return found;
				throw new Error(
					`${name} did not answer when Anvil asked for a machine. Anvil looks for it again and terminates it.`,
				);
			}
		};

		const open = async (signal: AbortSignal): Promise<OpenMachine> => {
			const client = await this.account();
			mkdirSync(folder, { recursive: true, mode: 0o700 });
			const access = {
				runId: rental.runId,
				folder,
				keys: await rentalKeys(folder),
			};
			const existing = machineId
				? await reach(client.get(machineId))
				: await reach(this.find(client, rental.runId));
			// Anvil asks for one machine only, ever.
			if (!existing && (machineId || read().requestedAt))
				throw new Error("The rented machine no longer exists.");
			let machine = existing ?? (await request(client, access, signal));
			// It left the queue while Anvil was closed, so only it knows when.
			const missedStart = machine.state !== "queued" && read().isQueued;
			if (machine.id !== machineId) rented(machine);
			noteQueue(machine);
			const charged = await reach(client.chargedUsdPerHour(machine.id));
			if ((charged ?? 0) > rental.usdPerHour * 1.001)
				throw new Error(
					`${name} charges $${charged} per hour for this machine, more than the $${rental.usdPerHour} that was accepted.`,
				);

			const requestedAt = read().requestedAt ?? Date.now();
			for (;;) {
				let problem = "The machine did not get an SSH address.";
				noteQueue(machine);
				if (machine.state === "running")
					try {
						shell?.close?.();
						shell = await client.shell(machine.id, access);
						if (shell) {
							const startedAt = await readStart(
								shell,
								client.startFile,
								signal,
							);
							if (startedAt !== undefined) {
								write({ ...read(), ready: true });
								if (missedStart && startedAt !== null)
									rental.onQueueLeft(startedAt);
								return {
									shell,
									python: "python3",
									endsAt:
										(startedAt ?? read().leftQueueAt ?? requestedAt) +
										rental.maxMinutes * MINUTE_MS,
								};
							}
						}
					} catch (error) {
						problem = (error as Error).message;
						// Waiting does not help, and the machine costs money.
						if (
							error instanceof CloudError &&
							error.status === 403 &&
							!read().ready
						)
							throw error;
					}
				const { ready, leftQueueAt } = read();
				if (ready) throw new UnreachableError(problem);
				if (machine.state === "ended")
					throw new Error(
						`The rented machine stopped while it started. ${machine.problem ?? ""}`.trim(),
					);
				if (machine.state === "queued") {
					if (Date.now() >= requestedAt + queueTimeoutMs)
						throw new Error(`${name} had no free GPU in time.`);
				} else if (Date.now() >= (leftQueueAt ?? requestedAt) + bootTimeoutMs)
					throw new Error(
						`The rented machine was not ready in time. ${problem}`,
					);
				await delay(pollMs, signal);
				const next = await reach(client.get(machine.id));
				if (!next) throw new Error("The rented machine no longer exists.");
				machine = next;
			}
		};

		return {
			rented: true,
			open,
			gone: async () => {
				if (!machineId) return null;
				const machine = await (await this.account()).get(machineId);
				return !machine || machine.state === "ended"
					? "The rented machine stopped before Anvil could copy the results. It can have reached its time limit."
					: null;
			},
			release: async (succeeded) => {
				if (!machineId && !read().requestedAt) return null;
				const client = await this.account();
				if (!machineId) {
					const found = await look(client);
					if (!found)
						throw new Error(
							`${name} can still make the machine of this run. Anvil looks again and terminates it.`,
						);
					rented(found);
				}
				const id = machineId as string;
				const note =
					succeeded && shell
						? await client
								.keepModel?.(id, rental.runId, shell)
								.catch(() => null)
						: null;
				const isUnused =
					read().isQueued &&
					(await client.get(id).catch(() => null))?.state === "queued";
				for (let attempt = 1; ; attempt += 1) {
					try {
						await client.end(id);
						break;
					} catch (error) {
						if (attempt >= 4)
							throw new Error(
								`Anvil could not terminate the machine ${id}: ${(error as Error).message} It tries again, and the machine also stops by itself.`,
							);
						await delay(pollMs * attempt);
					}
				}
				if (isUnused) rental.onUnused();
				shell?.close?.();
				for (const file of ["login_key", "host_key"])
					await rm(join(folder, file), { force: true });
				return note ?? null;
			},
		};
	}

	/**
	 * Terminates machines of runs that ended, closes their charges and reads
	 * bills. It touches only machines of runs that are in this database.
	 */
	async reconcile() {
		// Without a rental in the past there is nothing to find, and no key to read.
		if (!this.spending.hasCharges(this.provider)) return;
		const client = await this.account();
		const listed = await client.list();
		const known = new Map(
			this.db
				.select({
					id: anvilTrainingRuns.id,
					status: anvilTrainingRuns.status,
				})
				.from(anvilTrainingRuns)
				.all()
				.map(({ id, status }) => [id, status]),
		);
		const isActive = (runId: string) => isUnfinishedRun(known.get(runId));
		const left = new Set<string>();
		for (const { runId, machine } of listed) {
			if (!known.has(runId) && !this.spending.find(runId)) continue;
			if (isActive(runId)) continue;
			try {
				await client.end(machine.id);
				if (machine.state === "queued") this.spending.closeUnused(runId);
			} catch {
				left.add(runId);
			}
		}
		for (const charge of this.openCharges()) {
			if (isActive(charge.runId) || left.has(charge.runId)) continue;
			if (!charge.remoteId && Date.now() - charge.startedAt < APPEARS_MS)
				continue;
			this.spending.close(charge.runId);
		}
		const now = Date.now();
		for (const charge of this.spending.unbilled(
			now - BILL_UNTIL_MS,
			now - BILL_AFTER_MS,
		)) {
			if (charge.provider !== this.provider) continue;
			const usd = await client
				.billedUsd(charge.remoteId as string, charge.startedAt)
				.catch(() => 0);
			if (usd > 0) this.spending.bill(charge.runId, usd);
		}
	}
}
