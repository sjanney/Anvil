import { z } from "zod";
import { CloudError, CloudHttp } from "./cloud-api";

export const BASETEN_API = "https://api.baseten.co";
const DAY_MS = 24 * 3_600_000;

const id = z.string().regex(/^[A-Za-z0-9_-]+$/);

const instanceSchema = z.object({
	id: z.string(),
	gpu_count: z.number().int(),
	gpu_type: z.string().nullable(),
	gpu_memory_limit_mib: z.number().nullable(),
});

const jobSchema = z.object({
	id,
	training_project_id: id,
	name: z.string().nullish(),
	current_status: z.string(),
	error_message: z.string().nullish(),
	instance_type: instanceSchema,
});
export type BasetenJob = z.output<typeof jobSchema>;

const quotaSchema = z.object({
	gpu_type: z.string(),
	limit: z.number(),
	on_demand_quota: z.number().nullish(),
	usage_count: z.number(),
});

const checkpointSchema = z.object({
	checkpoint_name: z.string(),
	sync_status: z.string().nullish(),
});

const accessSchema = z.object({
	ssh_certificate: z
		.string()
		.trim()
		.regex(/^[A-Za-z0-9@._-]+ [A-Za-z0-9+/=]+( [^\r\n]*)?$/),
	jwt: z.string().min(1),
	proxy_address: z.string().regex(/^[A-Za-z0-9.-]+:\d{1,5}$/),
	ssh_cert_expires_at: z.string(),
	ssh_host_public_key: z
		.string()
		.trim()
		.regex(/^ssh-ed25519 [A-Za-z0-9+/=]+$/)
		.nullish(),
});
export type SshAccess = z.output<typeof accessSchema>;

export interface JobId {
	project: string;
	job: string;
}

/** The parts of Baseten's management API that Anvil uses. */
export class BasetenApi {
	private readonly http: CloudHttp;

	constructor(key: string, baseUrl: string = BASETEN_API, timeoutMs?: number) {
		this.http = new CloudHttp("Baseten", key, baseUrl, timeoutMs);
	}

	private async request(method: string, path: string, body?: unknown) {
		try {
			return await this.http.request({ method, path, body });
		} catch (error) {
			if (
				error instanceof CloudError &&
				error.status === 403 &&
				/training/i.test(error.message)
			)
				throw new CloudError(
					"Training Jobs is off for this Baseten organization. Ask support@baseten.co to turn on Training Jobs and SSH access.",
					403,
				);
			throw error;
		}
	}

	private jobPath({ project, job }: JobId) {
		return `/v1/training_projects/${encodeURIComponent(project)}/jobs/${encodeURIComponent(job)}`;
	}

	async prices() {
		return z
			.object({
				instance_types: z.array(
					z.object({ instance_type: instanceSchema, price: z.number() }),
				),
			})
			.parse(await this.request("GET", "/v1/instance_type_prices"))
			.instance_types.map(({ instance_type, price }) => ({
				id: instance_type.id,
				gpuType: instance_type.gpu_type,
				gpuCount: instance_type.gpu_count,
				memoryMiB: instance_type.gpu_memory_limit_mib,
				// Baseten gives the price for one minute.
				usdPerHour: Math.round(price * 60 * 10_000) / 10_000,
			}));
	}

	async quotas() {
		return z
			.object({ gpu_capacities: z.array(quotaSchema) })
			.parse(await this.request("GET", "/v1/training/capacity")).gpu_capacities;
	}

	/** The ID of a project, or null when there is none with this name. */
	async findProject(name: string) {
		const { training_projects } = z
			.object({
				training_projects: z.array(z.object({ id, name: z.string() })),
			})
			.parse(
				await this.request(
					"GET",
					`/v1/training_projects?name=${encodeURIComponent(name)}`,
				),
			);
		return training_projects.find((entry) => entry.name === name)?.id ?? null;
	}

	/** Makes the project when it does not exist. */
	async ensureProject(name: string) {
		return z.object({ training_project: z.object({ id }) }).parse(
			await this.request("POST", "/v1/training_projects", {
				training_project: { name },
			}),
		).training_project.id;
	}

	async jobs(project: string) {
		return z
			.object({ training_jobs: z.array(jobSchema) })
			.parse(
				await this.request(
					"GET",
					`/v1/training_projects/${encodeURIComponent(project)}/jobs`,
				),
			).training_jobs;
	}

	/** Null when there is no such job. */
	async job(jobId: JobId): Promise<BasetenJob | null> {
		try {
			return z
				.object({ training_job: jobSchema })
				.parse(await this.request("GET", this.jobPath(jobId))).training_job;
		} catch (error) {
			if (error instanceof CloudError && error.status === 404) return null;
			throw error;
		}
	}

	async createJob(project: string, job: object): Promise<BasetenJob> {
		const answer = z
			.object({ training_job: jobSchema })
			.safeParse(
				await this.request(
					"POST",
					`/v1/training_projects/${encodeURIComponent(project)}/jobs`,
					{ training_job: job },
				),
			);
		// The job can exist even when Anvil cannot read the answer.
		if (!answer.success)
			throw new CloudError("Baseten sent an answer that is not valid.", null);
		return answer.data.training_job;
	}

	async stopJob(jobId: JobId) {
		await this.request("POST", `${this.jobPath(jobId)}/stop`, {});
	}

	async signSsh(jobId: JobId, publicKey: string): Promise<SshAccess> {
		return accessSchema.parse(
			await this.request("POST", `${this.jobPath(jobId)}/ssh/sign`, {
				public_key: publicKey,
				replica_id: "0",
			}),
		);
	}

	async checkpoints(jobId: JobId) {
		return z
			.object({ checkpoints: z.array(checkpointSchema) })
			.parse(await this.request("GET", `${this.jobPath(jobId)}/checkpoints`))
			.checkpoints;
	}

	/** What Baseten billed for one job, before credits. */
	async billedUsd(job: string, since: number, now = Date.now()) {
		const start = Math.floor(since / DAY_MS) * DAY_MS;
		// The end is exclusive, and a range can have 31 days.
		const end = Math.min(
			start + 31 * DAY_MS,
			(Math.floor(now / DAY_MS) + 1) * DAY_MS,
		);
		const query = new URLSearchParams({
			start_date: new Date(start).toISOString(),
			end_date: new Date(end).toISOString(),
		});
		const { training_usage } = z
			.object({
				training_usage: z
					.object({
						breakdown: z
							.array(
								z.object({
									billable_resource: z.object({ id: z.string() }),
									subtotal: z.coerce.number().min(0),
								}),
							)
							.default([]),
					})
					.nullish(),
			})
			.parse(await this.request("GET", `/v1/billing/usage_summary?${query}`));
		return (training_usage?.breakdown ?? [])
			.filter(({ billable_resource }) => billable_resource.id === job)
			.reduce((sum, { subtotal }) => sum + subtotal, 0);
	}
}
