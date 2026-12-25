/**
 * Starts the real local API in a temporary folder, signs in and creates a
 * workspace. Fails if the API asked for anything outside this machine.
 */
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { tmpdir } from "node:os";
import path from "node:path";
import { withLocalBackend } from "../src/local-backend";
import { scanRoutes } from "../src/route-table";

const asked: string[] = [];
const isLocal = (host: string) => /^(127\.0\.0\.1|localhost)$/.test(host);

const realFetch = globalThis.fetch;
globalThis.fetch = Object.assign(
	async (...[input, init]: Parameters<typeof fetch>) => {
		const url = new URL(input instanceof Request ? input.url : String(input));
		if (isLocal(url.hostname)) return realFetch(input, init);
		asked.push(url.host);
		throw new TypeError("Blocked by this check");
	},
	{ preconnect: realFetch.preconnect },
);
for (const module of [http, https]) {
	const realRequest = module.request;
	module.request = ((...args: [to: unknown, ...rest: unknown[]]) => {
		const [to] = args;
		const { hostname, host } =
			typeof to === "string" ? new URL(to) : (to as http.RequestOptions);
		const name = String(hostname ?? host ?? "localhost");
		if (isLocal(name)) return Reflect.apply(realRequest, module, args);
		asked.push(name);
		throw new TypeError("Blocked by this check");
	}) as typeof realRequest;
}

const root = path.resolve(import.meta.dir, "../../..");
const dataDir = mkdtempSync(path.join(tmpdir(), "anvil-requests-"));
const probe = Bun.serve({ port: 0, fetch: () => new Response() });
const port = Number(probe.port);
await probe.stop(true);

try {
	await withLocalBackend(
		{
			port,
			dataDir,
			migrationsFolder: path.join(root, "packages/db/drizzle"),
			routes: scanRoutes(path.join(root, "apps/api/src/app")),
			allowedOrigins: [],
		},
		async ({ apiUrl, createSession }) => {
			const { token, organizationId } = await createSession();
			const response = await fetch(
				`${apiUrl}/api/trpc/v2Workspace.trackCreated`,
				{
					method: "POST",
					headers: {
						authorization: `Bearer ${token}`,
						"content-type": "application/json",
					},
					body: JSON.stringify({
						json: {
							workspaceId: "workspace",
							organizationId,
							projectId: "project",
							branch: "main",
							type: "worktree",
						},
					}),
				},
			);
			if (!response.ok)
				throw new Error(`trackCreated failed: ${await response.text()}`);
		},
	);
} finally {
	rmSync(dataDir, { recursive: true, force: true });
}

if (asked.length > 0)
	console.error(
		`error: the local API asked for ${[...new Set(asked)].join(", ")}`,
	);
else console.log("The local API asked for nothing outside this machine.");
process.exit(asked.length > 0 ? 1 : 0);
