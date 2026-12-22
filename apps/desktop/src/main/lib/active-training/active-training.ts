import type { AppRouter } from "@superset/host-service";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import SuperJSON from "superjson";

const TIMEOUT_MS = 1500;

interface HostConnection {
	port: number;
	secret: string;
}

async function countOn({ port, secret }: HostConnection) {
	const client = createTRPCClient<AppRouter>({
		links: [
			httpBatchLink({
				url: `http://127.0.0.1:${port}/trpc`,
				transformer: SuperJSON,
				headers: { Authorization: `Bearer ${secret}` },
			}),
		],
	});
	const { queue } = await client.anvilRuns.compute.query(undefined, {
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	return queue.active;
}

/** Runs that stop when Anvil quits. A host that does not answer counts as none. */
export async function countActiveRuns(connections: HostConnection[]) {
	const counts = await Promise.all(
		connections.map((connection) => countOn(connection).catch(() => 0)),
	);
	return counts.reduce((sum, count) => sum + count, 0);
}
