import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { readdir, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { createInterface } from "node:readline";
import { z } from "zod";
import {
	type ModelSource,
	type playgroundInput,
	playgroundScript,
	RESULT_MARK,
	TEXT_MARK,
} from "./local-model";
import { TrainingError } from "./training-error";

const ANSWER_LIMIT_MS = 180_000;
const IDLE_LIMIT_MS = 5 * 60_000;
/** A checkpoint and the model that it came from. */
const MAX_LOADED = 2;
const MAX_PROBLEM = 8192;

type PlaygroundRequest = Pick<
	z.output<typeof playgroundInput>,
	"prompt" | "maxTokens" | "system" | "temperature" | "history"
>;

const answerSchema = z.object({
	text: z.string(),
	cut: z.boolean(),
	/** Earlier questions that did not fit in the context of the model. */
	leftOut: z.number(),
	canStay: z.boolean(),
});

/** The last line of a traceback says what went wrong. */
function pythonProblem(error: Error & { code?: string }, stderr: string) {
	if (error.code === "ENOENT") return "Python was not found.";
	const lines = stderr.trim().split("\n").filter(Boolean);
	return (lines.at(-1) ?? error.message).slice(0, 600);
}

/** Changes when the files of a local model do, so an old copy never answers. */
async function filesOf(folder: string | undefined) {
	if (!folder || !isAbsolute(folder)) return [];
	const names = await readdir(folder).catch(() => []);
	return await Promise.all(
		names.sort().map(async (name) => {
			const info = await stat(join(folder, name)).catch(() => null);
			return [name, info?.size, info?.mtimeMs];
		}),
	);
}

/** One Python process that holds one model. */
class LoadedModel {
	private readonly child: ChildProcessWithoutNullStreams;
	private stderr = "";
	private ended: Error | null = null;
	private waiting: {
		resolve(line: string): void;
		reject(error: Error): void;
		onText?(text: string): void;
	} | null = null;

	constructor(interpreter: string, source: ModelSource) {
		this.child = spawn(interpreter, [
			"-u",
			"-c",
			playgroundScript(source),
			JSON.stringify(source),
		]);
		this.child.stderr.on("data", (chunk) => {
			this.stderr = (this.stderr + chunk).slice(-MAX_PROBLEM);
		});
		createInterface({ input: this.child.stdout }).on("line", (line) => {
			if (line.startsWith(RESULT_MARK))
				this.waiting?.resolve(line.slice(RESULT_MARK.length));
			else if (line.startsWith(TEXT_MARK))
				this.waiting?.onText?.(JSON.parse(line.slice(TEXT_MARK.length)));
		});
		// A write to a process that just ended also ends it here, in "close".
		this.child.stdin.on("error", () => {});
		this.child.on("error", (error) => this.end(error));
		this.child.on("close", () => this.end(new Error("The model stopped.")));
	}

	get isAlive() {
		return this.ended === null;
	}

	async answer(
		request: PlaygroundRequest,
		signal?: AbortSignal,
		onText?: (text: string) => void,
	) {
		let timer: NodeJS.Timeout | undefined;
		const onAbort = () => this.end(signal?.reason as Error);
		try {
			const line = await new Promise<string>((resolve, reject) => {
				if (this.ended) return reject(this.ended);
				if (signal?.aborted) return reject(signal.reason);
				this.waiting = { resolve, reject, onText };
				signal?.addEventListener("abort", onAbort, { once: true });
				timer = setTimeout(
					() => this.end(new Error("The model took too long to answer.")),
					ANSWER_LIMIT_MS,
				);
				this.child.stdin.write(`${JSON.stringify(request)}\n`);
			});
			return answerSchema.parse(JSON.parse(line));
		} finally {
			clearTimeout(timer);
			signal?.removeEventListener("abort", onAbort);
			this.waiting = null;
		}
	}

	problem(error: unknown) {
		return pythonProblem(error as Error, this.stderr);
	}

	close() {
		this.end(new Error("The model was closed."));
	}

	private end(reason: Error) {
		if (this.ended) return;
		this.ended = reason;
		this.child.kill("SIGKILL");
		this.waiting?.reject(reason);
	}
}

export class LocalPlayground {
	private active = false;
	private current: LoadedModel | undefined;
	/** Training needs the memory, so nothing stays loaded after this answer. */
	private mustFree = false;
	/** The model that answered last is at the end. */
	private readonly loaded = new Map<string, LoadedModel>();
	private idle: NodeJS.Timeout | undefined;

	constructor(private readonly idleMs = IDLE_LIMIT_MS) {}

	async generate(
		input: PlaygroundRequest,
		source: ModelSource,
		signal?: AbortSignal,
		interpreter = "python3",
		/** Gets each new part of the answer. The answer that returns has the whole text. */
		onText?: (text: string) => void,
	) {
		if (this.active) return null;
		this.active = true;
		this.mustFree = false;
		clearTimeout(this.idle);
		let model: LoadedModel | undefined;
		let canStay = false;
		try {
			const key = JSON.stringify([
				interpreter,
				source,
				await filesOf(source.model),
				await filesOf(source.adapter),
			]);
			model = this.take(key) ?? new LoadedModel(interpreter, source);
			this.current = model;
			const { prompt, maxTokens, system, temperature, history } = input;
			const answer = await model.answer(
				{ prompt, maxTokens, system, temperature, history },
				signal,
				onText,
			);
			canStay = answer.canStay && !this.mustFree;
			if (canStay) this.loaded.set(key, model);
			return {
				text: answer.text,
				cut: answer.cut,
				leftOut: answer.leftOut,
			};
		} catch (error) {
			if (signal?.aborted) throw error;
			throw new TrainingError(
				"PRECONDITION_FAILED",
				`${interpreter} could not run this model. ${model?.problem(error) ?? error}`,
			);
		} finally {
			if (!canStay) model?.close();
			this.current = undefined;
			this.active = false;
			this.idle = setTimeout(() => this.free(), this.idleMs);
			this.idle.unref();
		}
	}

	/** Closes the models that wait for a question, and then the one that answers now. */
	free() {
		this.mustFree = true;
		clearTimeout(this.idle);
		for (const model of this.loaded.values()) model.close();
		this.loaded.clear();
	}

	stop() {
		this.free();
		this.current?.close();
	}

	/** The loaded model of this key, after room is made for it. */
	private take(key: string) {
		const found = this.loaded.get(key);
		this.loaded.delete(key);
		for (const [other, model] of this.loaded) {
			if (model.isAlive && this.loaded.size < MAX_LOADED) continue;
			model.close();
			this.loaded.delete(other);
		}
		if (found?.isAlive) return found;
		return undefined;
	}
}
