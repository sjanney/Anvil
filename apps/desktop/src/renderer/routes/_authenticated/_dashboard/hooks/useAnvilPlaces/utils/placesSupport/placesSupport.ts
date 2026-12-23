/**
 * "unbuilt": the host has the contract but refuses remote places.
 * "old": the host is older than remote training.
 */
export type PlacesSupport = "loading" | "ready" | "unbuilt" | "old" | "error";

export function placesSupport({
	isSuccess,
	error,
}: {
	isSuccess: boolean;
	error: unknown;
}): PlacesSupport {
	if (error) {
		const code = (error as { data?: { code?: string } }).data?.code;
		if (code === "NOT_IMPLEMENTED") return "unbuilt";
		if (code === "NOT_FOUND") return "old";
		return "error";
	}
	return isSuccess ? "ready" : "loading";
}
