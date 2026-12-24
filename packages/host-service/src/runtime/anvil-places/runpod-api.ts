import { z } from "zod";
import { CloudError, CloudHttp } from "./cloud-api";

export const RUNPOD_API = "https://api.runpod.io";
const MAX_PAGES = 20;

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
	private readonly http: CloudHttp;

	constructor(key: string, baseUrl: string = RUNPOD_API, timeoutMs?: number) {
		this.http = new CloudHttp("Runpod", key, baseUrl, timeoutMs);
	}

	private request(
		method: string,
		path: string,
		options: { body?: unknown; headers?: Record<string, string> } = {},
	) {
		return this.http.request({ method, path, ...options });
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
			if (error instanceof CloudError && error.status === 404) return null;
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
			throw new CloudError("Runpod sent an answer that is not valid.", null);
		return pod.data;
	}

	/** Deletes the pod and its disk, so nothing more is billed. */
	async terminatePod(id: string) {
		try {
			await this.request("DELETE", `/v2/pods/${encodeURIComponent(id)}`);
		} catch (error) {
			if (!(error instanceof CloudError && error.status === 404)) throw error;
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
