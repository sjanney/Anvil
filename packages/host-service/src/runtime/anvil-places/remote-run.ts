import { EventEmitter } from "node:events";
import {
	appendFileSync,
	createReadStream,
	mkdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { finished } from "node:stream/promises";
import { StringDecoder } from "node:string_decoder";
import { MINUTE_MS, type RunEnvironment } from "@anvil/core";
import { z } from "zod";
import type { RemoteRunProcess } from "../anvil-runs/run-process";
import { agentScript } from "./agent-script";
import { fetchResults, NoRoomError, RefusedError } from "./results";
import { quote, type Shell, UnreachableError } from "./shell";

const LOG = "output.log";
const METRICS = "out/metrics.jsonl";
const ANSWERS = "out/answers.jsonl";
const DATA_REPORT = "out/data_report.json";
const CHUNK_BYTES = 1024 * 1024;
const MAX_MIRRORED: Record<string, number> = {
	[LOG]: 100 * 1024 ** 2,
	[METRICS]: 200 * 1024 ** 2,
	[ANSWERS]: 8 * 1024 ** 2,
	[DATA_REPORT]: 64 * 1024,
};
const MAX_POLL_FAILURES = 5;
const MAX_STOP_TRIES = 3;
/** A rented machine needs this long at its end to send the results. */
const RESULTS_MS = 5 * 60_000;
/** Less time than this is not worth a start, unless the run asks for less. */
const MIN_TRAINING_MS = 5 * 60_000;

export interface OpenMachine {
	shell: Shell;
	python: string;
	/** When a rented machine turns itself off. */
	endsAt?: number;
}

/** A machine that one run trains on. */
export interface RemoteMachine {
	/** Connects, and rents the machine first when that is necessary. */
	open(signal: AbortSignal): Promise<OpenMachine>;
	/** Why the machine can never answer again, or null. */
	gone(): Promise<string | null>;
	/** Gives the machine back. A note in the answer goes to the log of the run. */
	release(succeeded: boolean): Promise<string | null>;
	/** A rented machine that cannot be told to stop is given back. */
	readonly rented: boolean;
}

export interface RemoteJob {
	command: string[];
	env: Record<string, string>;
	/** Commands that run first, for example to install packages. */
	setup: string[][];
	maxSeconds: number;
	/** Archives on this computer, and the folder of the run that each goes to. */
	uploads: { folder: "code" | "resume"; file: string }[];
}

export interface RemoteHooks {
	onContact(lost: boolean): void;
	onStarted(): void;
	onElapsed(ms: number): void;
	onActivity(): void;
	onTimeLimit(): void;
	onEnvironment(environment: RunEnvironment): void;
}

export interface RemoteTiming {
	pollMs: number;
	maxBackoffMs: number;
	graceSeconds: number;
}

export const DEFAULT_REMOTE_TIMING: RemoteTiming = {
	pollMs: 2000,
	maxBackoffMs: 60_000,
	graceSeconds: 30,
};

const statusSchema = z.object({
	state: z.enum(["missing", "setup", "running", "exited", "dead"]),
	exit: z
		.object({
			code: z.number().int(),
			reason: z.literal("time_limit").nullable(),
			elapsed: z.number().min(0),
		})
		.nullable(),
	elapsed: z.number().min(0),
	environment: z
		.object({
			python: z.string(),
			platform: z.string(),
			packages: z.record(z.string(), z.string()),
		})
		.nullable()
		.optional(),
	files: z.record(
		z.string(),
		z.object({
			data: z.string(),
			size: z.number().int().min(0),
			reset: z.boolean(),
		}),
	),
	metrics: z.string().nullable().optional(),
	activity: z.string().max(1000),
});

interface State {
	/** The start command was sent, so the training can be running. */
	sent: boolean;
	/** The machine confirmed it. */
	started: boolean;
	offsets: Record<string, number>;
	environment: boolean;
	/** Set when the results are here. The machine can be gone after that. */
	code?: number;
}

interface Link {
	shell: Shell;
	/** The shell command that runs one command of the program on the machine. */
	agent: (command: string) => string;
	folder: string;
	endsAt?: number;
}

export class RemoteRun extends EventEmitter implements RemoteRunProcess {
	readonly stdin = new PassThrough();
	readonly stdout = new PassThrough();
	readonly stderr = new PassThrough();
	live = false;
	private readonly state: State;
	private readonly decoder = new StringDecoder("utf8");
	private readonly abort = new AbortController();
	private readonly connecting = new AbortController();
	private link: Link | undefined;
	private stopping = false;
	private stopSent = false;
	private lost = false;
	private done = false;
	private activity = "";
	private metrics = "";
	private pending = false;
	private toldNoRoom = false;
	private wake: (() => void) | undefined;

	constructor(
		private readonly options: {
			id: string;
			outputDir: string;
			machine: RemoteMachine;
			/** The job, when the folder of the run on the machine is known. */
			job: (folder: string) => Promise<RemoteJob>;
			hooks: RemoteHooks;
			timing: RemoteTiming;
			freeDiskBytes: () => number | null;
		},
	) {
		super();
		if (!/^[A-Za-z0-9-]+$/.test(options.id))
			throw new Error("The run ID is not valid.");
		mkdirSync(join(options.outputDir, "remote"), {
			recursive: true,
			mode: 0o700,
		});
		this.state = readState(options.outputDir);
		this.stdin.on("finish", () => this.requestStop());
		this.stdin.resume();
		// The caller attaches its listeners before the first event.
		queueMicrotask(() => void this.drive());
	}

	/** Lets go of the run. The machine goes on. */
	detach() {
		this.done = true;
		this.live = false;
		this.abort.abort();
		this.connecting.abort();
		this.wake?.();
	}

	/** Gives up on a machine that does not answer. */
	abandon() {
		if (this.done) return;
		this.note(
			"Anvil could not reach the machine. The training can still run there.",
		);
		void this.close(null);
		this.abort.abort();
		this.connecting.abort();
		this.wake?.();
	}

	private requestStop() {
		this.stopping = true;
		if (!this.state.sent) this.connecting.abort();
		this.wake?.();
	}

	private async drive() {
		let unreachable = 0;
		let failures = 0;
		let stopTries = 0;
		while (!this.done) {
			try {
				const code = await this.step();
				if (this.done) return;
				if (code !== undefined) return await this.close(code);
				this.contact(true);
				unreachable = 0;
				failures = 0;
				if (!this.pending) await this.wait(this.options.timing.pollMs);
			} catch (error) {
				if (this.done) return;
				if (error instanceof NoRoomError) {
					if (this.stopping) return await this.fail(error.message);
					if (!this.toldNoRoom) this.note(error.message);
					this.toldNoRoom = true;
					await this.wait(this.options.timing.maxBackoffMs);
					continue;
				}
				this.link = undefined;
				const message = error instanceof Error ? error.message : String(error);
				if (error instanceof RefusedError) return await this.fail(message);
				// A stop while connecting is not a problem of the machine.
				if (this.stopping && !this.state.sent) continue;
				if (error instanceof UnreachableError) {
					if (error.needsPerson && !this.state.sent)
						return await this.fail(message);
					this.contact(false, message);
					const gone = await this.options.machine.gone().catch(() => null);
					if (this.done) return;
					if (gone) return await this.fail(gone);
					if (
						this.stopping &&
						this.options.machine.rented &&
						++stopTries >= MAX_STOP_TRIES
					) {
						this.note(
							"The machine does not answer, so Anvil gives it back without its results.",
						);
						return await this.close(null);
					}
					unreachable += 1;
				} else {
					if (!this.state.started || ++failures >= MAX_POLL_FAILURES)
						return await this.fail(message);
					this.note(message);
					unreachable += 1;
				}
				const { pollMs, maxBackoffMs } = this.options.timing;
				await this.wait(
					Math.min(pollMs * 2 ** Math.min(unreachable, 16), maxBackoffMs),
				);
			}
		}
	}

	/** The exit code when the run is over, or undefined while it goes on. */
	private async step(): Promise<number | null | undefined> {
		if (this.state.code !== undefined) return this.state.code;
		if (this.stopping && !this.state.sent) return null;
		this.link ??= await this.connect();
		const link = this.link;
		if (this.stopping && !this.stopSent) {
			await this.command(link, "stop");
			this.stopSent = true;
		}
		const status = await this.poll(link);
		if (this.done) return undefined;
		if (status.state === "missing") {
			if (this.state.started)
				throw new RefusedError(
					"The folder of this run is gone from the machine.",
				);
			if (this.stopping) return null;
			await this.launch(link);
			return undefined;
		}
		if (!this.state.started) {
			this.state.sent = true;
			this.state.started = true;
			this.options.hooks.onStarted();
		}
		this.apply(status);
		this.live = status.state === "running";
		if (status.state !== "exited" && status.state !== "dead") return undefined;
		if (this.pending) return undefined;
		this.live = false;
		await fetchResults({
			shell: link.shell,
			agent: link.agent,
			outputDir: this.options.outputDir,
			freeBytes: this.options.freeDiskBytes(),
			signal: this.abort.signal,
		});
		if (status.state === "dead")
			this.note("The process that supervises the run stopped on the machine.");
		if (status.exit?.reason === "time_limit") this.options.hooks.onTimeLimit();
		this.state.code = status.exit?.code ?? 1;
		this.save();
		return this.state.code;
	}

	private async connect(): Promise<Link> {
		const { id, machine } = this.options;
		const { shell, python, endsAt } = await machine.open(
			this.connecting.signal,
		);
		const directory = `"$HOME/.anvil/remote-runs/${id}"`;
		const installed = await shell.run(
			`umask 077; mkdir -p ${directory} && chmod 700 ${directory} && cat > ${directory}/agent.py && cd ${directory} && pwd`,
			{ input: agentScript, signal: this.abort.signal },
		);
		const folder = installed.stdout.toString("utf8").trim();
		if (installed.code !== 0 || !folder.startsWith("/"))
			throw new Error(
				`Anvil could not make the run folder on the machine: ${installed.stderr.trim()}`,
			);
		return {
			shell,
			folder,
			endsAt,
			agent: (command) =>
				`exec ${quote(python)} ${directory}/agent.py ${command}`,
		};
	}

	private async command(link: Link, command: string, input?: string) {
		const result = await link.shell.run(link.agent(command), {
			input,
			signal: this.abort.signal,
		});
		if (result.code !== 0)
			throw new Error(
				`The machine could not run Anvil's program: ${result.stderr.trim().split("\n").at(-1) ?? result.code}`,
			);
		return result.stdout.toString("utf8");
	}

	private async launch(link: Link) {
		const job = await this.options.job(link.folder);
		for (const { folder, file } of job.uploads) {
			const result = await link.shell.run(link.agent(`unpack ${folder}`), {
				input: createReadStream(file),
				signal: this.abort.signal,
			});
			if (result.code !== 0)
				throw new Error(
					`Anvil could not copy the code to the machine: ${result.stderr.trim().split("\n").at(-1) ?? ""}`,
				);
		}
		if (this.stopping) return;
		const totalSeconds = this.secondsLeft(link, job.maxSeconds);
		this.state.sent = true;
		this.save();
		await this.command(
			link,
			"start",
			JSON.stringify({
				command: job.command,
				env: job.env,
				setup: job.setup,
				maxSeconds: job.maxSeconds,
				totalSeconds,
				graceSeconds: this.options.timing.graceSeconds,
			}),
		);
	}

	/** The time for setup and training on a machine that turns itself off. */
	private secondsLeft({ endsAt }: Link, maxSeconds: number) {
		if (endsAt === undefined) return null;
		const left = endsAt - Date.now() - RESULTS_MS;
		if (left < Math.min(maxSeconds * 1000, MIN_TRAINING_MS))
			throw new Error(
				"The rented machine turns itself off too soon to train on it, because the run waited too long after Anvil rented it. Start the run again.",
			);
		if (left < maxSeconds * 1000)
			this.note(
				`The rented machine turns itself off, so this run has ${Math.floor(left / MINUTE_MS)} minutes.`,
			);
		return left / 1000;
	}

	private async poll(link: Link) {
		const offsets = Object.fromEntries(
			Object.entries(MAX_MIRRORED)
				.map(([name, max]) => [name, this.state.offsets[name] ?? 0, max])
				.filter(([, offset, max]) => (offset as number) < (max as number))
				.map(([name, offset]) => [name, offset]),
		);
		const output = await this.command(
			link,
			"poll",
			JSON.stringify({
				offsets,
				max: CHUNK_BYTES,
				environment: !this.state.environment,
			}),
		);
		return statusSchema.parse(JSON.parse(output));
	}

	private apply(status: z.output<typeof statusSchema>) {
		const { hooks, outputDir } = this.options;
		this.pending = false;
		hooks.onElapsed((status.exit?.elapsed ?? status.elapsed) * 1000);
		for (const [name, file] of Object.entries(status.files)) {
			// Only the files that Anvil asked for.
			if (!Object.hasOwn(MAX_MIRRORED, name)) continue;
			const data = Buffer.from(file.data, "base64");
			const offset = file.reset ? 0 : (this.state.offsets[name] ?? 0);
			this.state.offsets[name] = offset + data.length;
			if (data.length > 0 && offset + data.length < file.size)
				this.pending = true;
			if (name === LOG) {
				if (data.length > 0) this.stdout.write(this.decoder.write(data));
			} else {
				const target = join(outputDir, name.slice("out/".length));
				if (file.reset) writeFileSync(target, data);
				else if (data.length > 0) appendFileSync(target, data);
			}
		}
		if (status.metrics && status.metrics !== this.metrics) {
			this.metrics = status.metrics;
			writeFileSync(
				join(outputDir, "metrics.json"),
				Buffer.from(status.metrics, "base64"),
			);
		}
		if (status.environment) {
			this.state.environment = true;
			hooks.onEnvironment(status.environment);
		}
		if (status.activity !== this.activity) {
			this.activity = status.activity;
			hooks.onActivity();
		}
		this.save();
	}

	private save() {
		writeFileSync(
			statePath(this.options.outputDir),
			JSON.stringify(this.state),
		);
	}

	private contact(reached: boolean, problem?: string) {
		if (reached === !this.lost) return;
		this.lost = !reached;
		if (!reached) this.live = false;
		this.options.hooks.onContact(!reached);
		this.note(
			reached
				? "Contact with the machine is back."
				: `Lost contact with the machine. Anvil keeps trying. ${problem}`,
		);
	}

	private note(message: string) {
		if (!this.stderr.writableEnded) this.stderr.write(`[anvil] ${message}\n`);
	}

	private wait(ms: number) {
		return new Promise<void>((resolve) => {
			const timer = setTimeout(resolve, ms);
			timer.unref();
			this.wake = () => {
				clearTimeout(timer);
				this.wake = undefined;
				resolve();
			};
		});
	}

	private fail(message: string) {
		this.note(message);
		return this.close(this.stopping ? null : 1);
	}

	private async close(code: number | null) {
		if (this.done) return;
		this.done = true;
		this.live = false;
		try {
			const note = await this.options.machine.release(code === 0);
			if (note) this.note(note);
		} catch (error) {
			this.note(error instanceof Error ? error.message : String(error));
		}
		this.stdout.end();
		this.stderr.end();
		await Promise.all(
			[this.stdout, this.stderr].map((stream) =>
				finished(stream, { writable: false }).catch(() => {}),
			),
		);
		this.emit("close", code);
	}
}

function statePath(outputDir: string) {
	return join(outputDir, "remote", "state.json");
}

function readState(outputDir: string): State {
	try {
		return JSON.parse(readFileSync(statePath(outputDir), "utf8")) as State;
	} catch {
		return { sent: false, started: false, offsets: {}, environment: false };
	}
}
