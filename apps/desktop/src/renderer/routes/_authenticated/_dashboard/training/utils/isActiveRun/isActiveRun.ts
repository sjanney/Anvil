export function isActiveRun(run: { status: string } | null | undefined) {
	return (
		run?.status === "queued" ||
		run?.status === "running" ||
		run?.status === "canceling"
	);
}
