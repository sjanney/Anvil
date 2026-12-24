export class CloudError extends Error {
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

export interface CloudRequest {
	method: string;
	path: string;
	body?: unknown;
	headers?: Record<string, string>;
}

/** JSON over HTTP with the key of one account. */
export class CloudHttp {
	constructor(
		private readonly name: string,
		private readonly key: string,
		private readonly baseUrl: string,
		private readonly timeoutMs = 30_000,
	) {}

	async request({
		method,
		path,
		body,
		headers,
	}: CloudRequest): Promise<unknown> {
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
			throw new CloudError(`${this.name} did not answer.`, null);
		}
		if (!response.ok) {
			let detail = "";
			try {
				const problem = JSON.parse(text) as Record<string, unknown>;
				const said =
					problem.detail ?? problem.error ?? problem.message ?? problem.title;
				if (typeof said === "string") detail = said;
			} catch {}
			// An error must never repeat the key.
			detail = detail.replaceAll(this.key, "[key]").slice(0, 300);
			const refused = response.status === 401 || response.status === 403;
			throw new CloudError(
				refused
					? `${this.name} refused the API key${detail ? `: ${detail}` : "."}`
					: `${this.name} answered ${response.status}${detail ? `: ${detail}` : "."}`,
				response.status,
			);
		}
		if (!text) return undefined;
		try {
			return JSON.parse(text);
		} catch {
			throw new CloudError(
				`${this.name} sent an answer that is not JSON.`,
				null,
			);
		}
	}
}
