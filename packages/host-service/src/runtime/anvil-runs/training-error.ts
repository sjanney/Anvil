export class TrainingError extends Error {
	constructor(
		readonly code:
			| "CONFLICT"
			| "NOT_FOUND"
			| "PRECONDITION_FAILED"
			| "TOO_MANY_REQUESTS",
		message: string,
	) {
		super(message);
	}
}
