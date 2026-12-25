/** What a host older than the question answers. */
const UNSUPPORTED = ["NOT_FOUND", "NOT_IMPLEMENTED"];

/** Asks again after a failure too, because a host that restarts comes back. */
export function livePoll(intervalMs: number) {
	return ({ state }: { state: { error: unknown } }) => {
		const code = (state.error as { data?: { code?: string } } | null)?.data
			?.code;
		return code && UNSUPPORTED.includes(code) ? false : intervalMs;
	};
}
