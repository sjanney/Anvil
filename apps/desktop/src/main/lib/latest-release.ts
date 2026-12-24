import { gt, valid } from "semver";
import { z } from "zod";

const REPOSITORY = "sjanney/Anvil";
const REQUEST_TIMEOUT_MS = 15_000;

const releaseSchema = z.object({
	tag_name: z.string().regex(/^desktop-v\d+\.\d+\.\d+$/),
	draft: z.literal(false),
	prerelease: z.literal(false),
});

export function releasePageUrl(version: string): string {
	return `https://github.com/${REPOSITORY}/releases/tag/desktop-v${version}`;
}

/** The published version above `currentVersion`, or null when there is none. */
export async function findNewerRelease(
	currentVersion: string,
	fetchRelease: (url: string, init: RequestInit) => Promise<Response>,
): Promise<string | null> {
	const response = await fetchRelease(
		`https://api.github.com/repos/${REPOSITORY}/releases/latest`,
		{
			headers: { Accept: "application/vnd.github+json" },
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
		},
	);
	// GitHub answers 404 until the first release is published.
	if (response.status === 404) return null;
	if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
	const release = releaseSchema.safeParse(await response.json());
	if (!release.success) return null;
	const version = valid(release.data.tag_name.slice("desktop-v".length));
	return version && gt(version, currentVersion) ? version : null;
}
