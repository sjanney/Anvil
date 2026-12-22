import type { TrainingRunRow } from "../../../../../types";

type Setup = Pick<TrainingRunRow, "spec" | "configuration" | "provenance">;

export interface SetupChange {
	kind:
		| "command"
		| "seed"
		| "model"
		| "dataset"
		| "data"
		| "python"
		| "package";
	/** The file or package that changed. */
	name?: string;
	before: string | null;
	after: string | null;
}

const SHORT_HASH = 7;

function differences(
	kind: SetupChange["kind"],
	before: Readonly<Record<string, string>>,
	after: Readonly<Record<string, string>>,
): SetupChange[] {
	return [...new Set([...Object.keys(before), ...Object.keys(after)])]
		.filter((name) => before[name] !== after[name])
		.toSorted()
		.map((name) => ({
			kind,
			name,
			before: before[name] ?? null,
			after: after[name] ?? null,
		}));
}

const hashes = ({ provenance }: Setup) =>
	Object.fromEntries(
		(provenance?.data ?? []).flatMap(({ path, hash }) =>
			hash ? [[path, hash.slice(0, SHORT_HASH)]] : [],
		),
	);

/** Everything but the code that can make two runs give different results. */
export function setupChanges(before: Setup, after: Setup): SetupChange[] {
	const describe = ({ spec, configuration, provenance }: Setup) => ({
		command: [spec.command, ...spec.args].join(" "),
		seed: spec.seed === undefined ? null : String(spec.seed),
		model: configuration?.model ?? null,
		dataset: configuration?.dataset ?? null,
		python: provenance?.environment?.python ?? null,
	});
	const from = describe(before);
	const to = describe(after);
	const single = (
		["command", "seed", "model", "dataset", "python"] as const
	).flatMap((kind) =>
		from[kind] === to[kind]
			? []
			: [{ kind, before: from[kind], after: to[kind] }],
	);
	const environments = [
		before.provenance?.environment,
		after.provenance?.environment,
	];
	const [oldPackages, newPackages] = environments.map(
		(environment) => environment?.packages,
	);
	return [
		...single.filter(
			({ kind }) => kind !== "python" || environments.every(Boolean),
		),
		...(before.provenance?.data && after.provenance?.data
			? differences("data", hashes(before), hashes(after))
			: []),
		...(oldPackages && newPackages
			? differences("package", oldPackages, newPackages)
			: []),
	];
}
