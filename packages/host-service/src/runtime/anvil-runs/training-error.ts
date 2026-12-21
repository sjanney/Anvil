export class TrainingError extends Error {
	constructor(
		readonly code: "NOT_FOUND" | "PRECONDITION_FAILED" | "TOO_MANY_REQUESTS",
		message: string,
	) {
		super(message);
	}
}
