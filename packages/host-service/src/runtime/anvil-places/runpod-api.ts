import { z } from "zod";

export const RUNPOD_API = "https://api.runpod.io";
const MAX_PAGES = 20;

export class RunpodError extends Error {
	constructor(
		message: string,
		readonly status: number | null,
	) {
		super(message);
	}
	/** No answer, so the request can still have worked. */
	get ambiguous() {
		return this.status === null || this.status >= 500;
	}
}

const address = z.object({
	host: z.string(),
	port: z.number().int().min(1).max(65_535),
});

export const podSchema = z.object({
	id: z.string().regex(/^[A-Za-z0-9_-]+$/),
	name: z.string(),
	status: z.string(),
	/** US dollars for each hour, for all GPUs. */
	cost: z.number().nullish(),
	ssh: z.object({ direct: address.nullish() }).nullish(),
	runtime: z
		.object({
			ports: z
				.array(
					z.object({
						private: z.number(),
						public: z.number().nullish(),
						ip: z.string().nullish(),
					}),
				)
				.nullish(),
		})
		.nullish(),
});
export type Pod = z.output<typeof podSchema>;

const gpuSchema = z.object({
	id: z.string(),
	name: z.string(),
	manufacturer: z.string(),
	memory: z.number(),
	secure: z.boolean(),
	price: z.object({ secure: z.number() }),
	availability: z.string().nullish(),
});
export type RunpodGpu = z.output<typeof gpuSchema>;

/** The parts of Runpod's REST API v2 that Anvil uses. */
export class RunpodApi {
	constructor(
		private readonly key: string,
		private readonly baseUrl: string = RUNPOD_API,
		private readonly timeoutMs = 30_000,
	) {}

	private async request(
		method: string,
		path: string,
		{ body, headers }: { body?: unknown; headers?: object } = {},
	): Promise<unknown> {
		let response: Response;
		let text: string;
		try {
			response = await fetch(`${this.baseUrl}${path}`, {
				method,
				headers: {
					authorization: `Bearer ${this.key}`,
					...(body !== undefined && { "content-type": "application/json" }),
					...headers,
				},
				body: body === undefined ? undefined : JSON.stringify(body),
				signal: AbortSignal.timeout(this.timeoutMs),
				redirect: "error",
			});
			text = await response.text();
		} catch {
			throw new RunpodError("Runpod did not answer.", null);
		}
		if (!response.ok) {
			let detail = "";
			try {
				const problem = JSON.parse(text) as Record<string, unknown>;
				detail = String(problem.detail ?? problem.title ?? "");
			} catch {}
			// An error must never repeat the key.
			detail = detail.replaceAll(this.key, "[key]").slice(0, 300);
			throw new RunpodError(
				response.status === 401 || response.status === 403
					? "Runpod refused the API key."
					: `Runpod answered ${response.status}${detail ? `: ${detail}` : "."}`,
				response.status,
			);
		}
		if (!text) return undefined;
		try {
			return JSON.parse(text);
		} catch {
			throw new RunpodError("Runpod sent an answer that is not JSON.", null);
		}
	}

	async listPods(): Promise<Pod[]> {
		const pods: Pod[] = [];
		let cursor = "";
		for (let page = 0; page < MAX_PAGES; page += 1) {
			const answer = z
				.object({
					pods: z.array(podSchema),
					pagination: z.object({ nextCursor: z.string().nullish() }).nullish(),
				})
				.parse(
					await this.request(
						"GET",
						`/v2/pods${cursor && `?cursor=${encodeURIComponent(cursor)}`}`,
					),
				);
			pods.push(...answer.pods);
			cursor = answer.pagination?.nextCursor ?? "";
			if (!cursor) break;
		}
		return pods;
	}

	/** Null when there is no such pod. */
	async getPod(id: string): Promise<Pod | null> {
		try {
			return podSchema.parse(
				await this.request("GET", `/v2/pods/${encodeURIComponent(id)}`),
			);
		} catch (error) {
			if (error instanceof RunpodError && error.status === 404) return null;
			throw error;
		}
	}

	async createPod(body: object, idempotencyKey: string): Promise<Pod> {
		const answer = await this.request("POST", "/v2/pods", {
			body,
			headers: { "idempotency-key": idempotencyKey },
		});
		const pod = podSchema.safeParse(answer);
		// The pod can exist even when Anvil cannot read the answer.
		if (!pod.success)
			throw new RunpodError("Runpod sent an answer that is not valid.", null);
		return pod.data;
	}

	/** Deletes the pod and its disk, so nothing more is billed. */
	async terminatePod(id: string) {
		try {
			await this.request("DELETE", `/v2/pods/${encodeURIComponent(id)}`);
		} catch (error) {
			if (!(error instanceof RunpodError && error.status === 404)) throw error;
		}
	}

	async gpus(): Promise<RunpodGpu[]> {
		return z
			.object({ gpus: z.array(gpuSchema) })
			.parse(
				await this.request(
					"GET",
					"/v2/catalog/gpus?include=AVAILABILITY&product=POD&cloud=SECURE",
				),
			).gpus;
	}

	/** What Runpod billed for one pod since a time. */
	async billedUsd(podId: string, since: number) {
		const query = new URLSearchParams({
			podId,
			startTime: new Date(since).toISOString(),
		});
		const { records } = z
			.object({
				records: z.array(
					z.object({ podId: z.string(), totalAmount: z.number().min(0) }),
				),
			})
			.parse(await this.request("GET", `/v2/billing/pods?${query}`));
		return records
			.filter((record) => record.podId === podId)
			.reduce((sum, { totalAmount }) => sum + totalAmount, 0);
	}
}
