import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Readable } from "node:stream";

const SSH_FAILURE = 255;
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;
const MAX_ERROR_CHARS = 8 * 1024;
const IDLE_TIMEOUT_MS = 60_000;

export interface ShellOptions {
	input?: string | Buffer | Readable;
	/** Takes the output as it arrives, in place of `stdout` of the result. */
	onData?: (chunk: Buffer) => void;
	maxBytes?: number;
	/** The longest time without any data in either direction. */
	idleMs?: number;
	signal?: AbortSignal;
}

export interface ShellResult {
	code: number;
	stdout: Buffer;
	stderr: string;
}

/** Runs POSIX sh on another machine. */
export interface Shell {
	run(script: string, options?: ShellOptions): Promise<ShellResult>;
	/** Frees what the connection holds on this computer. */
	close?(): void;
}

/** The machine did not answer. A run there can still be training. */
export class UnreachableError extends Error {
	constructor(
		message: string,
		/** A person has to act before a new try can work. */
		readonly needsPerson = false,
	) {
		super(message);
	}
}

export function quote(value: string) {
	return `'${value.replaceAll("'", `'"'"'`)}'`;
}

export interface SshSettings {
	/** The program to run in place of `ssh`. */
	command?: string;
}

let controlDir: string | undefined;

/** A short path, because a Unix socket path has a limit of about 100 bytes. */
function controlPath() {
	controlDir ??= mkdtempSync(
		join(process.platform === "darwin" ? "/tmp" : tmpdir(), "anvil-ssh-"),
	);
	return join(controlDir, "%C");
}

function sshProblem(target: string, stderr: string) {
	if (
		/host key verification failed|host identification has changed/i.test(stderr)
	)
		return new UnreachableError(
			`SSH does not trust the host key of ${target}. Run "ssh ${target}" once in a terminal, check the key and accept it.`,
			true,
		);
	if (/permission denied|too many authentication failures/i.test(stderr))
		return new UnreachableError(
			`SSH could not log in to ${target} without a password. Anvil uses only key login. Run "ssh ${target}" once in a terminal to check it.`,
			true,
		);
	const reason = stderr.trim().split("\n").at(-1);
	return new UnreachableError(
		`Anvil cannot reach ${target}${reason ? `: ${reason}` : ""}`,
	);
}

export function sshShell(
	target: string,
	{
		command = "ssh",
		options = [],
		prelude = "",
	}: SshSettings & { options?: string[]; prelude?: string } = {},
): Shell {
	// ssh takes the first value of an option, so these come before ours.
	const args = [
		...options,
		...[
			"BatchMode=yes",
			"StrictHostKeyChecking=yes",
			// The other machine must not use the keys of this computer.
			"ForwardAgent=no",
			"ForwardX11=no",
			"ClearAllForwardings=yes",
			"ConnectTimeout=10",
			"ServerAliveInterval=15",
			"ServerAliveCountMax=3",
			"ControlMaster=auto",
			`ControlPath=${controlPath()}`,
			"ControlPersist=60",
		].flatMap((option) => ["-o", option]),
		"--",
		target,
	];
	return {
		run(script, settings = {}) {
			return execute(
				command,
				[...args, `sh -c ${quote(prelude + script)}`],
				settings,
			).then((result) => {
				if (result.code === SSH_FAILURE)
					throw sshProblem(target, result.stderr);
				return result;
			});
		},
	};
}

function execute(
	command: string,
	args: string[],
	{
		input,
		onData,
		maxBytes = MAX_OUTPUT_BYTES,
		idleMs = IDLE_TIMEOUT_MS,
		signal,
	}: ShellOptions,
): Promise<ShellResult> {
	return new Promise((resolve, reject) => {
		const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
		const output: Buffer[] = [];
		let received = 0;
		let stderr = "";
		let timer: NodeJS.Timeout | undefined;
		let drain: NodeJS.Timeout | undefined;
		let settled = false;
		const settle = (failure: Error | null, code = 0) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			clearTimeout(drain);
			signal?.removeEventListener("abort", abort);
			child.stdout.destroy();
			child.stderr.destroy();
			if (failure) {
				child.kill("SIGKILL");
				reject(failure);
			} else resolve({ code, stdout: Buffer.concat(output), stderr });
		};
		const abort = () => settle(new UnreachableError("Stopped"));
		const alive = () => {
			clearTimeout(timer);
			timer = setTimeout(
				() =>
					settle(new UnreachableError("The machine did not answer in time.")),
				idleMs,
			);
		};
		if (signal?.aborted) return abort();
		signal?.addEventListener("abort", abort, { once: true });
		alive();
		child.on("error", (error) =>
			settle(new UnreachableError(error.message, true)),
		);
		child.stdout.on("data", (chunk: Buffer) => {
			alive();
			received += chunk.length;
			if (received > maxBytes)
				return settle(new Error("The machine sent more data than allowed."));
			try {
				if (onData) onData(chunk);
				else output.push(chunk);
			} catch (error) {
				settle(error as Error);
			}
		});
		child.stderr.on("data", (chunk: Buffer) => {
			alive();
			stderr = (stderr + chunk).slice(-MAX_ERROR_CHARS);
		});
		child.on("close", (code) => settle(null, code ?? SSH_FAILURE));
		// A shared connection that stays open can hold the output pipes.
		child.on("exit", (code) => {
			drain = setTimeout(() => settle(null, code ?? SSH_FAILURE), 2000);
		});
		child.stdin.on("error", () => {});
		if (
			input === undefined ||
			typeof input === "string" ||
			Buffer.isBuffer(input)
		)
			child.stdin.end(input);
		else {
			input.on("data", alive);
			input.on("error", (error) => settle(error));
			input.pipe(child.stdin);
		}
	});
}
