import type { localRunClient } from "../local";

type Status = Awaited<
	ReturnType<
		ReturnType<typeof localRunClient>["anvilRuns"]["trainingSetup"]["query"]
	>
>;

export async function waitForSetup(
	read: () => Promise<Status>,
	sleep = () => new Promise<void>((resolve) => setTimeout(resolve, 2000)),
) {
	let status = await read();
	while (status.state === "running") {
		await sleep();
		status = await read();
	}
	return status;
}

/** The message and the suggestion, or null when training is ready. */
export function setupFailure({
	state,
	problem,
	detail,
	isReady,
}: Status): [string, string] | null {
	if (isReady) return null;
	const again = "Start it again with: anvil run setup";
	if (state === "canceled") return ["The setup was canceled", again];
	if (problem === "offline")
		return ["Anvil could not reach the Python package server", again];
	if (problem === "disk-full")
		return ["The disk is full", `Free some space. ${again}`];
	if (problem === "python")
		return [
			"Anvil needs Python 3.10 or newer",
			`Install it from python.org. ${again}`,
		];
	return [detail ?? "Training could not be set up", again];
}
