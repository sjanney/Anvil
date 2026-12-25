import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";

/** An archive feels instant, so a slow host may not hold it up for long. */
const ANSWER_MS = 1000;

export interface ActiveRun {
	id: string;
	name: string;
	hostUrl: string;
}

interface RunsClient {
	workspaceCleanup: {
		activeRuns: {
			query(input: {
				workspaceIds: string[];
			}): Promise<{ id: string; name: string }[]>;
		};
	};
	anvilRuns: { cancel: { mutate(input: { id: string }): Promise<unknown> } };
}

type ClientFor = (hostUrl: string) => RunsClient;

/**
 * The runs to ask about. A host that is old, slow or gone counts as none: an
 * archive does not harm a run, so it goes ahead.
 */
export async function findActiveRuns(
	workspaceIds: string[],
	hostUrlOf: (workspaceId: string) => string | null,
	clientFor: ClientFor = getHostServiceClientByUrl,
	answerMs = ANSWER_MS,
): Promise<ActiveRun[]> {
	const byHost = new Map<string, string[]>();
	for (const id of workspaceIds) {
		const hostUrl = hostUrlOf(id);
		if (hostUrl) byHost.set(hostUrl, [...(byHost.get(hostUrl) ?? []), id]);
	}
	const found = await Promise.all(
		[...byHost].map(async ([hostUrl, ids]) => {
			const late = Promise.withResolvers<[]>();
			const timer = setTimeout(() => late.resolve([]), answerMs);
			try {
				const runs = await Promise.race([
					clientFor(hostUrl).workspaceCleanup.activeRuns.query({
						workspaceIds: ids,
					}),
					late.promise,
				]);
				return runs.map(({ id, name }) => ({ id, name, hostUrl }));
			} catch {
				return [];
			} finally {
				clearTimeout(timer);
			}
		}),
	);
	return found.flat();
}

/** The host lists queued runs last. They go first, or the next one starts. */
export async function cancelActiveRuns(
	runs: ActiveRun[],
	clientFor: ClientFor = getHostServiceClientByUrl,
) {
	for (const { id, hostUrl } of [...runs].reverse())
		await clientFor(hostUrl).anvilRuns.cancel.mutate({ id });
}
