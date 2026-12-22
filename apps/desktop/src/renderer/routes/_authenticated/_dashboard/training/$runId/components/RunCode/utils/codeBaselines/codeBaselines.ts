import type { TrainingRunRow } from "../../../../../types";

type Candidate = Pick<
	TrainingRunRow,
	| "id"
	| "projectId"
	| "createdAt"
	| "experimentId"
	| "configuration"
	| "hasSavedCode"
>;

/** The earlier runs whose code can be compared with this one, newest first, and the one to start from. */
export function codeBaselines<Run extends Candidate>(
	run: Candidate,
	history: readonly Run[],
) {
	const options = history
		.filter(
			({ projectId, createdAt, hasSavedCode }) =>
				projectId === run.projectId &&
				createdAt < run.createdAt &&
				hasSavedCode !== false,
		)
		.toSorted((a, b) => b.createdAt - a.createdAt);
	const start =
		options.find(
			({ experimentId }) => experimentId && experimentId === run.experimentId,
		) ??
		options.find(
			({ configuration }) =>
				configuration?.recipe === run.configuration?.recipe &&
				configuration?.model === run.configuration?.model,
		) ??
		options[0];
	return { options, start };
}
